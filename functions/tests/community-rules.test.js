'use strict';
const test = require('node:test');
const localEmulator = /^(127\.0\.0\.1|localhost):[0-9]+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '');

test('Firestore denies private data and bypasses, allows delegated room moderation and direct messages',
 {skip:!localEmulator}, async () => {
  const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
  const {doc,getDoc,setDoc,deleteDoc,updateDoc,serverTimestamp}=require('firebase/firestore');
  const {directThreadId} = require('../community');
  const room='RULESLOCKEDROOM00001', owner='rules-owner', guest='rules-guest', third='rules-third', adult='rules-public';
  const id=directThreadId(owner,guest);
   const app=await initializeTestEnvironment({projectId:'demo-voxlive'});
   try {
    await app.withSecurityRulesDisabled(async context=>{
     const db=context.firestore();
     for(const uid of [owner,guest,third]) await setDoc(doc(db,'adultAccounts/'+uid),{eligible:true});
     await setDoc(doc(db,'rooms/'+room),{status:'open',access:'locked',createdBy:owner,micMode:'approval'});
     await setDoc(doc(db,'rooms/'+room+'/messages/existing'),{text:'fixture'});
     await setDoc(doc(db,'directThreads/'+id),{members:[owner,guest]});
     await setDoc(doc(db,'directThreads/'+id+'/messages/existing'),{text:'fixture'});
    });
    const context=(uid,auth)=>app.authenticatedContext(uid,{firebase:{sign_in_provider:auth},voxliveAdmin:{superAdmin:true}}).firestore();
    const a=context(owner,'google.com'),b=context(guest,'phone'),c=context(third,'google.com'),d=context(adult,'phone');
    await assertSucceeds(getDoc(doc(b,'rooms/'+room)));
    await assertFails(getDoc(doc(d,'rooms/'+room)));
    await assertFails(setDoc(doc(d,'adultAccounts/'+adult),{eligible:true}));
    await assertFails(getDoc(doc(b,'rooms/'+room+'/messages/existing')));
    await assertFails(setDoc(doc(b,'rooms/'+room+'/members/'+guest),{joinedAt:serverTimestamp()}));
    await assertFails(updateDoc(doc(b,'rooms/'+room),{micMode:'free'}));
    await app.withSecurityRulesDisabled(async context=>{
     const db=context.firestore();
     await setDoc(doc(db,'rooms/'+room+'/members/'+guest),{});
     await setDoc(doc(db,'rooms/'+room+'/moderators/'+guest),{});
    });
    await assertSucceeds(getDoc(doc(b,'rooms/'+room+'/messages/existing')));
    await assertSucceeds(updateDoc(doc(b,'rooms/'+room),{micMode:'free'}));
    await assertFails(updateDoc(doc(b,'rooms/'+room),{createdBy:guest}));
    await assertFails(getDoc(doc(c,'directThreads/'+id+'/messages/existing')));
    await assertSucceeds(getDoc(doc(a,'directThreads/'+id+'/messages/existing')));
    const message={senderId:guest,text:'Merhaba',createdAt:serverTimestamp()};
    await assertSucceeds(setDoc(doc(b,'directThreads/'+id+'/messages/hello'),message));
    await assertFails(setDoc(doc(a,'directThreads/'+id+'/messages/forged'),message));
    await assertFails(setDoc(doc(b,'adminAccountBans/'+owner),{}));
    await app.withSecurityRulesDisabled(async context=>setDoc(doc(context.firestore(),'adminAccountBans/'+guest),{}));
    await assertSucceeds(getDoc(doc(b,'adminAccountBans/'+guest)));
    await assertFails(getDoc(doc(c,'adminAccountBans/'+guest)));
    await assertFails(getDoc(doc(b,'rooms/'+room)));
    await assertFails(getDoc(doc(b,'directThreads/'+id+'/messages/existing')));
    await app.withSecurityRulesDisabled(async context=>deleteDoc(doc(context.firestore(),'adminAccountBans/'+guest)));
    await assertSucceeds(getDoc(doc(b,'rooms/'+room+'/messages/existing')));
    await app.withSecurityRulesDisabled(async context=>setDoc(doc(context.firestore(),'directBlocks/'+id+'/by/'+owner),{}));
    await assertFails(setDoc(doc(b,'directThreads/'+id+'/messages/blocked'),message));
   } finally { await app.cleanup(); }
});
