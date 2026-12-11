'use strict';

const {path:settingsPath}=require('./platform-settings');
const {banActive}=require('./account-access');

const idPattern=/^[A-Za-z0-9]{20}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const validUser=/^[A-Za-z0-9_-]{1,128}$/;

async function dealerCoins({db,uid,input,check,at,management=false}){
  const {dealerId,id,amount}=input;
  check(typeof dealerId==='string'&&idPattern.test(dealerId),'Bayi kayıt ID’si geçersiz.');
  const partner=db.doc('adminPartners/'+dealerId);
  const stock=db.doc('dealerStocks/'+dealerId);
  const settings=db.doc(settingsPath);
  if(input.action==='dealerStock'||input.action==='dealerHistory'){
    const [dealerRecord,balance,policy]=await db.getAll(partner,stock,settings);
    check(dealerRecord.get('kind')==='dealer'&&dealerRecord.get('stage')==='approved'&&
      (management||dealerRecord.get('applicantUid')===uid&&policy.get('dealerEnabled')===true),
      'Bu bayi için erişim yok.',403);
    const result={balance:balance.get('balance')??0};
    if(input.action==='dealerHistory'){
      const rows=await stock.collection('entries').orderBy('at','desc').limit(30).get();
      result.items=rows.docs.filter(doc=>doc.get('management')!==true).map(doc=>({
        buyer:doc.get('buyer')||'',amount:doc.get('amount')||0,balance:doc.get('balance')||0,
        reason:doc.get('reason')||'',at:doc.get('at')?.toMillis?.()||null
      }));
    }
    return result;
  }

  const reason=typeof input.reason==='string'?input.reason.trim():'';
  check(typeof id==='string'&&uuid.test(id)&&Number.isSafeInteger(amount)&&amount!==0&&
    Math.abs(amount)<=100000000&&reason.length>=8&&reason.length<=240,'Tutarı ve işlem gerekçesini kontrol et.');
  const buyer=management?'':input.buyer;
  check(management||amount>0&&typeof buyer==='string'&&validUser.test(buyer),'Alıcı ID’si geçersiz.');
  const entry=stock.collection('entries').doc(id);
  return db.runTransaction(async tx=>{
    const [dealer,current,previous,policy]=await tx.getAll(partner,stock,entry,settings);
    check(dealer.get('kind')==='dealer'&&dealer.get('stage')==='approved'&&
      (management||dealer.get('applicantUid')===uid&&policy.get('dealerEnabled')===true),
      'Bu bayi için erişim yok.',403);
    if(previous.exists){
      check(previous.get('amount')===amount&&previous.get('buyer')===buyer&&previous.get('actorUid')===uid&&
        previous.get('reason')===reason&&previous.get('management')===management,'İşlem kimliği kullanıldı.',409);
      return {balance:previous.get('balance')};
    }
    const oldBalance=current.get('balance')??0;
    const balance=oldBalance+(management?amount:-amount);
    check(Number.isSafeInteger(oldBalance)&&oldBalance>=0&&Number.isSafeInteger(balance)&&balance>=0,
      'Bayi stoğu yetersiz veya işlem aralığı aşıldı.',409);
    if(!management){
      const buyerUid=/^[1-9][0-9]{7}$/.test(buyer)?(await tx.get(db.doc('publicUserIds/'+buyer))).get('uid'):buyer;
      check(typeof buyerUid==='string'&&validUser.test(buyerUid)&&buyerUid!==uid,'Geçerli bir alıcı seç.');
      const wallet=db.doc('coinWallets/'+buyerUid);
      const [account,ban,stored]=await tx.getAll(db.doc('adultAccounts/'+buyerUid),db.doc('adminAccountBans/'+buyerUid),wallet);
      check(account.get('eligible')===true&&!banActive(ban),'Alıcı hesabı bulunamadı veya kısıtlı.',404);
      const buyerBalance=stored.get('balance')??0;
      const recharge=stored.get('dealerRechargeTotal')??0;
      check(Number.isSafeInteger(buyerBalance)&&buyerBalance>=0&&Number.isSafeInteger(buyerBalance+amount)&&
        Number.isSafeInteger(recharge)&&recharge>=0&&Number.isSafeInteger(recharge+amount),'Alıcının bakiye aralığı aşıldı.',409);
      tx.set(wallet,{balance:buyerBalance+amount,dealerRechargeTotal:recharge+amount,updatedAt:at},{merge:true});
      tx.create(wallet.collection('entries').doc(dealerId+'_'+id),{
        type:'dealer_recharge',amount,balance:buyerBalance+amount,at,dealerId
      });
    }
    tx.set(stock,{balance,updatedAt:at},{merge:true});
    tx.create(entry,{actorUid:uid,amount,buyer,management,balance,reason,at});
    if(management)tx.create(db.collection('adminAudit').doc(),{
      action:'dealer.stock',actorUid:uid,target:dealerId,amount,reason,at
    });
    return {balance};
  });
}
module.exports={dealerCoins};
