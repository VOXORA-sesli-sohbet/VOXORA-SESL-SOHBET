'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {runCommunity,roomAccess} = require('../community');

const localEmulator = /^(127\.0\.0\.1|localhost):[0-9]+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '');

test('registration, opt-in discovery, locked rooms, moderators, moments and private conversations', {skip:!localEmulator}, async () => {
  const {initializeApp} = require('firebase-admin/app');
  const {getFirestore,FieldValue} = require('firebase-admin/firestore');
  const db = getFirestore(initializeApp({projectId:'demo-voxlive'},'community-integration'));
  const uid = {owner:'community-owner',guest:'community-guest',other:'community-other'};
  const call = (who,input) => runCommunity(db,{uid:uid[who],firebase:{sign_in_provider:'phone'}},
    input,() => FieldValue.serverTimestamp());
  const register = (who,discoverable=false,birth='1994-10-07') => call(who,{
    action:'register',name:'Demo '+who,country:'tr',birth,discoverable
  });
  try {
    await db.doc('users/'+uid.owner).set({bio:'Mevcut profil',avatar:'⭐'});
    await assert.rejects(register('guest',true,'2020-10-07'),{status:400});
    await assert.rejects(call('guest',{action:'discover'}),{status:403});
    await register('owner');
    await register('guest',true);
    await register('other');
    const own = await db.doc('users/'+uid.owner).get();
    assert.equal(own.get('bio'),'Mevcut profil');
    assert.equal(own.get('birth'),undefined);
    assert.deepEqual((await call('owner',{action:'discover'})).profiles.map(item=>item.uid),[uid.guest]);
    const [ownerId,guestId]=await Promise.all([call('owner',{action:'publicId'}),call('guest',{action:'publicId'})]);
    assert.match(guestId.publicId,/^[1-9][0-9]{7}$/);
    assert.notEqual(ownerId.publicId,guestId.publicId);
    assert.deepEqual(await call('guest',{action:'publicId'}),guestId);
    for(const search of [guestId.publicId,uid.guest]){
      const result=await call('owner',{action:'discover',uid:search});
      assert.equal(result.profiles[0].publicId,guestId.publicId);
    }

    await assert.rejects(call('other',{action:'directThread',uid:uid.owner}),{status:403});
    await call('owner',{action:'visibility',visible:true});
    const a = await call('owner',{action:'directThread',uid:uid.guest});
    const b = await call('guest',{action:'directThread',uid:uid.owner});
    assert.equal(a.threadId,b.threadId);
    await call('owner',{action:'blockDirect',uid:uid.guest,blocked:true});
    await assert.rejects(call('guest',{action:'directThread',uid:uid.owner}),{status:403});
    const {roomId} = await call('owner',{action:'createLockedRoom',name:'Test Oda',region:'tr',
      category:'chat',capacity:12,password:'test-oda-4096'});
    const room = await db.doc('rooms/'+roomId).get();
    const update={action:'roomSettings',roomId,name:'Güncel oda',announcement:'Bu akşam sohbet',capacity:12,cover:'night'};
    await assert.rejects(call('guest',update),{status:403});
    await assert.rejects(call('owner',{...update,capacity:9}),{status:400});
    assert.deepEqual(await call('owner',update),{saved:true});
    const updated=await room.ref.get();
    assert.equal(updated.get('announcement'),'Bu akşam sohbet');
    assert.equal(updated.get('capacity'),12);
    assert.equal(updated.get('access'),'locked');
    assert.deepEqual((await call('owner',{action:'membershipCatalog',kind:'vip'})),{items:[],activeTier:0,recharge:0});

    assert.equal(await roomAccess(db,room,uid.guest),false);
    assert.equal(await roomAccess(db,room,uid.owner),true);
    assert.equal(room.get('password'),undefined);
    assert.equal(room.get('capacity'),12);
    await assert.rejects(call('owner',{action:'moderator',roomId,uid:uid.guest,enabled:true}),{status:403});
    await assert.rejects(call('guest',{action:'unlockRoom',roomId,password:'yanlış-0000'}),{status:403});
    await call('guest',{action:'unlockRoom',roomId,password:'test-oda-4096'});
    assert.equal(await roomAccess(db,room,uid.guest),true);
    await call('owner',{action:'moderator',roomId,uid:uid.guest,enabled:true});
    await assert.rejects(call('guest',{action:'moderator',roomId,uid:uid.other,enabled:true}),{status:403});
    await call('owner',{action:'moderator',roomId,uid:uid.guest,enabled:false});
    assert.equal((await room.ref.collection('moderators').doc(uid.guest).get()).exists,false);
    await assert.rejects(call('owner',{action:'createMediaRoom',mediaMode:'call',name:'Görüşme',
      region:'tr',category:'chat',capacity:16,password:''}),{status:400});
    const callRoom = await call('owner',{action:'createMediaRoom',mediaMode:'call',name:'Görüşme',
      region:'tr',category:'chat',capacity:16,password:'call-pass-123'});
    const callDocument = await db.doc('rooms/'+callRoom.roomId).get();
    assert.equal(callDocument.get('capacity'),2);
    assert.equal(await roomAccess(db,callDocument,uid.guest),false);
    const stream = await call('owner',{action:'createMediaRoom',mediaMode:'broadcast',name:'Yayın',
      region:'tr',category:'chat',capacity:16,password:''});
    const streamDocument = await db.doc('rooms/'+stream.roomId).get();
    assert.equal(streamDocument.get('micMode'),'approval');
    assert.equal(await roomAccess(db,streamDocument,uid.guest),true);
    const post = await call('owner',{action:'postMoment',text:'Yerel entegrasyon verisi'});
    assert.equal((await call('guest',{action:'moments'})).moments[0].mine,false);
    await assert.rejects(call('guest',{action:'deleteMoment',id:post.momentId}),{status:403});
    await call('owner',{action:'deleteMoment',id:post.momentId});
    assert.equal((await call('guest',{action:'moments'})).moments.length,0);
  } finally { await db.terminate(); }
});
