'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');

const source = fs.readFileSync('app/src/main/assets/community.js','utf8');

function harness(onRequest) {
  let now = 0, nextTimer = 0;
  const timers = new Map(), calls = [], clearedTimers = [];
  const element = { addEventListener() {} };
  const window = {
    VOXLIVECommunity: {
      request(id,raw) {
        calls.push({id,body:JSON.parse(raw)});
        if (onRequest) onRequest(id,raw);
      }
    }
  };
  vm.runInNewContext(source,{
    window,
    document: {
      getElementById() { return element; },
      querySelectorAll() { return []; }
    },
    setTimeout(callback,delay) {
      const id = ++nextTimer;
      timers.set(id,{at:now+delay,callback});
      return id;
    },
    clearTimeout(id) { clearedTimers.push(id); timers.delete(id); }
  });
  return {
    calls,
    timers,
    clearedTimers,
    request:window.VOXLIVECommunityUI.request,
    reply(id,data) { window.voxliveCommunityUpdate('reply',id,data); },
    advance(milliseconds) {
      const target = now+milliseconds;
      for (;;) {
        const due = [...timers.entries()].filter(([,timer]) => timer.at <= target)
          .sort((a,b) => a[1].at-b[1].at)[0];
        if (!due) break;
        const [id,timer] = due;
        now = timer.at;
        timers.delete(id);
        timer.callback();
      }
      now = target;
    }
  };
}

test('accepts successful replies after the old 25-second limit and the native network budget',async () => {
  const app = harness();
  const response = app.request('postMoment',{text:'Bir paylaşım'});
  let settled = false;
  response.then(() => { settled = true; },() => { settled = true; });

  app.advance(30000);
  await Promise.resolve();
  assert.equal(settled,false);
  app.advance(55000);
  await Promise.resolve();
  assert.equal(settled,false,'The bridge must allow the 10s connection plus 75s read budget');

  const data = {posted:true};
  app.reply(app.calls[0].id,data);
  assert.equal(await response,data);
  assert.equal(app.timers.size,0);
  app.advance(120000);
  assert.equal(app.calls.length,1,'The bridge must not automatically resend a write');
});

test('reports uncertain results on timeout and leaves later requests independent',async () => {
  const app = harness();
  const response = app.request('visibility',{visible:true});
  let timedOut = false;
  response.catch(() => { timedOut = true; });
  const rejection = assert.rejects(response,/İşlem tamamlanmış olabilir; yeniden denemeden önce durumunu kontrol et/);
  app.advance(94999);
  await Promise.resolve();
  assert.equal(timedOut,false);
  app.advance(1);
  await rejection;
  assert.equal(app.timers.size,0);
  assert.equal(app.calls.length,1);

  const next = app.request('wallet');
  let nextSettled = false;
  next.then(() => { nextSettled = true; },() => { nextSettled = true; });
  app.reply(app.calls[0].id,{visible:true});
  await Promise.resolve();
  assert.equal(nextSettled,false,'A late reply must not complete another request');
  assert.equal(app.clearedTimers.length,0,'Timed-out requests must already be removed from pending replies');
  assert.equal(app.timers.size,1);
  const balance = {balance:0,level:null};
  app.reply(app.calls[1].id,balance);
  assert.equal(await next,balance);
  assert.equal(app.timers.size,0);
  app.advance(120000);
  assert.equal(app.calls.length,2,'Only the two explicit requests should be sent');
});

test('cleans up the timer when the native bridge throws synchronously',async () => {
  const failure = new Error('Native bridge unavailable');
  const app = harness(() => { throw failure; });
  await assert.rejects(app.request('wallet'),error => error === failure);
  assert.equal(app.timers.size,0);
  assert.equal(app.clearedTimers.length,1);
  assert.doesNotThrow(() => app.reply(app.calls[0].id,{balance:1}));
  assert.equal(app.clearedTimers.length,1,'The failed bridge request must no longer accept replies');
  app.advance(120000);
  assert.equal(app.calls.length,1);
});

test('returns native errors and clears their timers without a retry',async () => {
  const app = harness();
  const response = app.request('wallet');
  const rejection = assert.rejects(response,/Oturum doğrulanamadı/);
  app.reply(app.calls[0].id,{message:'Oturum doğrulanamadı.'});
  await rejection;
  assert.equal(app.timers.size,0);
  app.advance(120000);
  assert.equal(app.calls.length,1);
});
