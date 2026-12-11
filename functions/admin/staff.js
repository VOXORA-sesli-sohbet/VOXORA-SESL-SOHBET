'use strict';

const {path:settingsPath}=require('../platform-settings');
const {AdminError} = require('./policy');
const {collection:banCollection,banActive} = require('../account-access');
const {permissionKeys} = require('./features');

const permissions = {
  owner: ['viewDashboard','reviewReports','resolveReports','manageStaff','reviewAudit','managePartners','moderateAccounts','moderateRooms',...permissionKeys],
  superAdmin: ['viewDashboard','reviewReports','resolveReports','managePartners','moderateAccounts','moderateRooms'],
  admin: ['viewDashboard','reviewReports','resolveReports','moderateAccounts','moderateRooms'],
  manager: ['assignedPartners'],
  bd: ['recruitPartners'],
  dealer: ['dealerService']
};
const names = {owner:'Uygulama Sahibi',superAdmin:'Süper Admin',admin:'Admin',manager:'Menajer',bd:'BD Ekibi',dealer:'Coin Bayisi',legacy:'Yetkili personel'};
const staffRoles = ['superAdmin','admin','manager','bd','dealer','disabled'];
const stages = ['new','contacted','review','approved','declined'];
const terminal = new Set(['approved','declined']);

function stringField(value, max, label, min = 1) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max)
    throw new AdminError(400, label+' geçersiz.');
  return value.trim();
}
function staffUid(value) {
  const uid=stringField(value,128,'Kullanıcı ID');
  if (!/^[A-Za-z0-9_-]+$/.test(uid)) throw new AdminError(400,'Kullanıcı ID geçersiz.');
  return uid;
}
async function resolveStaffUid(db,value) {
  const id=staffUid(value);
  if(!/^[1-9][0-9]{7}$/.test(id))return id;
  const entry=await db.doc('publicUserIds/'+id).get();
  if(!entry.exists)throw new AdminError(404,'Bu VOXLİVE kullanıcı ID’si bulunamadı.');
  return staffUid(entry.get('uid'));
}
function requireStaffAuthentication(user, ownerUid) {
  // Only the configured Firebase account can enter with a verified Google session.
  const ownerGoogleSession = ownerUid && user?.uid === ownerUid &&
    user.firebase?.sign_in_provider === 'google.com' && user.email_verified === true;
  if (!ownerGoogleSession && (!user?.uid || !user.firebase?.sign_in_second_factor))
    throw new AdminError(403,'Yönetim paneli için iki aşamalı giriş gerekiyor.');
}
function requireRecent(user, now=Date.now()) {
  const age=now/1000-user.auth_time;
  if (!Number.isFinite(age) || age>900 || age< -60)
    throw new AdminError(403,'Bu işlem için yeniden giriş yap.');
}
function staffAccess(user, record, ownerUid) {
  requireStaffAuthentication(user,ownerUid);
  const legacy=user.voxliveAdmin || {};
  if (legacy.owner === true || (ownerUid && user.uid===ownerUid)) return {role:'owner',permissions:permissions.owner};
  if (record) {
    const role=record.role;
    return {role,permissions:staffRoles.includes(role) ? permissions[role] || [] : []};
  }
  if (legacy.superAdmin === true) return {role:'superAdmin',permissions:permissions.superAdmin};
  return {role:'legacy',permissions:permissions.superAdmin.filter(key=>
    !['managePartners','moderateAccounts','moderateRooms'].includes(key) && legacy[key] === true)};
}

function partnerView(doc, role) {
  const data=doc.data();
  const result={id:doc.id,name:data.name,kind:data.kind,stage:data.stage};
  if (role !== 'manager') result.intakeNote=data.intakeNote || '';
  if (role==='owner'||role==='superAdmin') {
    if(data.applicantUid)result.applicantUid=data.applicantUid;
    if(data.kind==='dealer'&&data.contact)result.contact=data.contact;
  }
  if (role !== 'bd') {
    result.managerNote=data.managerNote || '';
    result.managerUid=data.managerUid || '';
    result.managerStatus=data.managerStatus || 'onboarding';
    result.nextMeeting=data.nextMeeting || '';
    result.agencyId=data.agencyId || '';
  }
  return result;
}

async function staffAction({action,input,user,access,db,auth,at,ownerUid}) {
  const role=access.role;
  const staff=db.collection('adminStaff');
  const partners=db.collection('adminPartners');
  const audit=db.collection('adminAudit');
  const log=(action,target,details={})=>({actorUid:user.uid,action,target,at,...details});

  if (action==='auditList') {
    const snapshot=await audit.orderBy('at','desc').limit(30).get();
    return {items:snapshot.docs.map(doc=>{
      const data=doc.data();
      return {action:data.action,actorUid:data.actorUid,target:data.target || data.report || '',
        at:data.at?.toMillis?.() || null,reason:data.reason || ''};
    })};
  }
  if (action==='staffList') {
    const snapshot=await staff.limit(50).get();
    const accounts=snapshot.docs.length?await db.getAll(...snapshot.docs.map(doc=>db.doc('adultAccounts/'+doc.id))):[];
    return {items:snapshot.docs.map((doc,index)=>({uid:doc.id,
      publicId:typeof accounts[index]?.get('publicId')==='string'?accounts[index].get('publicId'):'',
      role:doc.get('role'),dealerId:doc.get('dealerId')||''}))};
  }
  if (action==='staffSet') {
    requireRecent(user);
    const uid=await resolveStaffUid(db,input.uid), next=input.role;
    const reason=stringField(input.reason,240,'Gerekçe',8);
    if (!staffRoles.includes(next) || uid===user.uid) throw new AdminError(400,'Bu rol değiştirilemez.');
    const dealerId=next==='dealer'?stringField(input.dealerId,20,'Bayi ID'):'';
    if(next==='dealer'){
      if(!/^[A-Za-z0-9]{20}$/.test(dealerId))throw new AdminError(400,'Onaylı bayi kaydının ID’sini gir.');
      const dealer=await partners.doc(dealerId).get();
      if(!dealer.exists||dealer.get('kind')!=='dealer'||dealer.get('stage')!=='approved'||dealer.get('applicantUid')!==uid)
        throw new AdminError(400,'Bayi ID’si bu kullanıcıya ait onaylı bir bayi kaydı değil.');
    }
    let target;
    try { target=await auth.getUser(uid); }
    catch(error) {
      if (error.code==='auth/user-not-found') throw new AdminError(404,'Firebase hesabı bulunamadı.');
      throw error;
    }
    if (uid===ownerUid || target.customClaims?.voxliveAdmin?.owner===true) throw new AdminError(403,'Sahip yetkisi bu panelden değiştirilemez.');
    const ref=staff.doc(uid);
    await db.runTransaction(async tx=>{
      const [current,ban]=await tx.getAll(ref,db.collection(banCollection).doc(uid));
      if(next!=='disabled' && banActive(ban))throw new AdminError(400,'Önce hesabın banını kaldır.');
      tx.set(ref,{role:next,...(next==='dealer'?{dealerId}:{}),updatedAt:at,updatedBy:user.uid});
      tx.create(audit.doc(),log('staff.role',uid,{previous:current.get('role') || null,role:next,...(dealerId?{dealerId}:{}),reason}));
    });
    return {uid,role:next};
  }
  if (action==='partnersList') {
    // The equality filter enforces scope before any manager data is returned.
    const query=role==='manager' ? partners.where('managerUid','==',user.uid) : partners;
    const rows=await query.limit(50).get();
    return {items:rows.docs.filter(doc=>doc.get('kind')!=='dealer'||access.permissions.includes('managePartners')).map(doc=>partnerView(doc,role))};
  }

  requireRecent(user);
  if (action==='partnerCreate') {
    if (!['agency','publisher','dealer'].includes(input.kind)) throw new AdminError(400,'Kayıt türü geçersiz.');
    const name=stringField(input.name,80,'Ad');
    const ref=partners.doc();
    const intakeNote=typeof input.note==='string' && input.note.trim()
      ? stringField(input.note,500,'Başvuru notu') : '';
    await db.runTransaction(async tx=>{
      const settings=await tx.get(db.doc(settingsPath));
      const enabled=input.kind==='dealer'?settings.get('dealerEnabled')===true:settings.get('agencyEnabled')!==false;
      if(!enabled)throw new AdminError(403,'Bu başvuru türü kapalı.');
      if(input.kind==='dealer'&&!access.permissions.includes('managePartners'))throw new AdminError(403,'Bayi kaydı için yetkin yok.');
      tx.create(ref,{name,kind:input.kind,intakeNote,stage:'new',createdBy:user.uid,updatedAt:at});
      tx.create(audit.doc(),log('partner.create',ref.id));
    });
    return {id:ref.id};
  }
  if (action!=='partnerUpdate' || !/^[A-Za-z0-9]{20}$/.test(input.id || ''))
    throw new AdminError(400,'Başvuru kaydı geçersiz.');

  const ref=partners.doc(input.id);
  const assignedManager=access.permissions.includes('managePartners')&&input.managerUid!==undefined&&input.managerUid!==''
    ? await resolveStaffUid(db,input.managerUid) : '';
  await db.runTransaction(async tx=>{
    const [doc,settings]=await tx.getAll(ref,db.doc(settingsPath));
    if (!doc.exists || (role==='manager' && doc.get('managerUid')!==user.uid))
      throw new AdminError(404,'Kayıt bulunamadı.');
    const kind=doc.get('kind');
    const enabled=kind==='dealer'?settings.get('dealerEnabled')===true:settings.get('agencyEnabled')!==false;
    if(!enabled)throw new AdminError(403,'Bu başvuru türü kapalı.');
    if(kind==='dealer'&&!access.permissions.includes('managePartners'))throw new AdminError(403,'Bayi kaydı için yetkin yok.');
    if (role==='manager') {
      const manager=await tx.get(staff.doc(user.uid));
      if (manager.get('role')!=='manager') throw new AdminError(403,'Menajer yetkisi kaldırıldı.');
      const managerNote=stringField(input.note,500,'Menajer notu');
      const patch={managerNote,updatedAt:at};
      if(input.managerStatus!==undefined){
        if(!['onboarding','active','paused'].includes(input.managerStatus))throw new AdminError(400,'Takip durumu geçersiz.');
        patch.managerStatus=input.managerStatus;
      }
      if(input.nextMeeting!==undefined){
        const date=input.nextMeeting;
        if(typeof date!=='string'||(date!=='' && (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
            !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date)))
          throw new AdminError(400,'Görüşme tarihi geçersiz.');
        patch.nextMeeting=date;
      }
      tx.update(ref,patch);
    } else {
      const stage=input.stage;
      if (!stages.includes(stage)) throw new AdminError(400,'Aşama geçersiz.');
      if (role==='bd' && (terminal.has(doc.get('stage')) || terminal.has(stage)))
        throw new AdminError(403,'Son karar için yönetici yetkisi gerekiyor.');
      if (role==='bd') {
        const row=await tx.get(staff.doc(user.uid));
        if (row.get('role')!=='bd') throw new AdminError(403,'BD yetkisi kaldırıldı.');
      }
      const patch={stage,updatedAt:at};
      if (typeof input.note==='string' && input.note.trim()) patch.intakeNote=stringField(input.note,500,'Başvuru notu');
      if (access.permissions.includes('managePartners') && input.managerUid!==undefined) {
        const uid=assignedManager;
        if (uid) {
          if (stage!=='approved') throw new AdminError(400,'Menajer yalnızca onaylı kayda atanabilir.');
          const manager=await tx.get(staff.doc(uid));
          if (manager.get('role')!=='manager') throw new AdminError(400,'Atanacak hesap etkin bir menajer olmalı.');
        }
        patch.managerUid=uid;
      }
      if (stage!=='approved') patch.managerUid='';
      if(kind==='publisher' && access.permissions.includes('managePartners') && input.agencyId!==undefined){
        if(input.agencyId!==''){
          if(typeof input.agencyId!=='string'||!/^[A-Za-z0-9]{20}$/.test(input.agencyId))
            throw new AdminError(400,'Ajans kimliği geçersiz.');
          const agency=await tx.get(partners.doc(input.agencyId));
          if(!agency.exists||agency.get('kind')!=='agency'||agency.get('stage')!=='approved'||stage!=='approved')
            throw new AdminError(400,'Yalnızca onaylı yayıncı ve ajans eşleştirilebilir.');
        }
        patch.agencyId=input.agencyId;
      }
      if(stage!=='approved')patch.agencyId='';
      tx.update(ref,patch);
    }
    tx.create(audit.doc(),log('partner.update',ref.id,{stage:role==='manager'?doc.get('stage'):input.stage}));
  });
  return {id:ref.id};
}

module.exports={names,requireStaffAuthentication,requireRecent,staffUid,staffAccess,staffAction};
