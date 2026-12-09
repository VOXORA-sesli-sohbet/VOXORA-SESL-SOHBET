'use strict';

const {AdminError}=require('./policy');
const {requireRecent,staffUid}=require('./staff');
const {walletEntries}=require('../room-gifts');

async function memberUid(db,value){
  const id=staffUid(value);
  if(!/^[1-9][0-9]{7}$/.test(id))return id;
  const entry=await db.doc('publicUserIds/'+id).get();
  return entry.exists?staffUid(entry.get('uid')):id;
}

async function coinAction({action,input,user,db,at}){
  if(action==='coinPending'){
    const snapshot=await db.collection('coinGrants').where('status','==','pending').limit(30).get();
    return {items:snapshot.docs.map(doc=>({id:doc.id,...doc.data()}))};
  }
  const uid=action==='coinWallet'?await memberUid(db,input.uid):null;
  if(uid){
    if(!(await db.doc('adultAccounts/'+uid).get()).get('eligible'))throw new AdminError(404,'Üye bulunamadı.');
    const coin=db.doc('coinWallets/'+uid), diamond=db.doc('diamondWallets/'+uid);
    const [[wallet,diamondWallet],entries,diamondEntries]=await Promise.all([
      db.getAll(coin,diamond),walletEntries(coin),walletEntries(diamond)
    ]);
    return {uid,balance:wallet.get('balance')??0,diamonds:diamondWallet.get('balance')??0,entries,diamondEntries};
  }
  requireRecent(user);
  if(typeof input.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(input.id))
    throw new AdminError(400,'İşlem kimliği geçersiz.');
  const approving=action==='coinApprove';
  const grant=db.collection('coinGrants').doc(input.id);
  const target=approving?null:await memberUid(db,input.uid);
  const reason=typeof input.reason==='string'?input.reason.trim():'';
  if(!approving && (!Number.isSafeInteger(input.amount)||input.amount<1||reason.length<8||reason.length>500))
    throw new AdminError(400,'Pozitif tam coin miktarı ve 8–500 karakter gerekçe gir.');
  return db.runTransaction(async tx=>{
    const record=await tx.get(grant);
    if(approving && !record.exists)throw new AdminError(404,'İşlem bulunamadı.');
    const request=approving?record.data():{uid:target,amount:input.amount,reason,requestedBy:user.uid};
    if(approving&&request.requestedBy===user.uid)throw new AdminError(403,'İşlemi başka bir yetkili onaylamalı.');
    if(!approving&&record.exists){
      const saved=record.data();
      if(saved.requestedBy!==user.uid||saved.uid!==target||saved.amount!==input.amount||saved.reason!==reason)
        throw new AdminError(409,'İşlem kimliği başka bir yüklemeye ait.');
      return {id:grant.id,status:saved.status};
    }
    if(approving&&request.status!=='pending')return {id:grant.id,status:request.status};
    const wallet=db.doc('coinWallets/'+request.uid);
    const [member,current]=await tx.getAll(db.doc('adultAccounts/'+request.uid),wallet);
    if(member.get('eligible')!==true)throw new AdminError(404,'Üye bulunamadı.');
    const oldBalance=current.get('balance')??0,balance=oldBalance+request.amount;
    if(!Number.isSafeInteger(oldBalance)||oldBalance<0||!Number.isSafeInteger(balance))
      throw new AdminError(409,'Bakiye güvenli işlem aralığının dışında.');
    const status=!approving&&request.amount>=100000?'pending':'applied';
    if(status==='applied'){
      tx.set(wallet,{balance,updatedAt:at},{merge:true});
      tx.create(wallet.collection('entries').doc(grant.id),{
        type:'owner_credit',amount:request.amount,balance,requestedBy:request.requestedBy,appliedBy:user.uid,at
      });
    }
    if(approving)tx.update(grant,{status,approvedBy:user.uid,approvedAt:at});
    else tx.create(grant,{...request,status,at});
    tx.create(db.collection('adminAudit').doc(),{
      action:approving?'coin.approve':'coin.grant',actorUid:user.uid,target:request.uid,
      amount:request.amount,reason:request.reason,status,grantId:grant.id,at
    });
    return {id:grant.id,status};
  });
}

module.exports={coinAction,memberUid};
