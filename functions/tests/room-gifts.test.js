'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {sendRoomGift}=require('../room-gifts');
const {roomPk}=require('../room-pk');
const {dealerCoins}=require('../dealer-coins');
const {submitPartnerApplication,publicDealers}=require('../partner-applications');
const {qualifiedTier}=require('../vip-tier');
const {eventStatus,publicEvents}=require('../gift-events');
const emulator=/^(127\.0\.0\.1|localhost):[0-9]+$/.test(process.env.FIRESTORE_EMULATOR_HOST||'');
function check(ok,message,status=400){if(!ok)throw Object.assign(new Error(message),{status});}

test('gift requests reject self-gifting and malformed prices before any database access',async ()=>{
  const input={id:randomUUID(),roomId:'r'.repeat(20),giftId:'g'.repeat(20),recipient:'sender',coins:10,diamonds:2};
  await assert.rejects(sendRoomGift({uid:'sender',input,check}),{status:400});
  await assert.rejects(sendRoomGift({uid:'sender',input:{...input,recipient:'receiver',coins:1.5},check}),{status:400});
});

test('event windows reject scoring before the start, at the end and while paused',()=>{
  const event={startsAt:20,endsAt:30,paused:false};
  assert.equal(eventStatus(event,19),'scheduled');
  assert.equal(eventStatus(event,20),'active');
  assert.equal(eventStatus({...event,paused:true},25),'paused');
  assert.equal(eventStatus(event,30),'finished');
});

test('Firestore gift transfer applies once, rejects a stale price and checks room presence',{skip:!emulator},async ()=>{
  const {initializeApp}=require('firebase-admin/app');
  const {getFirestore,FieldValue}=require('firebase-admin/firestore');
  const db=getFirestore(initializeApp({projectId:'demo-voxlive'},'gift-transfers'));
  const uid='ledger-test-sender',recipient='ledger-test-recipient';
  const room=db.collection('rooms').doc(),opponent=db.collection('rooms').doc(),gift=db.collection('publishedGiftCatalog').doc();
  const wallet=db.doc('coinWallets/'+uid),diamonds=db.doc('diamondWallets/'+recipient);
  const running=db.collection('publishedGiftEvents').doc(),scheduled=db.collection('publishedGiftEvents').doc();
  const now=Date.now();
  const input={id:randomUUID(),roomId:room.id,giftId:gift.id,recipient,coins:40,diamonds:12,quantity:2};
  const people=new Set([uid,recipient]);
  const send=(fields={},members=people)=>sendRoomGift({
    db,uid,input:{...input,...fields},at:FieldValue.serverTimestamp(),check,peopleInRoom:async()=>members
  });
  try{
    await Promise.all([room.set({status:'open',createdBy:recipient}),opponent.set({status:'open',createdBy:'test-opponent'}),
      gift.set({name:'Gül',amount:20,diamondReward:6,eventPoints:5,animationUrl:'https://example.test/gul.webp'}),
      running.set({name:'Ses Yıldızı',startsAt:now-60000,endsAt:now+60000,paused:false,giftIds:[gift.id]}),
      scheduled.set({name:'Yarın',startsAt:now+60000,endsAt:now+120000,paused:false,giftIds:[]}),
      db.doc('adultAccounts/'+recipient).set({eligible:true}),wallet.set({balance:50,rechargeTotal:50}),diamonds.set({balance:0})]);
    const pk=(actor,fields)=>roomPk({db,uid:actor,input:fields,check});
    await assert.rejects(pk(uid,{action:'pkChallenge',roomId:room.id,target:opponent.id}),{status:403});
    const match=await pk(recipient,{action:'pkChallenge',roomId:room.id,target:opponent.id});
    await pk('test-opponent',{action:'pkDecision',roomId:opponent.id,id:match.id,accept:true});
    await assert.rejects(send({},new Set([uid])),{status:403});
    await assert.rejects(send({coins:39}),{status:409});
    const results=await Promise.all([send(),send()]);
    assert.deepEqual(results,[{id:input.id,coins:40,diamonds:12,balance:10},{id:input.id,coins:40,diamonds:12,balance:10}]);
    assert.equal((await wallet.get()).get('balance'),10);
    assert.equal((await wallet.get()).get('rechargeTotal'),50);
    assert.equal((await diamonds.get()).get('balance'),12);
    assert.equal((await diamonds.get()).get('charisma'),12);
    assert.equal((await room.collection('messages').get()).size,1);
    const [activity]=(await room.collection('messages').get()).docs;
    assert.equal(activity.get('giftAnimation'),'https://example.test/gul.webp');
    const events=await publicEvents(db,{id:running.id},check);
    assert.deepEqual(events.ranking,[{name:'Üye',points:10}]);
    assert.equal((await scheduled.collection('scores').get()).size,0);
    assert.equal((await diamonds.collection('entries').get()).size,1);
    assert.equal((await wallet.collection('entries').get()).size,1);
    assert.equal((await send({},new Set())).balance,10);
    const score=(await pk(uid,{action:'pkStatus',roomId:room.id})).match;
    assert.equal(score.fromScore,40);
    assert.equal(score.toScore,0);
    await assert.rejects(send({id:randomUUID()}),{status:409});
  } finally {await db.terminate();}
});

test('VIP tiers require positive configured thresholds and qualifying dealer recharge',()=>{
  const tiers=[{tier:1,amount:100},{tier:15,amount:10000},{tier:8,amount:0},{tier:16,amount:10},{tier:2,amount:999}];
  assert.equal(qualifiedTier(tiers,0),0);
  assert.equal(qualifiedTier(tiers,110),1);
  assert.equal(qualifiedTier(tiers,999),2);
  assert.equal(qualifiedTier(tiers,10000),15);
});

test('approved dealers transfer bounded stock once and qualify buyer recharge',{skip:!emulator},async ()=>{
  const {initializeApp}=require('firebase-admin/app');
  const {getFirestore,FieldValue}=require('firebase-admin/firestore');
  const db=getFirestore(initializeApp({projectId:'demo-voxlive-dealer-tests'},'dealer-stocks'));
  const uid='dealer-fixture',buyer='dealer-buyer';
  const at=FieldValue.serverTimestamp();
  try {
    await db.doc('publicSettings/app').set({dealerEnabled:true});
    const {id:dealerId}=await submitPartnerApplication({db,uid,input:{
      kind:'dealer',name:'Test bayisi',contact:'+905000000000'
    },check,at});
    assert.equal((await publicDealers(db)).dealers.length,0);
    await db.doc('adminPartners/'+dealerId).update({stage:'approved'});
    assert.equal((await publicDealers(db)).dealers[0].id,dealerId);
    await db.doc('adultAccounts/'+buyer).set({eligible:true});
    const adjust={action:'dealerAdjust',id:randomUUID(),dealerId,amount:200,reason:'Bayi test stoğu'};
    const sale={action:'dealerTransfer',id:randomUUID(),dealerId,amount:120,buyer,reason:'Test satış onayı'};
    const dealer=(actor,input,management=false)=>dealerCoins({db,uid:actor,input,check,at,management});
    assert.deepEqual(await dealer('owner',adjust,true),{balance:200});
    await assert.rejects(dealer('wrong-dealer',sale),{status:403});
    assert.deepEqual(await Promise.all([dealer(uid,sale),dealer(uid,sale)]),[{balance:80},{balance:80}]);
    await assert.rejects(dealer(uid,{...sale,id:randomUUID()}),{status:409});
    const wallet=await db.doc('coinWallets/'+buyer).get();
    assert.equal(wallet.get('balance'),120);
    assert.equal(wallet.get('dealerRechargeTotal'),120);
  } finally {await db.terminate();}
});
