'use strict';

const {AdminError} = require('./policy');
const {requireRecent} = require('./staff');
const {memberUid}=require('./coins');
const {collection,banActive} = require('../account-access');
const {Timestamp} = require('firebase-admin/firestore');

async function accountAction({action,input,user,db,auth,ownerUid,at,evict}) {
  if(action==='accountSearch'){
    const name=typeof input.name==='string'?input.name.trim():'';
    if(name.length<2||name.length>30||/[\u0000-\u001F]/.test(name))throw new AdminError(400,'2–30 karakterlik kullanıcı adı gir.');
    const profiles=await db.collection('users').where('displayName','==',name).limit(15).get();
    return {items:profiles.docs.map(doc=>({uid:doc.id,name:doc.get('displayName')}))};
  }
  const uid=await memberUid(db,input.uid);
  let account;
  try { account=await auth.getUser(uid); }
  catch(error) {
    if(error.code==='auth/user-not-found')throw new AdminError(404,'Hesap bulunamadı.');
    throw error;
  }

  const ban=db.collection(collection).doc(uid);
  const staff=db.collection('adminStaff').doc(uid);
  const profile=db.collection('users').doc(uid);
  const claims=account.customClaims?.voxliveAdmin ?? {};
  const isProtected=staffEntry=>uid===ownerUid || claims.owner===true ||
    (staffEntry.exists ? staffEntry.get('role')!=='disabled' :
      Object.values(claims).some(value=>value===true));

  if(action==='accountDetail'){
    const [record,staffEntry,person]=await db.getAll(ban,staff,profile);
    return {uid,name:person.get('displayName') || account.displayName || 'Üye',
      banned:banActive(record),expiresAt:record.get('expiresAt')?.toMillis?.() || null,protected:isProtected(staffEntry),authDisabled:account.disabled===true};
  }

  requireRecent(user);
  if (uid===user.uid) throw new AdminError(403,'Kendi hesabını kısıtlayamazsın.');
  const reason=typeof input.reason==='string'?input.reason.trim():'';
  if(reason.length<8||reason.length>500)throw new AdminError(400,'8–500 karakterlik gerekçe gerekli.');
  const banning=action==='accountBan';
  const durations={day:86400000,week:604800000};
  const duration=input.duration||'permanent';
  if(banning && !['permanent','day','week','custom'].includes(duration))throw new AdminError(400,'Ban süresi geçersiz.');
  const now=Date.now();
  let expiration=Object.hasOwn(durations,duration)?now+durations[duration]:null;
  if(banning && duration==='custom'){
    if(typeof input.expiresAt!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(input.expiresAt))
      throw new AdminError(400,'Ban bitişi geçersiz.');
    expiration=Date.parse(input.expiresAt);
    if(!Number.isFinite(expiration)||expiration<=now||expiration>now+365*86400000)
      throw new AdminError(400,'Ban bitişi önümüzdeki bir yıl içinde olmalı.');
  }
  const expiresAt=expiration===null?null:Timestamp.fromMillis(expiration);
  const changed=await db.runTransaction(async tx=>{
    const [current,staffEntry]=await tx.getAll(ban,staff);
    if(banning && isProtected(staffEntry)) throw new AdminError(403,'Etkin ekip veya sahip hesabı banlanamaz.');
    if(banning ? banActive(current,now) : !current.exists)return false;
    if(banning)tx.set(ban,{at,expiresAt});
    else tx.delete(ban);
    tx.create(db.collection('adminAudit').doc(),{
      actorUid:user.uid,action:banning?'account.ban':'account.unban',target:uid,reason,at,...(banning && expiresAt?{expiresAt}:{})
    });
    return true;
  });

  let roomsUpdated=true;
  if(banning){
    // The Firestore restriction is already committed. Retrying this action is safe.
    try { roomsUpdated=await evict(uid); } catch { roomsUpdated=false; }
  }
  return {uid,banned:banning,changed,roomsUpdated};
}

module.exports={accountAction};
