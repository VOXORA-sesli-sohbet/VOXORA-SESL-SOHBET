'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const src=fs.readFileSync('app/src/main/assets/mic-mode.js','utf8');
class Element {
 constructor(){this.children=[];this.listeners={};this.textContent='';this.disabled=false;this.hidden=false;}
 addEventListener(name,fn){(this.listeners[name]??=[]).push(fn)}
 trigger(name='click'){for(const fn of this.listeners[name]||[])fn({stopImmediatePropagation(){}})}
 appendChild(x){this.children.push(x);return x}
 replaceChildren(...x){this.children=x}
}
const ids=['stage-mic-settings','stage-mic-requests','stage-mic-request','voice-toggle-mic',
 'stage-dialog-title','stage-overlay','stage-overlay-content','voice-status','leave-live-room'];
const els=new Map(ids.map(x=>[x,new Element()]));
const document={getElementById(name){assert(els.has(name),name);return els.get(name)},
 createElement(){return new Element()}};
const calls=[],account='owner-one',roomId='ABCDEFGHIJKLMNOPQRST';
const window={
 VOXLIVEUI:{isAuthenticated(){return true},getUid(){return account}},
 VOXLIVELive:{
  setMicMode(...args){calls.push(['mode',...args])},
  requestMic(...args){calls.push(['request',...args])},
  decideMic(...args){calls.push(['decide',...args])}},
 VOXLIVEVoice:{
  join(...args){calls.push(['join',...args])},
  setMicrophoneEnabled(...args){calls.push(['mic',...args])}}
};
new Function('window','document',src)(window,document);
const el=id=>els.get(id);
assert.equal(typeof window.VOXLIVEMicMode.takeSeat,'function','Seat click shares mode permission flow');
window.voxliveLiveUpdate({event:'entered',room:{id:roomId,createdBy:'owner-one',micMode:'approval'}});
assert.equal(el('stage-mic-settings').hidden,false,'Owner sees mic settings');
el('stage-mic-settings').trigger();
assert.equal(el('stage-overlay-content').children.length,3,'Mode dialog shows two options');
el('stage-overlay-content').children[2].trigger();
assert.deepEqual(calls.at(-1),['mode',roomId,'free'],'Only owner chooses free mode');
window.voxliveLiveUpdate({event:'mic-mode',roomId,mode:'free',ownerUid:'owner-one'});
el('stage-mic-request').trigger();
assert.deepEqual(calls.at(-1),['join',roomId],'Free mode joins voice without request');
window.voxliveVoiceUpdate({status:'connected'});
assert.deepEqual(calls.at(-1),['join',roomId],'Voice room starts muted, without automatically publishing the microphone');
el('stage-mic-request').trigger();
assert.deepEqual(calls.at(-1),['mic',true],'Explicit tap enables microphone after connection');
window.voxliveLiveUpdate({event:'mic-requests',roomId,requests:[{uid:'guest-2'}]});
el('stage-mic-requests').trigger();
assert.equal(el('stage-overlay-content').children.length,1,'Owner sees request entry');
el('stage-overlay-content').children[0].children[1].trigger();
assert.deepEqual(calls.at(-1),['decide',roomId,'guest-2',true],'Owner can approve');
window.voxliveLiveUpdate({event:'entered',room:{id:roomId,createdBy:'someone-else',micMode:'approval'}});
assert.equal(el('stage-mic-settings').hidden,true,'Non-owner cannot see owner settings');
el('stage-mic-request').trigger();
assert.deepEqual(calls.at(-1),['request',roomId],'Guest must request to speak');
window.voxliveLiveUpdate({event:'mic-my-request',roomId,status:'pending'});
assert.equal(el('stage-mic-request').disabled,true,'Pending request cannot spam');
window.voxliveLiveUpdate({event:'mic-my-request',roomId,status:'approved'});
assert.equal(el('stage-mic-request').disabled,false,'Approved guest can speak');
el('leave-live-room').trigger();
assert.equal(el('stage-mic-request').disabled,true,'Leaving clears authority');
console.log('Free/approval modes, owner approval and safe state reset OK');
