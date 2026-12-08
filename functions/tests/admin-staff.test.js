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

test('staff role changes, BD approvals and agency scope are enforced by the API', {
  skip:! /^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')
},async ()=>{
  const {initializeApp}=require('firebase-admin/app');
  const {getFirestore,FieldValue}=require('firebase-admin/firestore');
  const db=getFirestore(initializeApp({projectId:'demo-voxlive-staff'},'staff-test'));
  const {createAdminHandler}=require('../admin/handler');
  const claims={super:{superAdmin:true}};
  const handler=createAdminHandler({
    db,ownerUid:'owner',timestamp:()=>FieldValue.serverTimestamp(),config:()=>({}),
    auth:{
      verifyIdToken:async token=>{
        const uid=token.split('.')[0];
        return {...verified,uid,voxliveAdmin:claims[uid],auth_time:uid==='stale'?0:verified.auth_time};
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
    assert.equal((await call('super','staffSet',{uid:'bd',role:'bd',reason})).code,403);
    assert.equal((await call('owner','staffSet',{uid:'bd',role:'bd',reason})).code,200);
    assert.equal((await call('owner','staffSet',{uid:'manager',role:'manager',reason})).code,200);
    assert.equal((await call('owner','staffSet',{uid:'stale',role:'bd',reason})).code,200);
    assert.equal((await call('stale','partnerCreate',{kind:'agency',name:'Geç oturum'})).code,403);
    assert.equal((await call('bd','dashboard')).code,403);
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
    assert.equal((await call('manager','partnerUpdate',{id:applicant.id,note:'Eğitim planlandı'})).code,200);
    const bd=await call('bd','partnersList');
    assert(bd.items.every(item=>item.managerNote===undefined && item.managerUid===undefined));
    assert.equal((await call('owner','staffSet',{uid:'manager',role:'disabled',reason})).code,200);
    assert.equal((await call('manager','partnersList')).code,403);
    assert.equal((await call('super','auditList')).code,403);
    assert((await call('owner','auditList')).items.some(item=>item.action==='staff.role' && item.target==='manager'));
  } finally {await db.terminate();}
});
