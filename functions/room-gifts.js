'use strict';

const {banActive}=require('./account-access');
const {pkGiftScore}=require('./room-pk');
const {qualifiedTier}=require('./vip-tier');
const {eventScores}=require('./gift-events');

const docId=/^[A-Za-z0-9]{20}$/;
const uidId=/^[A-Za-z0-9_-]{1,128}$/;
const requestId=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function sendRoomGift({db,uid,input,at,check,peopleInRoom}) {
  const {id,roomId,giftId,recipient,coins,diamonds,quantity=1}=input;
  check(typeof id==='string' && requestId.test(id) && typeof roomId==='string' && docId.test(roomId) &&
    typeof giftId==='string' && docId.test(giftId) && typeof recipient==='string' && uidId.test(recipient) &&
    uid!==recipient && Number.isSafeInteger(quantity) && quantity>=1 && quantity<=99 && Number.isSafeInteger(coins) && coins>0 && Number.isSafeInteger(diamonds) && diamonds>0,
    'Oda, hediye ve alıcı bilgilerini kontrol et.');
  const room=db.doc('rooms/'+roomId);
  const senderWallet=db.doc('coinWallets/'+uid);
  const receiverWallet=db.doc('diamondWallets/'+recipient);
  const sent=senderWallet.collection('entries').doc(id);

  function prior(record) {
    if(!record.exists)return null;
    check(record.get('type')==='gift_sent' && record.get('roomId')===roomId &&
      record.get('giftId')===giftId && record.get('recipient')===recipient &&
      record.get('amount')===-coins && record.get('diamonds')===diamonds && (record.get('quantity')??1)===quantity,
    'Bu işlem kimliği başka bir harekete ait.',409);
    return {id,coins,diamonds,balance:record.get('balance')};
  }

  const completed=prior(await sent.get());
  if(completed)return completed;
  check(typeof peopleInRoom==='function','Oda bağlantısı doğrulanamadı.',503);
  const connected=await peopleInRoom(roomId);
  check(connected.has(uid) && connected.has(recipient),'Hediyeyi göndermek için ikiniz de ses kanalında olmalısınız.',403);

  return db.runTransaction(async tx=>{
    const [previous,stage,gift,member,senderBan,recipientBan,wallet,diamondWallet]=await tx.getAll(
      sent,room,db.doc('publishedGiftCatalog/'+giftId),db.doc('adultAccounts/'+recipient),
      db.doc('adminAccountBans/'+uid),db.doc('adminAccountBans/'+recipient),senderWallet,receiverWallet);
    const replay=prior(previous);
    if(replay)return replay;
    check(stage.get('status')==='open','Oda kapalı.',403);
    if(stage.get('access')==='locked'){
      const members=await tx.getAll(room.collection('members').doc(uid),room.collection('members').doc(recipient));
      check([uid,recipient].every((account,index)=>stage.get('createdBy')===account || members[index].exists),
        'Bu odaya erişim yok.',403);
    }
    check(member.get('eligible')===true && !banActive(senderBan) && !banActive(recipientBan),
      'Bu hesaplar arasında hediye gönderilemiyor.',403);
    check(gift.exists && gift.get('amount')*quantity===coins && gift.get('diamondReward')*quantity===diamonds,
      'Hediye artık bu fiyatla gönderilemiyor. Kataloğu yeniden aç.',409);
    if(gift.get('category')==='vip'){
      const tiers=await tx.get(db.collection('publishedMembershipCatalog').where('kind','in',['vip','svip']).limit(50));
      check(qualifiedTier(tiers.docs.map(row=>row.data()),wallet.get('dealerRechargeTotal')??0)>0,
        'Bu hediye için VIP veya SVIP seviyesi gerekli.',403);
    }
    const before=wallet.get('balance')??0;
    const previousDiamonds=diamondWallet.get('balance')??0;
    check(Number.isSafeInteger(before) && before>=coins,'Coin bakiyen yetersiz.',409);
    const balance=before-coins,newDiamonds=previousDiamonds+diamonds;
    check(Number.isSafeInteger(previousDiamonds) && previousDiamonds>=0 && Number.isSafeInteger(newDiamonds),
      'Elmas bakiyesi işlem aralığının dışında.',409);
    const now=Date.now();
    const activity=room.collection('messages').doc();
    const score=await pkGiftScore(db,tx,roomId,recipient,coins,now);
    const events=await eventScores(db,tx,giftId,recipient,(gift.get('eventPoints')??0)*quantity,now);
    for(const {ref,...result} of events){
      check(Number.isSafeInteger(result.points),'Etkinlik puanı işlem aralığının dışında.',409);
      tx.set(ref,result);
    }
    if(score)tx.update(score.ref,{[score.field]:score.value});
    const giftInfo={giftId,roomId,name:gift.get('name'),quantity,at};
    tx.create(activity,{senderId:uid,text:'🎁 '+quantity+' × '+giftInfo.name,
      giftAnimation:gift.get('animationUrl')??'',giftRecipient:recipient,createdAt:at});
    tx.set(senderWallet,{balance,updatedAt:at},{merge:true});
    const charisma=(diamondWallet.get('charisma')??0)+diamonds;
    check(Number.isSafeInteger(charisma),'Karizma puanı işlem aralığının dışında.',409);
    tx.set(receiverWallet,{balance:newDiamonds,charisma,updatedAt:at},{merge:true});
    tx.create(sent,{...giftInfo,type:'gift_sent',amount:-coins,balance,diamonds,recipient});
    tx.create(receiverWallet.collection('entries').doc(uid+'_'+id),
      {...giftInfo,type:'gift_received',amount:diamonds,balance:newDiamonds,sender:uid});
    return {id,coins,diamonds,balance};
  });
}

async function walletEntries(wallet) {
  const records=await wallet.collection('entries').orderBy('at','desc').limit(20).get();
  return records.docs.map(record=>{
    const {type,amount,at,name}=record.data();
    return {type,amount,name:name||'',time:at?.toMillis?.()??null};
  });
}

module.exports={sendRoomGift,walletEntries};
