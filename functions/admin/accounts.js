'use strict';

const {AdminError} = require('./policy');
const {staffUid,requireRecent} = require('./staff');
const {collection} = require('../account-access');

async function accountAction({action,input,user,db,auth,ownerUid,at,evict}) {
  const uid=staffUid(input.uid);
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
      banned:record.exists,protected:isProtected(staffEntry),authDisabled:account.disabled===true};
  }

  requireRecent(user);
  if (uid===user.uid) throw new AdminError(403,'Kendi hesabını kısıtlayamazsın.');
  const reason=typeof input.reason==='string'?input.reason.trim():'';
  if(reason.length<8||reason.length>500)throw new AdminError(400,'8–500 karakterlik gerekçe gerekli.');
  const banning=action==='accountBan';
  const changed=await db.runTransaction(async tx=>{
    const [current,staffEntry]=await tx.getAll(ban,staff);
    if(banning && isProtected(staffEntry)) throw new AdminError(403,'Etkin ekip veya sahip hesabı banlanamaz.');
    if(current.exists===banning)return false;
    if(banning)tx.create(ban,{at});
    else tx.delete(ban);
    tx.create(db.collection('adminAudit').doc(),{
      actorUid:user.uid,action:banning?'account.ban':'account.unban',target:uid,reason,at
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
