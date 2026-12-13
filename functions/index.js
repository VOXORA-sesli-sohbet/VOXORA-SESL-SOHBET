'use strict';
const {onRequest} = require('firebase-functions/v2/https');
const {onDocumentUpdated} = require('firebase-functions/v2/firestore');
const {defineSecret,defineString} = require('firebase-functions/params');
const {initializeApp} = require('firebase-admin/app');
const {getAuth} = require('firebase-admin/auth');
const {getFirestore} = require('firebase-admin/firestore');
const {AccessToken,RoomServiceClient,TrackSource,ParticipantInfo_State} = require('livekit-server-sdk');
const {issueVoiceAccess,VoiceRequestError,supportedSignIn} = require('./voice-logic');

const FIREBASE_PROJECT_ID='voxlive-9be45';
initializeApp({projectId:FIREBASE_PROJECT_ID});
const API_KEY=defineSecret('LIVEKIT_API_KEY');
const API_SECRET=defineSecret('LIVEKIT_API_SECRET');
// LiveKit WebSocket URL is public; keep only signing credentials in Secret Manager.
const VOICE_URL=defineString('LIVEKIT_URL',{
 default:''
});
const PROVIDER=defineString('LIVEKIT_PROVIDER',{default:''});
const {mediaProvider,cloudBuild} = require('./media-provider');
function configuredMedia() {
 return mediaProvider(PROVIDER.value(),VOICE_URL.value(),process.env.LIVEKIT_INTERNAL_URL);
}
const {validRoomIds, summarizeParticipants} = require('./room-presence');

const {CommunityError,runCommunity,requireAdult,roomAccess} = require('./community');
const {appSettings}=require('./platform-settings');
const {accountBanned,evictFromRooms} = require('./account-access');
async function verifyActiveAccount(token) {
 const account=await getAuth().verifyIdToken(token,true);
 if(await accountBanned(getFirestore(),account.uid))throw new CommunityError(403,'Hesabın askıya alındı.');
 return account;
}
const communityActions = new Set(['register','discover','visibility','createLockedRoom','createMediaRoom','unlockRoom','moderator','directThread','blockDirect','moments','postMoment','deleteMoment','giftCatalog','giftEvents','sendGift','wallet','walletHistory','membershipCatalog','partnerApply','partnerApplications','publicDealers','dealerStock','dealerTransfer','pkStatus','pkChallenge','pkDecision','roomSettings','publicId']);

exports.voiceToken=onRequest({
 region:'europe-west1',secrets:[API_KEY,API_SECRET],
 timeoutSeconds:20,memory:'256MiB',maxInstances:10,cors:false
}, async (req,res) => {
 res.set('Cache-Control','no-store');
 res.set('X-Content-Type-Options','nosniff');
 if(req.method!=='POST') return res.status(405).json({error:'METHOD_NOT_ALLOWED'});
 if(!req.is('application/json') || !req.body || typeof req.body !== 'object' || Array.isArray(req.body) || JSON.stringify(req.body).length>1024) {
   return res.status(400).json({error:'INVALID_REQUEST'});
 }
 const authHeader=String(req.get('authorization')||'');
 if(!/^Bearer [A-Za-z0-9_\-\.]+$/.test(authHeader)) {
   return res.status(401).json({error:'UNAUTHORIZED'});
 }
 async function readPolicy() {
   const policy=await appSettings(getFirestore());
   if(policy.maintenance)throw new CommunityError(503,policy.notice || 'Uygulama bakımda.');
   const version=Number(req.get('X-VOXLIVE-Version'));
   if(policy.minVersion>0 && (!Number.isSafeInteger(version)||version<policy.minVersion))
     throw new CommunityError(426,'Devam etmek için VOXLİVE’ı güncelle.');
   return policy;
 }
 let policy;
 if (communityActions.has(req.body.action)) {
   try {
     const account = await verifyActiveAccount(authHeader.slice(7));
     policy=await readPolicy();
     if(req.body.action==='createMediaRoom' &&
       (req.body.mediaMode==='broadcast' ? !policy.broadcastEnabled : !policy.voiceEnabled))
       return res.status(403).json({message:'Bu oda türü şu anda kapalı.'});
     if(req.body.action==='createLockedRoom'&&!policy.voiceEnabled)
       return res.status(403).json({message:'Sesli odalar şu anda kapalı.'});
     const peopleInRoom=async roomId=>{
       const media=configuredMedia(),key=API_KEY.value(),secret=API_SECRET.value();
       if(!media || !key || !secret)throw new CommunityError(503,'Oda bağlantısı doğrulanamadı.');
       try {
         const people=await new RoomServiceClient(media.serviceUrl,key,secret).listParticipants('voxlive-'+roomId);
         return new Set(people.filter(person=>person.state===ParticipantInfo_State.ACTIVE).map(person=>person.identity));
       } catch(error) {
         if(isMissingParticipant(error))return new Set();
         throw error;
       }
     };
     return res.json(await runCommunity(getFirestore(),account,req.body,
       () => FieldValue.serverTimestamp(),{peopleInRoom}));
   } catch (error) {
     if (error instanceof CommunityError) return res.status(error.status).json({message:error.message});
     if (String(error.code||'').startsWith('auth/')) return res.status(401).json({message:'Oturumunu yenile.'});
     console.error('Community operation failed',error?.code || error?.name);
     return res.status(503).json({message:'Topluluk servisine ulaşılamadı.'});
   }
 }
 const media=configuredMedia(),apiKey=API_KEY.value(),apiSecret=API_SECRET.value();
 if(!media || !apiKey || !apiSecret) {
   console.error('Voice service environment not configured');
   return res.status(503).json({error:'VOICE_NOT_CONFIGURED'});
 }
 const {serverUrl,serviceUrl}=media;
 const service=new RoomServiceClient(serviceUrl,apiKey,apiSecret);
 const adapters={
  serverUrl,
  verifyFirebaseToken:async token=>{
    const account = await verifyActiveAccount(token);
    if (supportedSignIn(account)) {
      await requireAdult(getFirestore(),account.uid);
      policy=await readPolicy();
    }
    return account;
  },
  getPublicRoom:async (id,uid)=>{
    const document=await getFirestore().collection('rooms').doc(id).get();
    if(document.get('mediaMode')==='broadcast' ? !policy.broadcastEnabled : !policy.voiceEnabled)return null;
    return await roomAccess(getFirestore(), document, uid) ? document.data() : null;
  },
  isMicApproved:async (roomId,uid)=>{
    const reqDoc=await getFirestore().collection('rooms').doc(roomId).collection('micRequests').doc(uid).get();
    return reqDoc.exists && reqDoc.get('status')==='approved';
  },
  ensureVoiceRoom:async (roomName,maxParticipants)=>{
    const exists=await service.listRooms([roomName]);
    if(exists.length) return;
    try {
      await service.createRoom({name:roomName,maxParticipants,emptyTimeout:60});
    } catch(error) {
      // Parallel requests may create the same room. Verify rather than
      // blindly treating all createRoom errors as "already exists".
      const retry=await service.listRooms([roomName]);
      if(!retry.length) throw error;
    }
  },
  signParticipant:async ({roomName,identity,displayName,canPublish,mediaMode})=>{
    const access=new AccessToken(apiKey,apiSecret,{identity,name:displayName,ttl:'5m'});
    access.addGrant({room:roomName,roomJoin:true,canSubscribe:true,
      canPublish:!!canPublish,canPublishData:false,canPublishSources:mediaMode === 'call' || mediaMode === 'broadcast'
        ? [TrackSource.MICROPHONE,TrackSource.CAMERA] : [TrackSource.MICROPHONE],
      roomAdmin:false,roomCreate:false,roomList:false,roomRecord:false});
    return access.toJwt();
  }
 };
 try {
  const token=authHeader.slice(7);
  if (req.body.action === 'presence') {
    const ids = req.body.roomIds;
    if (!validRoomIds(ids)) return res.status(400).json({error:'INVALID_ROOMS'});
    const account = await adapters.verifyFirebaseToken(token);
    if (!supportedSignIn(account))
      return res.status(403).json({error:'UNSUPPORTED_SIGN_IN'});
    const db = getFirestore();
    const rooms = await db.getAll(...ids.map(id => db.collection('rooms').doc(id)));
    const accessible = await Promise.all(rooms.map(room =>
      (room.get('mediaMode')==='broadcast' ? policy.broadcastEnabled : policy.voiceEnabled) && roomAccess(db,room,account.uid)));
    const open = rooms.filter((_,index) => accessible[index]);
    const active = open.length ? await service.listRooms(open.map(room => 'voxlive-'+room.id)) : [];
    const activeNames = new Set(active.map(room => room.name));
    const entries = await Promise.all(open.map(async room => {
      const name = 'voxlive-'+room.id;
      let people = [];
      if (activeNames.has(name)) {
        try {
          people = await service.listParticipants(name);
        } catch (error) {
          if (!isMissingParticipant(error)) throw error;
        }
      }
      return [room.id, summarizeParticipants(people, {
        activeState: ParticipantInfo_State.ACTIVE,
        microphoneSource: TrackSource.MICROPHONE,
        ...(room.get('mediaMode')==='broadcast'?{cameraSource:TrackSource.CAMERA,broadcaster:room.get('createdBy')}:{})
      })];
    }));
    return res.status(200).json({rooms:Object.fromEntries(entries)});
  }
  const response=await issueVoiceAccess({roomId:req.body.roomId,firebaseToken:token},adapters);
  return res.status(201).json(response);
 }catch(error){
  if(error instanceof CommunityError) return res.status(error.status).json({message:error.message});
  if(error instanceof VoiceRequestError) {
    return res.status(error.status).json({error:error.code,message:error.message});
  }
  if(String(error.code||'').startsWith('auth/')) {
    return res.status(401).json({error:'UNAUTHORIZED'});
  }
  console.error('Voice token issuance failed',error?.code||error?.name||'unknown');
  return res.status(503).json({error:'VOICE_UNAVAILABLE'});
 }
});


// Keep already-connected participants' publishing permissions in sync when
// an owner switches modes or approves/rejects a microphone request.
function voiceRoomService() {
 const media=configuredMedia(),key=API_KEY.value(),secret=API_SECRET.value();
 if(!media || !key || !secret) throw new Error('VOICE_NOT_CONFIGURED');
 return new RoomServiceClient(media.serviceUrl,key,secret);
}
const syncSettings={
 region:'europe-west1',secrets:[API_KEY,API_SECRET],
 timeoutSeconds:25,memory:'256MiB',retry:true
};
function isMissingParticipant(error) {
 return error?.code === 'not_found' || error?.status === 404;
}
async function syncParticipant(service, roomId, uid) {
 const roomRef=getFirestore().collection('rooms').doc(roomId);
 const roomName='voxlive-'+roomId;
 // Read current Firestore state; delivery of trigger events can be out of order.
 const [room, request]=await getFirestore().getAll(
   roomRef,roomRef.collection('micRequests').doc(uid)
 );
 if(!room.exists||room.get('status')!=='open')return;
 const mediaMode=room.get('mediaMode');
 const canPublish=(room.get('micMode')==='free' && mediaMode !== 'broadcast')||room.get('createdBy')===uid
   ||request.get('status')==='approved';
 try {
   await service.updateParticipant(roomName,uid,{permission:{
     canPublish,canPublishData:false,canSubscribe:true,
     canPublishSources:mediaMode === 'call' || mediaMode === 'broadcast'
       ? [TrackSource.MICROPHONE,TrackSource.CAMERA] : [TrackSource.MICROPHONE]
   }});
 } catch (error) {
   if (!isMissingParticipant(error)) throw error;
 }
}
exports.syncRoomMicMode=onDocumentUpdated({
 ...syncSettings,document:'rooms/{roomId}'
},async event=>{
 const before=event.data?.before.data(),after=event.data?.after.data();
 if(!before||!after||before.micMode===after.micMode)return;
 const roomId=event.params.roomId;
 const service=voiceRoomService();
 let people;
 try {
   people=await service.listParticipants('voxlive-'+roomId);
 } catch (error) {
   if (isMissingParticipant(error)) return;
   throw error;
 }
 await Promise.all(people.map(person=>syncParticipant(service,roomId,person.identity)));
});
exports.syncMicRequest=onDocumentUpdated({
 ...syncSettings,document:'rooms/{roomId}/micRequests/{uid}'
},async event=>{
 const before=event.data?.before.data(),after=event.data?.after.data();
 if(!after||before?.status===after.status)return;
 await syncParticipant(voiceRoomService(),event.params.roomId,event.params.uid);
});

const {FieldValue} = require('firebase-admin/firestore');
const {createAdminHandler} = require('./admin/handler');
const {serverHealth} = require('./admin/health');
const {mediaMetrics} = require('./admin/operations');
const ADMIN_HEALTH_HOST = defineString('ADMIN_HEALTH_HOST', {default:''});
const ADMIN_HEALTH_TOKEN = defineSecret('ADMIN_HEALTH_TOKEN');
const ADMIN_WEB_API_KEY = defineString('ADMIN_WEB_API_KEY', {default:''});
const ADMIN_WEB_AUTH_DOMAIN = defineString('ADMIN_WEB_AUTH_DOMAIN', {default:''});
// Optional explicit owner account. When unset, access is granted only through
// the existing Firebase owner custom claim or MFA-backed staff configuration.
const VOXLIVE_OWNER_UID = defineString('VOXLIVE_OWNER_UID', {default:''});

exports.admin = onRequest({region:'europe-west1', maxInstances:5,secrets:[ADMIN_HEALTH_TOKEN,API_KEY,API_SECRET]},
  createAdminHandler({
    auth:{
      verifyIdToken:(token,checkRevoked) => getAuth().verifyIdToken(token,checkRevoked),
      getUser:uid => getAuth().getUser(uid)
    },
    db:getFirestore(),
    ownerUid:VOXLIVE_OWNER_UID.value().trim(),
    evict:uid => evictFromRooms(voiceRoomService(),uid),
    mediaMetrics:() => mediaMetrics(voiceRoomService(),getFirestore()),
    listMediaParticipants:async id=>{
      try { return await voiceRoomService().listParticipants('voxlive-'+id); }
      catch(error) { if(isMissingParticipant(error))return []; throw error; }
    },
    removeMediaParticipant:async (id,uid)=>{
      try { await voiceRoomService().removeParticipant('voxlive-'+id,uid); }
      catch(error) { if(isMissingParticipant(error))return false; throw error; }
      return true;
    },
    closeMedia:async id=>{
      try { await voiceRoomService().deleteRoom('voxlive-'+id); }
      catch(error) { if(!isMissingParticipant(error))throw error; }
      return true;
    },
    timestamp:() => FieldValue.serverTimestamp(),
    health:() => configuredMedia()?.mode === 'cloud-build'
      ? {state:'cloud-build',limits:cloudBuild}
      : serverHealth(ADMIN_HEALTH_HOST.value(),ADMIN_HEALTH_TOKEN.value()),
    config:() => ({
      apiKey:ADMIN_WEB_API_KEY.value(),
      authDomain:ADMIN_WEB_AUTH_DOMAIN.value(),
      projectId:FIREBASE_PROJECT_ID
    })
  }));

// Keep opted-in directory entries current without exposing private profile documents.
exports.syncDirectory = onDocumentUpdated({document:'users/{uid}',region:'europe-west1',retry:true},async event=>{
 const db = getFirestore(), entry = db.doc('directory/'+event.params.uid);
 await db.runTransaction(async tx=>{
   const [published,profile] = await tx.getAll(entry,db.doc('users/'+event.params.uid));
   if (!published.exists || !profile.exists) return;
   const {displayName,avatar,country,bio} = profile.data();
   tx.update(entry,{displayName,avatar,country,bio});
 });
});
