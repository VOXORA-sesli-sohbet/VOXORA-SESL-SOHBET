'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {serverHealth} = require('../admin/health');

test('host status uses a fixed protected TLS route, never surfaces server-supplied credentials', async () => {
  const token = 'a'.repeat(64);
  const now = Date.now();
  const health = await serverHealth('rtc.example.test',token, async (url,options) => {
    assert.equal(url,'https://rtc.example.test/__voxlive/health');
    assert.equal(options.headers.Authorization,`Bearer ${token}`);
    assert.equal(options.redirect,'error');
    return new Response(JSON.stringify({updatedAt:new Date(now),livekit:true,proxy:true,
      memoryPercent:31,diskPercent:10,load1:0.2,lastBackup:null,secret:token}));
  },now);
  assert.equal(health.state,'ok');
  assert.equal(health.memoryPercent,31);
  assert.equal(health.secret,undefined);
});

test('missing config, stale data, excessive body and upstream outage have no measured status', async () => {
 const token = 'b'.repeat(64);
 const fn = text => async () => new Response(text);
 assert.deepEqual(await serverHealth('https://bad/metric',token),{state:'unconfigured'});
 assert.deepEqual(await serverHealth('rtc.example.test',token,fn('{"updatedAt":"2015-01-01"}')),{state:'stale'});
 assert.deepEqual(await serverHealth('rtc.example.test',token,fn('x'.repeat(4097))),{state:'unavailable'});
 assert.deepEqual(await serverHealth('rtc.example.test',token,async () => new Response('',{status:503})),{state:'unavailable'});
});
