'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('app/src/main/assets/index.html', 'utf8');
const code = fs.readFileSync('app/src/main/assets/live-rooms.js', 'utf8');
const java = fs.readFileSync('app/src/main/java/com/voxlive/app/LiveRooms.java', 'utf8');
const activity = fs.readFileSync('app/src/main/java/com/voxlive/app/MainActivity.java', 'utf8');
const rules = fs.readFileSync('firestore.rules', 'utf8');
const micModeCode = fs.readFileSync('app/src/main/assets/mic-mode.js','utf8');
const functionsCode = fs.readFileSync('functions/index.js','utf8');
assert(html.includes('<script src="live-rooms.js"></script>'), 'Live UI script must load');
assert(html.includes('<script src="mic-mode.js"></script>'), 'Mic mode controller must load');
assert(html.includes('id="stage-mic-settings"'), 'Owner settings control must exist');
assert(html.includes('id="stage-mic-requests"'), 'Approval inbox must exist');
assert(!html.includes('id="stage-mic-request" disabled'), 'Mic request must now be actionable');
for(const part of ['setMicMode','requestMic','decideMic']) {
 assert(micModeCode.includes(part), 'UI microphone flow: '+part);
 assert(java.includes('void '+part+'('), 'Native mic method: '+part);
 assert(activity.includes('public void '+part+'('), 'Android bridge method: '+part);
}
assert(rules.includes("room.micMode in ['approval','free']"),'Strict Firestore mic mode values');
assert(rules.includes("canModerate(roomId)"),'Only room owner or delegated moderator changes mode');
assert(functionsCode.includes('canPublish:!!canPublish'),'Token publishing gated on backend');
assert(functionsCode.includes('syncRoomMicMode'),'Live participant grants synced on mode change');
new Function(micModeCode);

assert(html.includes('id="view-live-room"'), 'Real chat room screen required');
assert(activity.includes('new LiveBridge()'), 'Native Firebase room bridge required');
for (const part of ['new LiveRooms(', 'liveRooms.stop()', 'emitLiveUpdate']) {
  assert(activity.includes(part), 'Native room lifetime: ' + part);
}
for (const part of ['addSnapshotListener', 'orderBy("createdAt"', 'limitToLast(MAX_MESSAGES)',
                    'FieldValue.serverTimestamp()', 'auth.getCurrentUser()', 'reporterUid']) {
  assert(java.includes(part), 'Real Firestore room implementation: ' + part);
}
for (const part of ['match /rooms/{roomId}', 'match /messages/{messageId}',
                    'match /reports/{reportId}', 'request.auth.uid',
                    'allow update, delete: if false;', 'allow read, update, delete: if false',
                    "request.resource.data.senderId == request.auth.uid",
                    "room.createdBy == request.auth.uid",
                    "request.resource.data.createdAt == request.time"]) {
  assert(rules.includes(part), 'Firestore access rules: ' + part);
}

class Element {
  constructor() { this.listeners={};this.children=[];this.value='';this.textContent='';this.disabled=false;this.scrollHeight=0; }
  addEventListener(name,fn) {(this.listeners[name]??=[]).push(fn);}
  dispatch(name) {for(const fn of this.listeners[name]??[])fn.call(this,{preventDefault(){},currentTarget:this});}
  click() {this.dispatch('click');}
  setAttribute() {}
  focus() {}
  appendChild(child) {this.children.push(child);return child;}
  replaceChildren(...items) {this.children=items;}
  querySelector(selector) {
    assert.equal(selector,'button[type="submit"]');
    return this.submitButton ??= new Element();
  }
}
const ids=['live-featured','live-rooms','live-status','live-room-status','live-room-form',
'live-room-name','live-room-category','live-room-capacity','live-room-title','live-message-feed',
'live-chat-form','live-chat-input','live-message-send','leave-live-room',
'voice-status','voice-join','voice-toggle-mic','voice-leave',
'voice-seats','voice-listeners','voice-seat-summary','live-room-code','stage-owner-name',
'stage-overlay','stage-dialog-title','stage-overlay-content',
'unlock-room-form','unlock-room-cancel','unlock-room-dialog','unlock-room-password','locked-room','room-secret-hint','video-status','stage-menu','stage-announcement','minimized-room','restore-room','close-minimized-room','voice-camera','voice-background','create-broadcast','room-code-form','room-media-mode','broadcast-rooms','stage-share','stage-members','stage-overlay-close','stage-gift','stage-role','stage-host-spotlight','stage-host-avatar','stage-host-title',
'room-create-status','profile-blocked-members','stage-back','discover-on-air'];
const elements = new Map(ids.map(id => [id,new Element()]));
const document = {
  getElementById(id) {assert(elements.has(id),'Unknown live UI element: '+id);return elements.get(id);},
  createElement() {return new Element();},
  querySelectorAll() { return []; },
  body:{classList:{toggle(){}}}
};
let signedIn=false,region='global',category='all';
const calls=[],navigations=[];
const window={
  VOXLIVEUI:{
    isAuthenticated(){return signedIn},
    getUid(){return signedIn?'uid123456':''},
    getRegion(){return region},
    getCategory(){return category},
    navigate(route){navigations.push(route)},
    feedback(message){calls.push(["notice",message])}
  },
  VOXLIVEVoice:{
    join(roomId){calls.push(['voice-join',roomId])},
    setMicrophoneEnabled(value){calls.push(['voice-mic',value])},
    leave(){calls.push(['voice-leave'])}
  },
  VOXLIVELive:{
    start(){calls.push(['start'])},
    enter(id){calls.push(['enter',id])},
    create(...args){calls.push(['create',...args])},
    sendMessage(...args){calls.push(['send',...args])},
    reportMessage(...args){calls.push(['report',...args])},
    reportMember(...args){calls.push(['report-member',...args])},
    setMemberBlocked(...args){calls.push(['block',...args])},
    leave(){calls.push(['leave'])}
  }
};
new Function('window','document',code)(window,document);
const item=id=>elements.get(id);
assert.equal(item('live-featured').children.length,1,'No rooms until Firestore returns');
item('live-room-name').value='Yeni oda';
item('live-room-category').value='chat';
item('live-room-form').dispatch('submit');
assert.equal(calls.length,0,'No native live writes before Google sign-in');
signedIn=true;
window.VOXLIVELiveUI.start();
assert.deepEqual(calls.at(-1),['start']);
const roomId='AbCdEfGhIjKlMnOpQrSt',messageId='QwErTyUiOpAsDfGhJkLm';
window.voxliveLiveUpdate({event:'rooms',rooms:[
  {id:roomId,name:'Gerçek Sohbet',region:'tr',category:'chat'},
  {id:'ZzYyXxWwVvUuTtSsRrQq',name:'Oyun',region:'az',category:'game'}],
  fromCache:false});
assert.equal(item('live-rooms').children.length,2);
region='tr';window.VOXLIVELiveUI.render();
assert.equal(item('live-rooms').children.length,1,'Region filters real rooms');
item('live-rooms').children[0].dispatch('click');
assert.deepEqual(calls.at(-1),['enter',roomId]);
window.voxliveLiveUpdate({event:'entered',room:{id:roomId,name:'Gerçek Sohbet'}});
assert.equal(navigations.at(-1),'live-room','Real room navigation');
assert.equal(item('voice-seats').children.length,8,'Eight mic slots on room entry');
assert.equal(item('voice-seat-summary').textContent,'0 / 8','Never invent occupied slots');
item('stage-share').dispatch('click');
assert.equal(item('stage-overlay-content').children.length,2,'Room code can be shared manually');
item('stage-overlay-close').dispatch('click');
assert(html.indexOf('id="stage-gift"')>html.indexOf('id="live-chat-form"'),'Gift button is below room chat controls');
assert(html.includes('id="stage-mic-request"'),'Mic request CTA is present');
const giftCallCount=calls.length;
item('stage-gift').dispatch('click');
assert.equal(item('stage-dialog-title').textContent,'Hediyeler','Bottom gift CTA opens the catalog');
const [giftFilters,giftCatalog,giftNotice]=item('stage-overlay-content').children;
assert.equal(giftFilters.children.length,0,'Unavailable catalog has no fabricated categories');
assert.equal(giftCatalog.children.length,0,'Unavailable catalog has no fabricated items');
assert.match(giftNotice.textContent,/alınamadı/);
assert.equal(calls.length,giftCallCount,'Gift preview must not call backend or spend coins');
item('stage-overlay-close').dispatch('click');
item('voice-join').dispatch('click');
assert.deepEqual(calls.at(-1),['voice-join',roomId],'Native LiveKit room joined');
window.voxliveVoiceUpdate({status:'connected',message:'Ses bağlandı'});
window.voxliveVoiceUpdate({status:'participants',message:JSON.stringify([
{uid:'uid123456',name:'Benim hesabım',isSelf:true,micOn:false,speaking:false},
{uid:'remote1',name:'Sohbetçi',isSelf:false,hasSeat:true,micOn:false,speaking:true}])});
assert.equal(item('voice-seat-summary').textContent,'1 / 8','Only microphone publishers occupy seats, not listeners');
assert.equal(item('voice-seats').children.length,8,'Remaining seats empty');
assert.equal(item('voice-seats').children[0].children[1].textContent,'Sohbetçi','Speaker occupies the first seat');
item('stage-members').dispatch('click');
assert.equal(item('stage-role').textContent,'Dinleyici');
assert.equal(item('stage-overlay-content').children.length,2,'Real voice participants in member list');
const remoteMember=item('stage-overlay-content').children[1];
remoteMember.children[1].dispatch('click');
assert.deepEqual(calls.at(-1),['block','remote1',true]);
remoteMember.children[2].dispatch('click');
assert.deepEqual(calls.at(-1),['report-member',roomId,'remote1']);
item('stage-overlay-close').dispatch('click');
assert.equal(item('voice-toggle-mic').disabled,false);
item('voice-toggle-mic').dispatch('click');
assert.deepEqual(calls.at(-1),['voice-mic',true],'Microphone enable uses native bridge');
window.voxliveVoiceUpdate({status:'unmuted',message:'Mikrofon açık'});
item('voice-toggle-mic').dispatch('click');
assert.deepEqual(calls.at(-1),['voice-mic',false],'Microphone can be muted');
item('voice-leave').dispatch('click');
assert.deepEqual(calls.at(-1),['voice-leave'],'Leaving voice disconnects native SDK');
assert.equal(item('voice-toggle-mic').disabled,true);
window.voxliveLiveUpdate({event:'messages',roomId,messages:[
  {id:messageId,senderId:'another_user',text:'<script>alert(1)</script>',timeMs:0},
  {id:'AaBbCcDdEeFfGgHhIiJj',senderId:'uid123456',text:'Selam',timeMs:0}
]});
assert.equal(item('live-message-feed').children.length,2);
assert.equal(item('live-message-feed').children[0].children[1].textContent,
 '<script>alert(1)</script>','Messages displayed as text, not interpreted as HTML');
item('live-message-feed').children[0].children[3].children[1].dispatch('click');
assert.deepEqual(calls.at(-1),['report',roomId,messageId],'Reports use native Firebase');
window.voxliveLiveUpdate({event:'member-blocks',uids:['another_user']});
assert.equal(item('live-message-feed').children.length,1,'Blocked messages are hidden immediately');
item('profile-blocked-members').children[0].dispatch('click');
assert.deepEqual(calls.at(-1),['block','another_user',false]);
window.voxliveLiveUpdate({event:'member-blocks',uids:[]});
assert.equal(item('live-message-feed').children.length,2,'Unblocking restores messages');
item('live-chat-input').value='  Merhaba  ';
item('live-chat-form').dispatch('submit');
assert.deepEqual(calls.at(-1),['send',roomId,'Merhaba']);
assert.equal(item('live-message-send').disabled,true);
window.voxliveLiveUpdate({event:'message-sent'});
assert.equal(item('live-message-send').disabled,false);
assert.equal(item('live-chat-input').value,'');
item('live-room-name').value='Herkese açık';
const createCount=()=>calls.filter(call=>call[0]==='create').length;
const createSubmit=item('live-room-form').querySelector('button[type="submit"]');
const beforeCreate=createCount();
item('live-room-form').dispatch('submit');
assert.deepEqual(calls.at(-1),['create','Herkese açık','tr','chat',8]);
assert.equal(createSubmit.disabled,true,'Creation stays pending until its native result');
item('live-room-form').dispatch('submit');
assert.equal(createCount(),beforeCreate+1,'A double submission creates only one room');
window.voxliveLiveUpdate({event:'error',message:'Canlı oda listesi okunamadı.'});
assert.equal(createSubmit.disabled,true,'An unrelated listener error must not unlock room creation');
item('live-room-form').dispatch('submit');
assert.equal(createCount(),beforeCreate+1,'Listener failures must not enable a duplicate write');
window.voxliveLiveUpdate({event:'room-create-error',message:'Oda oluşturulamadı.'});
assert.equal(createSubmit.disabled,false,'A failed creation permits retry');
assert.equal(item('live-room-name').value,'Herkese açık','Failed creation keeps the draft');
assert.equal(item('room-create-status').textContent,'Oda oluşturulamadı.');
item('live-room-form').dispatch('submit');
assert.equal(createCount(),beforeCreate+2,'A deliberate retry starts one fresh creation');
window.voxliveLiveUpdate({event:'room-created',roomId});
assert.equal(createSubmit.disabled,false,'Successful creation releases its button');
assert.equal(item('live-room-name').value,'','Only successful creation clears the draft');
assert.deepEqual(calls.at(-1),['enter',roomId],'Successful creation enters the resulting room');
item('leave-live-room').dispatch('click');
assert.deepEqual(calls.slice(-2),[['leave'],['voice-leave']], 'Leaving the room disconnects chat and microphone');
assert.equal(navigations.at(-1),'rooms');
window.voxliveLiveUpdate({event:'entered',room:{id:roomId,name:'Test odası',status:'open'}});
window.voxliveLiveUpdate({event:'room-closed',roomId});
assert.equal(navigations.at(-1),'rooms');
assert.deepEqual(calls.slice(-3),[['leave'],['voice-leave'],['notice','Bu oda yönetim tarafından kapatıldı.']]);
item('live-room-name').value='Oturum kapanırken';
item('live-room-form').dispatch('submit');
assert.equal(createSubmit.disabled,true);
window.VOXLIVELiveUI.reset();
assert.equal(createSubmit.disabled,false,'Signing out must not leave the form disabled');
const callsAfterReset=calls.length;
window.voxliveLiveUpdate({event:'room-created',roomId});
assert.equal(calls.length,callsAfterReset,'A result after reset must not enter a stale room');
signedIn=false;
window.voxliveLiveUpdate({event:'rooms',rooms:[{id:roomId,name:'X'}]});
assert.equal(item('live-rooms').children.length,1,'Rooms cleared after logout');
console.log('VOXLIVE real-time room UI, reports, auth gate and Firestore contract checks passed.');
