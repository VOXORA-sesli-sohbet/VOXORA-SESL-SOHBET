'use strict';

const express = require('express');
const {getFirestore} = require('firebase-admin/firestore');
const {RoomServiceClient,TrackSource} = require('livekit-server-sdk');
const {mediaProvider} = require('./media-provider');
const {deploymentReadiness} = require('./deployment-readiness');
const {collection:banCollection,banActive} = require('./account-access');
const {findRenderFirebaseCredentials}=require('./render-firebase');
let firebaseSource=process.env.GOOGLE_APPLICATION_CREDENTIALS?'explicit':'default';
if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  const locations=['/etc/secrets'];
  if(process.env.RENDER==='true')locations.push(process.cwd(),__dirname,require('node:path').dirname(__dirname));
  const credentials=findRenderFirebaseCredentials('voxlive-9be45',new Set(locations));
  if (credentials) {
    process.env.GOOGLE_APPLICATION_CREDENTIALS=credentials;
    firebaseSource='file';
    console.info('Firebase credential source: matching Render secret file');
  } else if(process.env.RENDER==='true') {
    console.warn('Firebase credential source: no unique secret file for the configured project');
  }
}
const functions = require('./index');
const provider = mediaProvider(process.env.LIVEKIT_PROVIDER,process.env.LIVEKIT_URL,process.env.LIVEKIT_INTERNAL_URL);

if (!provider || !process.env.LIVEKIT_API_KEY?.trim() || !process.env.LIVEKIT_API_SECRET?.trim())
  throw new Error('Valid LiveKit configuration and credentials required.');

const db = getFirestore();
const media = new RoomServiceClient(provider.serviceUrl,
  process.env.LIVEKIT_API_KEY,process.env.LIVEKIT_API_SECRET);
let firestoreIssue;
const readiness = deploymentReadiness({
  livekit: () => media.listRooms(),
  firestore: async () => {
    firestoreIssue='timeout';
    try {
      await db.collection('rooms').limit(1).select().get();
      firestoreIssue=undefined;
    } catch(error) {
      const code=error?.code;
      firestoreIssue=code===7?'permission-denied':code===5?'database-not-found':
        code===16||code==='app/invalid-credential'?'authentication-failed':'connection-failed';
      throw error;
    }
  }
});

const app = express();
app.disable('x-powered-by');
app.enable('strict routing');
app.use(express.json({limit:'4kb'}));
app.post('/voiceToken',functions.voiceToken);
app.get('/admin',(_, res) => res.redirect(308,'/admin/'));
app.use('/admin',functions.admin);
app.get('/healthz',(_, res) => res.json({ok:true}));
app.get('/readyz',async (_, res) => {
  const result = await readiness();
  res.set('Cache-Control','no-store');
  if (/^[0-9a-f]{40}$/.test(process.env.RENDER_GIT_COMMIT || ''))
    res.set('X-VOXLIVE-Revision',process.env.RENDER_GIT_COMMIT);
  return res.status(result.ready ? 200 : 503).json(result.firestore ? result : {
    ...result,
    firestoreIssue:firebaseSource==='default' && process.env.RENDER==='true'?'credentials-not-selected':firestoreIssue || 'connection-failed'
  });
});
app.use((error, _req, res, _next) => {
  res.status(error.status === 413 ? 413 : 400).json({error:'INVALID_REQUEST'});
});

const active = new Map();
let banned = new Map();
db.collection(banCollection).onSnapshot(snapshot=>{
  banned=new Map(snapshot.docs.map(doc=>[doc.id,doc]));
},error=>console.error('Account restrictions unavailable',error?.code || error?.name));

function watch(ref) {
  const state = {room:null,approved:null,stop:[],failed:false};
  const failure = () => { state.failed = true; };
  state.stop.push(ref.onSnapshot(doc => { state.room = doc.data() || {}; },failure));
  state.stop.push(ref.collection('micRequests').where('status','==','approved').onSnapshot(
    snapshot => { state.approved = new Set(snapshot.docs.map(row => row.id)); },failure));
  return state;
}

async function reconcile() {
  const names = (await media.listRooms()).map(room => room.name)
    .filter(name => /^voxlive-[A-Za-z0-9]{20}$/.test(name));
  const current = new Set(names);
  for (const [name,state] of active) {
    if (current.has(name) && !state.failed) continue;
    state.stop.forEach(unsubscribe => unsubscribe());
    active.delete(name);
  }
  for (const name of names) {
    const people = await media.listParticipants(name);
    if (!people.length) {
      active.get(name)?.stop.forEach(unsubscribe => unsubscribe());
      active.delete(name);
      continue;
    }
    if (!active.has(name)) active.set(name,watch(db.collection('rooms').doc(name.slice(8))));
    const {room,approved} = active.get(name);
    if (!room || !approved) continue;
    if (room.status !== 'open') {
      await media.deleteRoom(name);
      continue;
    }
    const sources = ['call','broadcast'].includes(room.mediaMode)
      ? [TrackSource.MICROPHONE,TrackSource.CAMERA] : [TrackSource.MICROPHONE];
    for (const person of people) {
      if (banActive(banned.get(person.identity))) {
        try { await media.removeParticipant(name,person.identity); }
        catch (error) {
          if (error?.code !== 'not_found' && error?.status !== 404) throw error;
        }
        continue;
      }
      const canPublish = (room.micMode === 'free' && room.mediaMode !== 'broadcast') ||
        person.identity === room.createdBy || approved.has(person.identity);
      if (person.permission?.canPublish === canPublish) continue;
      await media.updateParticipant(name,person.identity,{permission:{
        canPublish,canPublishData:false,canSubscribe:true,canPublishSources:sources
      }});
    }
  }
}

async function monitor() {
  try { await reconcile(); }
  catch (error) { console.error('Room reconciliation failed',error?.code || error?.name); }
  setTimeout(monitor,5000).unref();
}

app.listen(Number(process.env.PORT || 8090),'0.0.0.0',() => { void monitor(); });
