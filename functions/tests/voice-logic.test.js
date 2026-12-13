'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {issueVoiceAccess,VoiceRequestError}=require('../voice-logic');
const TOKEN='a'.repeat(200),ID='AbCdEfGhIjKlMnOpQrSt';
function adapters() {
 let calls=[];
 return {calls,serverUrl:'wss://voice.example.org',
  verifyFirebaseToken:async () => ({uid:'firebase-uid',name:'VOXLIVE',firebase:{sign_in_provider:'google.com'}}),
  getPublicRoom:async ()=>({status:'open',createdBy:'some-owner',micMode:'approval'}),
  isMicApproved:async ()=>false,
  ensureVoiceRoom:async (name,max)=>calls.push(['room',name,max]),
  signParticipant:async grant=>{calls.push(['sign',grant]);return 'jwt-signed-server-side';}};
}
test('only Firebase Google users get signed room-specific 5-minute grants',async ()=>{
 const a=adapters(), result=await issueVoiceAccess({roomId:ID,firebaseToken:TOKEN},a);
 assert.deepEqual(result,{server_url:'wss://voice.example.org',participant_token:'jwt-signed-server-side'});
 assert.deepEqual(a.calls[0],['room','voxlive-'+ID,8]);
 assert.deepEqual(a.calls[1][1],{roomName:'voxlive-'+ID,identity:'firebase-uid',displayName:'VOXLIVE',ttlSeconds:300,canPublish:false});
});
test('cannot spoof uid or room name',async ()=>{
 const a=adapters();
 await issueVoiceAccess({roomId:ID,firebaseToken:TOKEN,uid:'admin',roomName:'other'},a);
 assert.equal(a.calls[1][1].identity,'firebase-uid');
 assert.equal(a.calls[1][1].roomName,'voxlive-'+ID);
});
test('invalid id denied before service calls',async ()=>{
 const a=adapters();
 await assert.rejects(()=>issueVoiceAccess({roomId:'../../admin',firebaseToken:TOKEN},a),e=>e instanceof VoiceRequestError&&e.status===400);
 assert.equal(a.calls.length,0);
});
test('missing token fails closed',async ()=>{
 await assert.rejects(()=>issueVoiceAccess({roomId:ID,firebaseToken:''},adapters()),e=>e.status===401);
});
test('non-Google Firebase auth denied',async ()=>{
 const a=adapters();a.verifyFirebaseToken=async()=>({uid:'uid',firebase:{sign_in_provider:'password'}});
 await assert.rejects(()=>issueVoiceAccess({roomId:ID,firebaseToken:TOKEN},a),e=>e.status===403);
});
test('unavailable room denied, no token issued',async ()=>{
 const a=adapters();a.getPublicRoom=async()=>({status:'closed'});
 await assert.rejects(()=>issueVoiceAccess({roomId:ID,firebaseToken:TOKEN},a),e=>e.status===404);
 assert.equal(a.calls.length,0);
});
test('verification failure denies voice',async ()=>{
 const a=adapters();a.verifyFirebaseToken=async()=>{throw new Error('revoked')};
 await assert.rejects(()=>issueVoiceAccess({roomId:ID,firebaseToken:TOKEN},a));
 assert.equal(a.calls.length,0);
});

test('free mode grants microphone publishing',async ()=>{
 const a=adapters();
 a.getPublicRoom=async()=>({status:'open',createdBy:'owner',micMode:'free'});
 await issueVoiceAccess({roomId:ID,firebaseToken:TOKEN},a);
 assert.equal(a.calls[1][1].canPublish,true);
});
test('owner may always speak, guest requires approval',async ()=>{
 const a=adapters();a.getPublicRoom=async()=>({status:'open',createdBy:'firebase-uid',micMode:'approval'});
 await issueVoiceAccess({roomId:ID,firebaseToken:TOKEN},a);
 assert.equal(a.calls[1][1].canPublish,true);
 const b=adapters();b.isMicApproved=async()=>true;
 await issueVoiceAccess({roomId:ID,firebaseToken:TOKEN},b);
 assert.equal(b.calls[1][1].canPublish,true);
});

test('capacity comes from the persisted room, supports all choices, and defaults to eight for legacy rooms', async () => {
 const a=adapters();
 for (const [capacity, expected] of [[4,4],[8,8],[9,9],[10,10],[12,12],[16,16],[19,19],[undefined,8],[99,8]]) {
  a.getPublicRoom=async()=>({status:'open',createdBy:'owner',micMode:'free',capacity});
  await issueVoiceAccess({roomId:ID,firebaseToken:TOKEN,capacity:99},a);
  assert.deepEqual(a.calls.at(-2),['room','voxlive-'+ID,expected]);
 }
});

test('Firebase-verified phone users are eligible for their own voice token', async () => {
 const a=adapters();
 a.verifyFirebaseToken=async()=>({uid:'phone-member',firebase:{sign_in_provider:'phone'}});
 await issueVoiceAccess({roomId:ID,firebaseToken:TOKEN},a);
 assert.equal(a.calls.at(-1)[1].identity,'phone-member');
 assert.equal(a.calls.at(-1)[1].canPublish,false);
});

test('broadcast viewers cannot publish, approved guests and hosts get video, calls are two seats', async () => {
 const a=adapters();
 const input={roomId:ID,firebaseToken:TOKEN};
 let doc={status:'open',createdBy:'other',micMode:'free',mediaMode:'broadcast',capacity:16};
 a.getPublicRoom=async()=>doc;
 let result=await issueVoiceAccess(input,a);
 assert.equal(result.media_mode,'broadcast');
 assert.equal(a.calls.at(-1)[1].canPublish,false);
 a.isMicApproved=async()=>true;
 result=await issueVoiceAccess(input,a);
 assert.equal(a.calls.at(-1)[1].canPublish,true);
 assert.equal(a.calls.at(-1)[1].mediaMode,'broadcast');
 doc={...doc,mediaMode:'call',capacity:16};
 result=await issueVoiceAccess(input,a);
 assert.equal(result.media_mode,'call');
 assert.deepEqual(a.calls.at(-2),['room','voxlive-'+ID,2]);
});
