'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const localEmulator = /^(127\.0\.0\.1|localhost):[0-9]+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '');

test('admin API with local Firestore, concurrent decisions and audit', {skip:!localEmulator}, async () => {
  const {initializeApp} = require('firebase-admin/app');
  const {getFirestore,FieldValue,Timestamp} = require('firebase-admin/firestore');
  const {createAdminHandler} = require('../admin/handler');
  const app=initializeApp({projectId:'demo-voxlive'},'admin-integration');
  const db=getFirestore(app);
  const room='ADMINTESTROOM0000001', message='ADMINTESTMSG00000001';
  const report='reports/'+room+'_'+message+'_guest';
  const member='rooms/'+room+'/memberReports/guest/targets/owner';
  const claims={
   moderator:{uid:'mod',auth_time:Date.now()/1000,firebase:{sign_in_second_factor:'totp'},voxliveAdmin:{viewDashboard:true,reviewReports:true,resolveReports:true}},
   nofactor:{uid:'nofactor',firebase:{},voxliveAdmin:{superAdmin:true}},
   readonly:{uid:'read',firebase:{sign_in_second_factor:'totp'},voxliveAdmin:{reviewReports:true}},
   basic:{uid:'basic',firebase:{sign_in_second_factor:'totp'}}
  };
  const handler=createAdminHandler({
   auth:{verifyIdToken:async(token,revoked)=>{assert.equal(revoked,true); return claims[token.split('.')[0]]}},
   db,timestamp:()=>FieldValue.serverTimestamp(),config:()=>({apiKey:'',authDomain:''})
  });
  async function call(user,action,payload={}) {
   let result;
   const res={code:200,set(){return this},status(code){this.code=code;return this},json(body){result=body;return this}};
   await handler({path:'/api',method:'POST',is:value=>value==='application/json',
    get:()=>user?'Bearer '+user+'.'+'a'.repeat(24):'',body:{action,...payload}},res);
   return [res.code,result];
  }
  try {
    const now=Timestamp.now();
    await db.doc('users/guest').set({displayName:'Fixture',email:'private@example.test'});
    await db.doc('rooms/'+room).set({status:'open'});
    await db.doc('rooms/'+room+'/messages/'+message).set({text:'Bildirilen test mesajı'});
    await db.doc('rooms/'+room+'/messages/unreported').set({text:'Erişime kapalı içerik'});
    await db.doc(report).set({roomId:room,messageId:message,reporterUid:'guest',createdAt:now});
    await db.doc(member).set({reporterUid:'guest',createdAt:now});
    assert.equal((await call(null,'list'))[0],401);
    assert.equal((await call('nofactor','list'))[0],403);
    assert.equal((await call('basic','list'))[0],403);
    assert.deepEqual(await call('moderator','dashboard'),[200,{profiles:1,openRooms:1,reports:2}]);
    const [code,queue]=await call('moderator','list');
    assert.equal(code,200); assert.equal(queue.reports.length,1);
    assert.equal(queue.reports[0].text,undefined);
    assert.equal((await call('moderator','list',{kind:'member'}))[1].reports[0].report,member);
    assert.equal((await call('moderator','detail',{report:'rooms/'+room+'/messages/unreported'}))[0],400);
    assert.equal((await call('moderator','detail',{report}))[1].text,'Bildirilen test mesajı');
    assert.equal((await call('readonly','resolve',{report,status:'resolved',note:'Gerekçe test edildi.'}))[0],403);
    const decisions=await Promise.all([1,2].map(()=>call('moderator','resolve',{report,status:'resolved',note:'Test gerekçesi.'})));
    assert.deepEqual(decisions.map(result=>result[0]).sort(),[200,409]);
    const audit=await db.collection('adminAudit').get();
    assert.equal(audit.size,2);
    assert.deepEqual(audit.docs.map(d=>d.get('action')).sort(),['report.read','report.resolve']);
  } finally {
    await db.terminate();
  }
});
