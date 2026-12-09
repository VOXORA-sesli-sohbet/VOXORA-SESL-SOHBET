'use strict';

const {path:settingsPath}=require('./platform-settings');
const kinds=['agency','publisher','dealer'];
const validContact=/^[1-9][0-9]{7,14}$/;

async function submitPartnerApplication({db,uid,input,check,at}) {
  const kind=input.kind;
  const name=typeof input.name==='string'?input.name.trim():'';
  const note=typeof input.note==='string'?input.note.trim():'';
  const contact=typeof input.contact==='string'?input.contact.trim().replace(/^\+/,''):'';
  check(kinds.includes(kind) && name.length>=2 && name.length<=80 && note.length<=500 &&
    (kind!=='dealer'||validContact.test(contact)),'Başvuru bilgilerini kontrol et.');
  const marker=db.doc('partnerApplicants/'+uid+'/applications/'+kind);
  const partners=db.collection('adminPartners');
  return db.runTransaction(async tx=>{
    const [previous,settings]=await tx.getAll(marker,db.doc(settingsPath));
    const enabled=kind==='dealer'?settings.get('dealerEnabled')===true:settings.get('agencyEnabled')!==false;
    check(enabled,'Bu başvuru türü şu anda kapalı.',403);
    const ref=previous.exists?partners.doc(previous.get('id')):partners.doc();
    const saved=await tx.get(ref);
    if(saved.exists){
      check(saved.get('applicantUid')===uid,'Başvuru hesabını doğrula.',403);
      if(saved.get('stage')!=='declined')return {id:ref.id,stage:saved.get('stage')};
    }
    tx.set(ref,{kind,name,intakeNote:note,stage:'new',applicantUid:uid,createdBy:uid,updatedAt:at,
      ...(kind==='dealer'?{contact}:{})});
    tx.set(marker,{id:ref.id});
    tx.create(db.collection('adminAudit').doc(),{actorUid:uid,action:'partner.apply',target:ref.id,kind,at});
    return {id:ref.id,stage:'new'};
  });
}

async function ownPartnerApplications(db,uid) {
  const markers=await db.getAll(...kinds.map(kind=>db.doc('partnerApplicants/'+uid+'/applications/'+kind)));
  const refs=markers.filter(doc=>doc.exists).map(doc=>db.doc('adminPartners/'+doc.get('id')));
  if(!refs.length)return [];
  return (await db.getAll(...refs)).filter(doc=>doc.exists&&doc.get('applicantUid')===uid).map(doc=>{
    const {name,kind,stage,agencyId}=doc.data();
    return {id:doc.id,name,kind,stage,agencyId:agencyId||''};
  });
}

async function publicDealers(db) {
  const settings=await db.doc(settingsPath).get();
  if(settings.get('dealerEnabled')!==true)return {enabled:false,dealers:[]};
  const result=await db.collection('adminPartners').where('kind','==','dealer')
    .where('stage','==','approved').limit(50).get();
  return {enabled:true,dealers:result.docs.filter(doc=>validContact.test(doc.get('contact')||'')).map(doc=>{
    const {name,contact}=doc.data();
    return {id:doc.id,name,contact};
  })};
}

module.exports={submitPartnerApplication,ownPartnerApplications,publicDealers};
