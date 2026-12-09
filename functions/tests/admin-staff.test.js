'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {staffAccess}=require('../admin/staff');
const verified={uid:'fixture',firebase:{sign_in_second_factor:'totp'},auth_time:Date.now()/1000};

test('staff permissions distinguish owner, super admin, manager and BD',()=>{
  assert.throws(()=>staffAccess({uid:'fixture'}, {role:'manager'}),{status:403});
  assert(staffAccess({...verified,voxliveAdmin:{owner:true}},{role:'disabled'}).permissions.includes('manageStaff'));
  assert.equal(staffAccess(verified,null,'fixture').role,'owner');
  assert(!staffAccess({...verified,voxliveAdmin:{superAdmin:true}}).permissions.includes('manageStaff'));
  assert.deepEqual(staffAccess(verified,{role:'manager'}).permissions,['assignedPartners']);
  assert.deepEqual(staffAccess(verified,{role:'bd'}).permissions,['recruitPartners']);
  assert.deepEqual(staffAccess({...verified,voxliveAdmin:{superAdmin:true}},{role:'disabled'}).permissions,[]);
});

test('verified Google access without an app factor is restricted to the configured owner UID',()=>{
  const google={uid:'owner',email_verified:true,firebase:{sign_in_provider:'google.com'}};
  assert.equal(staffAccess(google,null,'owner').role,'owner');
  assert.throws(()=>staffAccess({...google,uid:'other',voxliveAdmin:{owner:true}},null,'owner'),{status:403});
  assert.throws(()=>staffAccess({...google,email_verified:false},null,'owner'),{status:403});
  assert.throws(()=>staffAccess({...google,firebase:{sign_in_provider:'phone'}},null,'owner'),{status:403});
  assert.throws(()=>staffAccess(google,{role:'superAdmin'}),{status:403});
});

test('staff role changes, BD approvals and agency scope are enforced by the API', {
  skip:! /^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')
},async ()=>{
  const {initializeApp}=require('firebase-admin/app');
  const {getFirestore,FieldValue,Timestamp}=require('firebase-admin/firestore');
  const db=getFirestore(initializeApp({projectId:'demo-voxlive-staff'},'staff-test'));
  const {createAdminHandler}=require('../admin/handler');
  const claims={super:{superAdmin:true}};
  const evicted=[],closed=[],removed=[];
  const handler=createAdminHandler({
    db,ownerUid:'owner',evict:async uid=>{evicted.push(uid);return true;},
    listMediaParticipants:async()=>[
      {identity:'guest',name:'Konuk',state:2,permission:{canPublish:false}},
      {identity:'hidden',name:'Gizli',state:2,permission:{hidden:true}}
    ],
    removeMediaParticipant:async (id,uid)=>{removed.push([id,uid]);return true;},
    closeMedia:async id=>{closed.push(id);return true;},timestamp:()=>FieldValue.serverTimestamp(),config:()=>({}),
    auth:{
      verifyIdToken:async token=>{
        const uid=token.split('.')[0];
        const firebase=uid==='owner'||uid==='ordinary-google'?{sign_in_provider:'google.com'}:verified.firebase;
        return {...verified,uid,firebase,email_verified:true,voxliveAdmin:claims[uid],
          auth_time:uid==='stale'?0:verified.auth_time};
      },
      getUser:async uid=>({uid,customClaims:{voxliveAdmin:claims[uid]}})
    }
  });
  async function call(uid,action,fields={}){
    let body;
    const res={code:200,set(){return this},status(code){this.code=code;return this},json(value){body=value;return this}};
    await handler({path:'/api',method:'POST',is:()=>true,get:()=>('Bearer '+uid+'.'+'x'.repeat(25)),
      body:{action,...fields}},res);
    return {code:res.code,...body};
  }
  const reason='Ekip rolü doğrulandı.';
  try {
    assert.equal((await call('owner','session')).role,'owner');
    assert.equal((await call('ordinary-google','session')).code,403);
    await db.doc('adminAccountBans/owner').set({expiresAt:null});
    assert.equal((await call('owner','session')).code,403);
    await db.doc('adminAccountBans/owner').delete();
    assert.equal((await call('super','staffSet',{uid:'bd',role:'bd',reason})).code,403);
    assert.equal((await call('owner','staffSet',{uid:'bd',role:'bd',reason})).code,200);
    assert.equal((await call('owner','staffSet',{uid:'manager',role:'manager',reason})).code,200);
    assert.equal((await call('owner','staffSet',{uid:'stale',role:'bd',reason})).code,200);
    assert.equal((await call('stale','partnerCreate',{kind:'agency',name:'Geç oturum'})).code,403);
    assert.equal((await call('bd','dashboard')).code,403);
    assert.equal((await call('bd','accountBan',{uid:'member',reason})).code,403);
    assert.equal((await call('super','accountBan',{uid:'owner',reason})).code,403);
    assert.equal((await call('owner','accountBan',{uid:'manager',reason})).code,403);
    assert.equal((await call('super','accountBan',{uid:'member',reason:'x'})).code,400);
    assert.equal((await call('super','accountBan',{uid:'member',reason})).roomsUpdated,true);
    assert.deepEqual(evicted,['member']);
    assert.equal((await call('super','accountDetail',{uid:'member'})).banned,true);
    assert.equal((await call('owner','staffSet',{uid:'member',role:'manager',reason})).code,400);
    assert.equal((await call('super','accountUnban',{uid:'member',reason})).banned,false);
    assert.equal((await call('super','accountDetail',{uid:'member'})).banned,false);
    await db.doc('users/member').set({displayName:'Deneme Üye'});
    assert.deepEqual((await call('super','accountSearch',{name:'Deneme Üye'})).items,[{uid:'member',name:'Deneme Üye'}]);
    assert.equal((await call('super','accountBan',{uid:'member',reason,duration:'day'})).code,200);
    assert((await call('super','accountDetail',{uid:'member'})).expiresAt>Date.now());
    await db.doc('adminAccountBans/member').update({expiresAt:Timestamp.fromMillis(Date.now()-1000)});
    assert.equal((await call('super','accountDetail',{uid:'member'})).banned,false);
    await call('super','accountUnban',{uid:'member',reason});
    const configuration={maintenance:true,voiceEnabled:false,broadcastEnabled:false,minVersion:12,notice:'Bakım',reason};
    assert.equal((await call('super','settingsSave',configuration)).code,403);
    assert.equal((await call('owner','settingsSave',configuration)).code,200);
    assert.equal((await call('owner','settingsGet')).maintenance,true);
    assert.equal((await call('super','announcementSave',{announcement:'Bu akşam yayın.',reason})).code,403);
    assert.equal((await call('owner','announcementSave',{announcement:'Bu akşam yayın.',reason})).announcement,'Bu akşam yayın.');
    assert.equal((await call('owner','settingsSave',configuration)).code,200);
    assert.equal((await call('owner','settingsGet')).announcement,'Bu akşam yayın.');
    assert.equal((await call('owner','announcementSave',{announcement:'',reason})).announcement,'');
    const gift={kind:'gift',category:'event',name:'Gül',state:'published',amount:10,priceMinor:0,durationDays:0};
    const giftResult=await call('owner','catalogSave',gift);
    assert.equal(giftResult.code,200);
    const publishedGift=await db.doc('publishedGiftCatalog/'+giftResult.id).get();
    assert.equal(publishedGift.get('amount'),10);
    assert.equal(publishedGift.get('category'),'event');
    assert.equal((await call('owner','catalogSave',{...gift,category:'invalid'})).code,400);
    assert.equal((await call('owner','catalogSave',{...gift,kind:'coinPackage'})).code,409);
    assert.equal((await call('owner','catalogSave',{...gift,id:giftResult.id,state:'archived'})).code,200);
    assert.equal((await db.doc('publishedGiftCatalog/'+giftResult.id).get()).exists,false);
    for (const kind of ['entryEffect','profileFrame']) {
      const item={...gift,kind,imageUrl:'https://assets.example.test/design.png',durationDays:7};
      assert.equal((await call('super','catalogSave',item)).code,403);
      assert.equal((await call('owner','catalogSave',{...item,imageUrl:''})).code,400);
      assert.equal((await call('owner','catalogSave',{...item,imageUrl:'http://assets.example.test/design.png'})).code,400);
      const created=await call('owner','catalogSave',item);
      assert.equal(created.code,200);
      const ref=db.doc('publishedCosmeticCatalog/'+created.id);
      assert.equal((await ref.get()).get('kind'),kind);
      assert.equal((await ref.get()).get('durationDays'),7);
      assert.equal((await call('owner','catalogSave',{...item,id:created.id,state:'archived'})).code,200);
      assert.equal((await ref.get()).exists,false);
    }
    const applicant=await call('bd','partnerCreate',{kind:'agency',name:'Ajans A',note:'İlk görüşme'});
    const other=await call('bd','partnerCreate',{kind:'publisher',name:'Yayıncı B'});
    assert.equal(applicant.code,200);
    assert.equal((await call('bd','partnerUpdate',{id:applicant.id,stage:'review'})).code,200);
    assert.equal((await call('bd','partnerUpdate',{id:applicant.id,stage:'approved'})).code,403);
    assert.equal((await call('super','partnerUpdate',{id:applicant.id,stage:'approved',managerUid:'manager'})).code,200);
    const scoped=await call('manager','partnersList');
    assert.equal(scoped.items.length,1);
    assert.equal(scoped.items[0].id,applicant.id);
    assert.equal(scoped.items[0].intakeNote,undefined);
    assert.equal((await call('manager','partnerUpdate',{id:other.id,note:'Bu kayda atanmadı'})).code,404);
    assert.equal((await call('manager','partnerUpdate',{id:applicant.id,note:'Eğitim planlandı',managerStatus:'active',nextMeeting:'2026-12-20'})).code,200);
    assert.equal((await call('manager','partnersList')).items[0].nextMeeting,'2026-12-20');
    assert.equal((await call('manager','partnerUpdate',{id:applicant.id,note:'Geçersiz tarih',nextMeeting:'2026-02-31'})).code,400);
    const bd=await call('bd','partnersList');
    assert(bd.items.every(item=>item.managerNote===undefined && item.managerUid===undefined));
    assert.equal((await call('owner','staffSet',{uid:'manager',role:'disabled',reason})).code,200);
    assert.equal((await call('manager','partnersList')).code,403);
    assert.equal((await call('super','auditList')).code,403);
    const roomId='A'.repeat(20);
    await db.doc('rooms/'+roomId).set({name:'Örnek yayın',status:'open',mediaMode:'broadcast',
      access:'locked',createdBy:'member',passwordHash:'fixture-secret'});
    assert.equal((await call('manager','roomsList')).code,403);
    assert.equal((await call('bd','roomClose',{id:roomId,reason})).code,403);
    assert.equal((await call('super','ownerOverview')).code,403);
    assert.equal((await call('owner','ownerOverview')).openBroadcasts,1);
    const roomResult=await call('super','roomDetail',{id:roomId});
    assert.equal(roomResult.code,200);
    assert.equal(roomResult.locked,true);
    assert.equal(roomResult.passwordHash,undefined);
    assert.equal((await call('manager','roomParticipants',{id:roomId})).code,403);
    assert.deepEqual((await call('super','roomParticipants',{id:roomId})).items,[{name:'Konuk',role:'listener'}]);
    assert.equal((await call('owner','roomRemoveParticipant',{id:roomId,uid:'guest',reason})).code,403);
    await db.doc('rooms/'+roomId).update({access:'public'});
    assert.equal((await call('super','roomRemoveParticipant',{id:roomId,uid:'guest',reason})).code,403);
    assert.equal((await call('owner','roomRemoveParticipant',{id:roomId,uid:'hidden',reason})).removed,false);
    assert.equal((await call('owner','roomRemoveParticipant',{id:roomId,uid:'member',reason})).code,403);
    assert.equal((await call('owner','roomParticipants',{id:roomId})).items[0].removableUid,'guest');
    assert.equal((await call('owner','roomRemoveParticipant',{id:roomId,uid:'guest',reason})).removed,true);
    assert.deepEqual(removed,[[roomId,'guest']]);
    const callId='B'.repeat(20);
    await db.doc('rooms/'+callId).set({name:'Özel görüşme',status:'open',mediaMode:'call'});
    assert.equal((await call('owner','roomParticipants',{id:callId})).code,403);
    assert.equal((await call('super','roomsList')).items[0].id,roomId);
    assert.equal((await call('super','roomClose',{id:roomId,reason:'Kısa'})).code,400);
    assert.equal((await call('super','roomClose',{id:roomId,reason})).mediaClosed,true);
    assert.equal((await call('owner','roomClose',{id:roomId,reason})).changed,false);
    assert.deepEqual(closed,[roomId,roomId]);
    assert.equal((await call('owner','roomsList',{status:'closed'})).items[0].id,roomId);
    assert.equal((await call('owner','ownerOverview')).openBroadcasts,0);
    const activity=(await call('owner','auditList')).items;
    assert(activity.some(item=>item.action==='room.participant.remove' && item.target==='guest'));
    assert(activity.some(item=>item.action==='announcement.remove'));
    assert(activity.some(item=>item.action==='staff.role' && item.target==='manager'));
    assert(activity.some(item=>item.action==='account.ban' && item.target==='member' && item.reason===reason));
    assert(activity.some(item=>item.action==='account.unban' && item.target==='member'));
    assert.equal(activity.filter(item=>item.action==='room.close' && item.target===roomId).length,1);
    await db.doc('adultAccounts/member').set({eligible:true});
    const load={id:'3d919f20-f107-4e53-802f-62439fdd344b',uid:'member',amount:250,reason};
    assert.equal((await call('super','coinGrant',load)).code,403);
    assert.equal((await call('owner','coinGrant',load)).status,'applied');
    await db.doc('publicUserIds/12345678').set({uid:'member'});
    const history=await call('owner','coinWallet',{uid:'12345678'});
    assert.equal(history.balance,250);
    assert.equal(history.diamonds,0);
    assert.equal(history.entries[0].type,'owner_credit');
    assert.equal((await call('owner','accountDetail',{uid:'12345678'})).uid,'member');
    assert.equal((await call('owner','coinGrant',load)).status,'applied');
    assert.equal((await call('owner','coinWallet',{uid:'member'})).balance,250);
    const large={...load,id:'3d919f20-f107-4e53-802f-62439fdd344c',amount:100000};
    assert.equal((await call('owner','coinGrant',large)).status,'pending');
    assert.equal((await call('owner','coinApprove',{id:large.id})).code,403);
    assert.equal((await call('super','coinApprove',{id:large.id})).status,'applied');
    assert.equal((await call('super','coinApprove',{id:large.id})).status,'applied');
    assert.equal((await call('owner','coinWallet',{uid:'member'})).balance,100250);
    assert.equal((await call('owner','partnerCreate',{kind:'dealer',name:'Bayi A'})).code,403);
    await db.doc('publicSettings/app').update({dealerEnabled:true,agencyEnabled:false});
    assert.equal((await call('owner','partnerCreate',{kind:'dealer',name:'Bayi A'})).code,200);
    assert.equal((await call('owner','partnerCreate',{kind:'agency',name:'Ajans kapalı'})).code,403);
    assert.equal((await call('bd','partnerCreate',{kind:'dealer',name:'Bayi B'})).code,403);
    await db.doc('publicSettings/app').update({agencyEnabled:true});
  } finally {await db.terminate();}
});
