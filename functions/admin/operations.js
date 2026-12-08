'use strict';

const {ParticipantInfo_State,TrackSource}=require('livekit-server-sdk');
const {Timestamp} = require('firebase-admin/firestore');

async function operatingMetrics(db, media) {
  const utcOffset=3*60*60*1000;
  const now=Date.now();
  const today=Math.floor((now+utcOffset)/86400000)*86400000-utcOffset;
  const start=Timestamp.fromMillis(today-29*86400000);
  const registrations=db.collection('adultAccounts').where('registeredAt','>=',start);
  const [daily,weekly,monthly,network]=await Promise.all([
    db.collection('adultAccounts').where('registeredAt','>=',Timestamp.fromMillis(today)).count().get(),
    db.collection('adultAccounts').where('registeredAt','>=',Timestamp.fromMillis(today-6*86400000)).count().get(),
    registrations.count().get(),
    Promise.resolve().then(media).catch(()=>null)
  ]);
  return {registrations:[daily.data().count,weekly.data().count,monthly.data().count],network};
}

async function mediaMetrics(service,db){
  const rooms=(await service.listRooms()).filter(room=>/^voxlive-[a-zA-Z0-9]{20}$/.test(room.name));
  const live=rooms.filter(room=>room.numParticipants>0);
  const network={rooms:live.length,connections:live.reduce((s,room)=>s+room.numParticipants,0),
    broadcasts:null,listeners:null,viewers:null,unique:null};
  if(live.length>40)return network;
  if(!live.length)return {...network,broadcasts:0,listeners:0,viewers:0,unique:0};
  const [records,groups]=await Promise.all([
    db.getAll(...live.map(room=>db.doc('rooms/'+room.name.slice(8)))),
    Promise.all(live.map(room=>service.listParticipants(room.name)))
  ]);
  const identities=new Set();
  network.broadcasts=0;network.listeners=0;network.viewers=0;
  groups.forEach((people,i)=>{
    if(records[i].get('status')!=='open')return;
    const broadcast=records[i].get('mediaMode')==='broadcast';
    const active=people.filter(person=>person.state===ParticipantInfo_State.ACTIVE && !person.permission?.hidden);
    if(broadcast && active.some(person=>person.permission?.canPublish===true &&
       person.tracks?.some(track=>track.source===TrackSource.CAMERA && track.muted!==true)))network.broadcasts++;
    for(const person of active){
      identities.add(person.identity);
      const publishing=person.tracks?.some(track=>!track.muted && (track.source===TrackSource.CAMERA || track.source===TrackSource.MICROPHONE));
      if(!publishing && broadcast)network.viewers++;
      else if(!publishing)network.listeners++;
    }
  });
  network.unique=identities.size;
  return network;
}

module.exports={operatingMetrics,mediaMetrics};
