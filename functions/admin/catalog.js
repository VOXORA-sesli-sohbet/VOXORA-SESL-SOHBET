'use strict';

const {AdminError}=require('./policy');
const {requireRecent}=require('./staff');
const {path,appSettings}=require('../platform-settings');
const kinds=['coinPackage','gift','vip','svip','nobility','entryEffect','profileFrame','store','task','event','announcement'];

function text(value,max,required=false){
  if(value===undefined&&!required)return '';
  if(typeof value!=='string'||value.trim().length>max||(required&&!value.trim()))
    throw new AdminError(400,'Metin alanı geçersiz.');
  return value.trim();
}
function whole(value,maximum){
  if(!Number.isSafeInteger(value)||value<0||value>maximum)throw new AdminError(400,'Sayısal değer geçersiz.');
  return value;
}
function cover(value){
  const input=text(value,700);
  if(!input)return '';
  let parsed;
  try{parsed=new URL(input);}catch{throw new AdminError(400,'Geçerli bir HTTPS görsel adresi gir.');}
  if(parsed.protocol!=='https:'||parsed.username||parsed.password)throw new AdminError(400,'Geçerli bir HTTPS görsel adresi gir.');
  return parsed.href;
}
async function catalogAction({action,input,user,db,at}){
  const catalog=db.collection('adminCatalog');
  const audit=db.collection('adminAudit');
  if(action==='settingsGet')return appSettings(db);
  if(action==='announcementSave'){
    requireRecent(user);
    if(typeof input.announcement!=='string')throw new AdminError(400,'Duyuru metni geçersiz.');
    const announcement=text(input.announcement,240);
    const reason=text(input.reason,500,true);
    if(reason.length<8)throw new AdminError(400,'Duyuru işlemi için en az 8 karakter gerekçe gir.');
    await db.runTransaction(async tx=>{
      tx.set(db.doc(path),{announcement},{merge:true});
      tx.create(audit.doc(),{actorUid:user.uid,action:announcement?'announcement.publish':'announcement.remove',
        target:'app',reason,at});
    });
    return {announcement};
  }
  if(action==='catalogList'){
    if(!kinds.includes(input.kind))throw new AdminError(400,'Katalog türü geçersiz.');
    const rows=await catalog.where('kind','==',input.kind).limit(51).get();
    return {items:rows.docs.slice(0,50).map(doc=>({id:doc.id,...doc.data()})),limited:rows.size>50};
  }
  requireRecent(user);
  if(action==='settingsSave'){
    const {maintenance,voiceEnabled,broadcastEnabled}=input;
    if([maintenance,voiceEnabled,broadcastEnabled].some(value=>typeof value!=='boolean'))
      throw new AdminError(400,'Ayarlar geçersiz.');
    const previous=await appSettings(db);
    const {dealerEnabled=previous.dealerEnabled,agencyEnabled=previous.agencyEnabled}=input;
    if([dealerEnabled,agencyEnabled].some(value=>typeof value!=='boolean'))
      throw new AdminError(400,'Bayi veya ajans ayarı geçersiz.');
    const settings={dealerEnabled,agencyEnabled,maintenance,voiceEnabled,broadcastEnabled,minVersion:whole(input.minVersion,1000000),
      notice:text(input.notice,240)};
    const reason=text(input.reason,500,true);
    if(reason.length<8)throw new AdminError(400,'Ayar değişikliği için en az 8 karakter gerekçe gir.');
    await db.runTransaction(async tx=>{
      tx.set(db.doc(path),settings,{merge:true});
      tx.create(audit.doc(),{actorUid:user.uid,action:'settings.update',target:'app',reason,at});
    });
    return settings;
  }
  if(!kinds.includes(input.kind))throw new AdminError(400,'Katalog türü geçersiz.');
  if(input.id!==undefined && (typeof input.id!=='string'||!/^[a-zA-Z0-9]{20}$/.test(input.id)))
    throw new AdminError(400,'Katalog kaydı geçersiz.');
  const ref=input.id?catalog.doc(input.id):catalog.doc();
  if(!['draft','published','archived'].includes(input.state))throw new AdminError(400,'Katalog durumu geçersiz.');
  const cosmetic=['entryEffect','profileFrame'].includes(input.kind);
  const membership=['vip','svip','nobility'].includes(input.kind);
  if(input.state==='published'&&input.kind!=='gift'&&!cosmetic&&!membership)throw new AdminError(409,'Bu türün mobil bağlantısı henüz hazır değil. Taslak olarak kaydet.');
  const category=input.kind==='gift'?(input.category??'custom'):'';
  if(input.kind==='gift'&&!['custom','popular','luxury','vip','event'].includes(category))
    throw new AdminError(400,'Hediye kategorisi geçersiz.');
  const diamondReward=input.kind==='gift'&&input.diamondReward!==undefined?whole(input.diamondReward,100000000):undefined;
  const tier=membership&&input.tier!==undefined?whole(input.tier,15):undefined;
  const values={category,
    kind:input.kind,name:text(input.name,80,true),description:text(input.description,320),
    imageUrl:cover(input.imageUrl),amount:whole(input.amount,100000000),
    priceMinor:whole(input.priceMinor,100000000),durationDays:whole(input.durationDays,3650),
    state:input.state,updatedAt:at
  };
  if(cosmetic && !values.imageUrl)throw new AdminError(400,'Çerçeve veya giriş efekti için HTTPS görsel adresi gerekli.');
  const published=db.collection(cosmetic?'publishedCosmeticCatalog':membership?'publishedMembershipCatalog':'publishedGiftCatalog').doc(ref.id);
  await db.runTransaction(async tx=>{
    const previous=await tx.get(ref);
    if(input.id && (!previous.exists||previous.get('kind')!==input.kind))
      throw new AdminError(404,'Katalog kaydı bulunamadı.');
    if(input.kind==='gift')values.diamondReward=diamondReward??previous.get('diamondReward')??0;
    if(membership)values.tier=tier??previous.get('tier')??0;
    if(membership&&values.tier>0&&values.amount===0)
      throw new AdminError(400,'Üyelik seviyesi için bir yükleme eşiği gir.');
    tx.set(ref,values);
    if(input.kind==='gift'||cosmetic||membership){
      if(values.state==='published'){
        const {name,description,imageUrl,amount}=values;
        tx.set(published,{kind:values.kind,name,description,imageUrl,amount,category,durationDays:values.durationDays,updatedAt:at,
          ...(input.kind==='gift'?{diamondReward:values.diamondReward}:{}),...(membership?{tier:values.tier}:{})});
      }else tx.delete(published);
    }
    tx.create(audit.doc(),{actorUid:user.uid,action:'catalog.save',target:ref.id,kind:values.kind,at});
  });
  return {id:ref.id};
}
module.exports={catalogAction};
