'use strict';

const eventId=/^[A-Za-z0-9]{20}$/;

function eventStatus(event,now) {
  if(now>=event.endsAt)return 'finished';
  if(event.paused)return 'paused';
  if(now<event.startsAt)return 'scheduled';
  return 'active';
}

async function eventScores(db,tx,giftId,recipient,points,now){
  if(!points)return [];
  const events=await tx.get(db.collection('publishedGiftEvents').where('endsAt','>',now));
  const matches=events.docs.filter(doc=>{
    const event=doc.data();
    return eventStatus(event,now)==='active' && (!event.giftIds.length || event.giftIds.includes(giftId));
  });
  if(!matches.length)return [];
  const profile=await tx.get(db.doc('users/'+recipient));
  const scores=await tx.getAll(...matches.map(doc=>doc.ref.collection('scores').doc(recipient)));
  return scores.map(score=>({
    ref:score.ref,points:(score.get('points')??0)+points,
    name:profile.get('displayName')||'Üye'
  }));
}

async function publicEvents(db,input,check,now=Date.now()){
  const events=db.collection('publishedGiftEvents');
  const {id}=input;
  if(id!==undefined){
    check(typeof id==='string'&&eventId.test(id),'Etkinlik bulunamadı.',404);
    const doc=await events.doc(id).get();
    check(doc.exists,'Etkinlik bulunamadı.',404);
    const scores=await doc.ref.collection('scores').orderBy('points','desc').limit(10).get();
    return {item:describe(doc,now),ranking:scores.docs.map(row=>{
      const {name,points}=row.data();
      return {name,points};
    })};
  }
  const [pending,finished]=await Promise.all([
    events.where('endsAt','>',now).orderBy('endsAt').limit(30).get(),
    events.where('endsAt','<=',now).orderBy('endsAt','desc').limit(10).get()
  ]);
  return {items:[...pending.docs,...finished.docs].map(doc=>describe(doc,now))};
}

function describe(doc,now){
  const {name,description,imageUrl,startsAt,endsAt,paused,rewards}=doc.data();
  return {id:doc.id,name,description,imageUrl,startsAt,endsAt,paused,rewards,
    status:eventStatus({startsAt,endsAt,paused},now)};
}

module.exports={eventStatus,eventScores,publicEvents};
