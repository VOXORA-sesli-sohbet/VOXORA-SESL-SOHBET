'use strict';

const {ParticipantInfo_State}=require('livekit-server-sdk');
const {Timestamp}=require('firebase-admin/firestore');
const {AdminError,roomId} = require('./policy');
const {requireRecent} = require('./staff');

function exposeRoom(doc) {
  const data=doc.data();
  const mode=['call','broadcast'].includes(data.mediaMode)?data.mediaMode:'voice';
  return {id:doc.id,name:String(data.name || 'VOXLİVE odası').slice(0,80),mode,
    ownerUid:data.createdBy || '',locked:data.access==='locked',status:data.status};
}

async function roomAction({action,input,user,db,at,closeMedia,listMediaParticipants}) {
  const rooms=db.collection('rooms');
  if(action==='roomsList'){
    const status=input.status===undefined?'open':input.status;
    if(!['open','closed'].includes(status))throw new AdminError(400,'Geçersiz oda durumu.');
    const snapshot=await rooms.where('status','==',status).limit(51).get();
    return {items:snapshot.docs.slice(0,50).map(exposeRoom),limited:snapshot.size>50};
  }

  if(typeof input.id!=='string'||!roomId.test(input.id))throw new AdminError(400,'Geçersiz oda kimliği.');
  const room=rooms.doc(input.id);
  if(action==='roomDetail'){
    const row=await room.get();
    if(!row.exists)throw new AdminError(404,'Oda bulunamadı.');
    return exposeRoom(row);
  }

  if(action==='roomParticipants'){
    const row=await room.get();
    if(!row.exists)throw new AdminError(404,'Oda bulunamadı.');
    if(row.get('mediaMode')==='call')throw new AdminError(403,'Özel görüşme katılımcıları panelde gösterilmez.');
    if(row.get('status')!=='open')return {items:[],limited:false};
    const people=await listMediaParticipants(input.id);
    const visible=people.filter(person=>person.state===ParticipantInfo_State.ACTIVE && !person.permission?.hidden);
    const listed=visible.slice(0,50);
    const roles=listed.length?await db.getAll(...listed.map(person=>room.collection('moderators').doc(person.identity))):[];
    return {limited:visible.length>50,items:listed.map((person,index)=>({
      name:String(person.name||'Üye').slice(0,80),
      role:row.get('createdBy')===person.identity?'owner':roles[index].exists?'moderator':
        person.permission?.canPublish?'speaker':'listener'
    }))};
  }

  requireRecent(user);
  const reason=typeof input.reason==='string'?input.reason.trim():'';
  if(reason.length<8||reason.length>500)throw new AdminError(400,'8–500 karakterlik gerekçe gerekli.');
  const changed=await db.runTransaction(async tx=>{
    const row=await tx.get(room);
    if(!row.exists)throw new AdminError(404,'Oda bulunamadı.');
    if(row.get('status')==='closed')return false;
    if(row.get('status')!=='open')throw new AdminError(409,'Yalnız açık oda kapatılabilir.');
    tx.update(room,{status:'closed',closedAt:at});
    tx.create(db.collection('adminAudit').doc(),{
      actorUid:user.uid,action:'room.close',target:input.id,reason,at
    });
    return true;
  });

  // Closure in Firestore is definitive. Retry media cleanup without duplicating audit records.
  let mediaClosed;
  try { mediaClosed=await closeMedia(input.id); }
  catch { mediaClosed=false; }
  return {id:input.id,status:'closed',changed,mediaClosed};
}

async function ownerOverview(db){
  const queries=[
    db.collection('adminAccountBans'),
    db.collection('adminStaff').where('role','in',['superAdmin','manager','bd']),
    db.collection('adminPartners').where('stage','in',['new','contacted','review']),
    db.collection('rooms').where('status','==','open').where('mediaMode','==','broadcast'),
    db.collection('adminAccountBans').where('expiresAt','>',Timestamp.fromMillis(0)).where('expiresAt','<=',Timestamp.now())
  ];
  const [bannedAccounts,assignedStaff,applications,openBroadcasts,expired]=
    await Promise.all(
    queries.map(async query=>(await query.count().get()).data().count));
  return {bannedAccounts:bannedAccounts-expired,assignedStaff,applications,openBroadcasts};
}

module.exports={roomAction,ownerOverview};
