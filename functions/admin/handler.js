'use strict';

const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {AdminError, reportReference, decision, digest, roomId} = require('./policy');
const {names, requireStaffAuthentication, requireRecent, staffAccess, staffAction} = require('./staff');
const {accountAction} = require('./accounts');
const {roomAction,ownerOverview} = require('./rooms');
const {coinAction}=require('./coins');
const {dealerCoins}=require('../dealer-coins');
const {catalogAction}=require('./catalog');
const {operatingMetrics} = require('./operations');
const {accountBanned} = require('../account-access');
const {catalog,featureGroups} = require('./features');

const assets = new Map([
  ['', ['index.html','text/html']],
  ['app.js',['app.js','text/javascript']],
  ['workspace.js',['workspace.js','text/javascript']],
  ['style.css',['style.css','text/css']]
]);

function createAdminHandler({auth, db, timestamp, config, ownerUid, evict = async () => false, closeMedia = async () => false, listMediaParticipants, removeMediaParticipant, mediaMetrics = async () => null, health = async () => ({state:'unconfigured'})}) {
  return async (req, res) => {
    res.set('Cache-Control','no-store');
    res.set('X-Content-Type-Options','nosniff');
    res.set('Referrer-Policy','no-referrer');
    res.set('Content-Security-Policy', "default-src 'none'; script-src 'self' https://www.gstatic.com https://www.google.com https://www.recaptcha.net; style-src 'self'; img-src 'self' data: https:; frame-src https://*.firebaseapp.com https://www.google.com https://www.recaptcha.net; connect-src 'self' https://*.googleapis.com https://*.firebaseapp.com; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    const route = req.path.replace(/^\/+|\/+$/g,'');
    if (req.method === 'GET' && assets.has(route)) {
      const [file,type] = assets.get(route);
      return res.type(type).send(readFileSync(join(__dirname,file),'utf8'));
    }
    if (req.method === 'GET' && route === 'config') {
      return res.json(config());
    }
    if (req.method !== 'POST' || route !== 'api')
      return res.status(404).json({error:'Sayfa bulunamadı.'});
    try {
      if (!req.is('application/json') || !req.body || JSON.stringify(req.body).length > 2500)
        throw new AdminError(400,'Geçersiz istek.');
      const bearer = req.get('Authorization') || '';
      if (!/^Bearer [\w.-]{20,8192}$/.test(bearer))
        throw new AdminError(401,'Oturum aç.');
      let user;
      try {
        user = await auth.verifyIdToken(bearer.slice(7),true);
      } catch {
        throw new AdminError(401,'Oturum geçersiz. Yeniden giriş yap.');
      }
      requireStaffAuthentication(user,ownerUid);
      if(await accountBanned(db,user.uid))throw new AdminError(403,'Hesap erişimi kısıtlandı.');
      const staffRecord = (await db.collection('adminStaff').doc(user.uid).get()).data();
      const access = staffAccess(user,staffRecord,ownerUid);
      if (!access.permissions.length) throw new AdminError(403,'Bu hesap için yönetim yetkisi yok.');
      const action=req.body.action;
      if (action==='session') return res.json({...access,roleName:names[access.role],...(access.role==='dealer'?{dealerId:staffRecord?.dealerId||''}:{})});
      const required = {
        dashboard:['viewDashboard'],health:['viewDashboard'],list:['reviewReports'],detail:['reviewReports'],
        resolve:['reviewReports','resolveReports'],staffList:['manageStaff'],staffSet:['manageStaff'],
        accountSearch:['moderateAccounts'],accountDetail:['moderateAccounts'],accountBan:['moderateAccounts'],accountUnban:['moderateAccounts'],
        roomsList:['moderateRooms'],roomDetail:['moderateRooms'],roomParticipants:['moderateRooms'],roomRemoveParticipant:['manageStaff'],roomClose:['moderateRooms'],
        featureList:['manageStaff'],dealerStock:['manageStaff','dealerService'],dealerAdjust:['manageStaff'],dealerHistory:['manageStaff','dealerService'],dealerSale:['dealerService'],
        coinWallet:['manageStaff'],coinGrant:['manageStaff'],coinPending:['manageStaff','moderateAccounts'],coinApprove:['moderateAccounts'],settingsGet:['manageStaff'],settingsSave:['manageStaff'],announcementSave:['manageStaff'],catalogList:['manageStaff'],catalogSave:['manageStaff'],ownerOverview:['manageStaff'],operatingMetrics:['manageStaff'],auditList:['reviewAudit'],partnersList:['managePartners','assignedPartners','recruitPartners'],
        partnerCreate:['managePartners','recruitPartners'],
        partnerUpdate:['managePartners','assignedPartners','recruitPartners']
      };
      if (!Object.hasOwn(required,action)) throw new AdminError(404,'İşlem bulunamadı.');
      const granted=action==='resolve'
        ? required[action].every(permission=>access.permissions.includes(permission))
        : required[action].some(permission=>access.permissions.includes(permission));
      if (!granted) throw new AdminError(403,'Bu işlem için yetkin yok.');
      if (action==='resolve') requireRecent(user);
      await rateLimit(db,user.uid);
      if (['accountSearch','accountDetail','accountBan','accountUnban'].includes(action))
        return res.json(await accountAction({action,input:req.body,user,db,auth,at:timestamp(),ownerUid,evict}));
      if(['dealerStock','dealerAdjust','dealerHistory','dealerSale'].includes(action)){
        const selfService=access.role==='dealer';
        if(selfService&&!staffRecord?.dealerId)throw new AdminError(403,'Onaylı bayi hesabı bu kullanıcıya bağlanmamış.');
        if(action==='dealerAdjust'||action==='dealerSale')requireRecent(user);
        if(!selfService&&!['dealerStock','dealerAdjust','dealerHistory'].includes(action))throw new AdminError(403,'Bu bayi işlemi için yetkin yok.');
        const check=(ok,message,status=400)=>{if(!ok)throw new AdminError(status,message);};
        const input=selfService?{...req.body,dealerId:staffRecord.dealerId}:req.body;
        return res.json(await dealerCoins({db,uid:user.uid,input,check,at:timestamp(),management:!selfService}));
      }
      if(['coinPending','coinApprove'].includes(action) && !['owner','superAdmin'].includes(access.role))
        throw new AdminError(403,'Bu finans işlemi için yetkin yok.');
      if(['coinWallet','coinGrant','coinPending','coinApprove'].includes(action))
        return res.json(await coinAction({action,input:req.body,user,db,at:timestamp()}));
      if (['staffList','staffSet','auditList','partnersList','partnerCreate','partnerUpdate'].includes(action))
        return res.json(await staffAction({action,input:req.body,user,access,db,auth,at:timestamp(),ownerUid}));
      if(['settingsGet','settingsSave','announcementSave','catalogList','catalogSave'].includes(action))
        return res.json(await catalogAction({action,input:req.body,user,db,at:timestamp()}));
      if(action==='operatingMetrics')return res.json(await operatingMetrics(db,mediaMetrics));
      if(action==='ownerOverview')return res.json(await ownerOverview(db));
      if(action==='featureList')return res.json({count:catalog.length,groups:featureGroups});
      if(['roomsList','roomDetail','roomParticipants','roomRemoveParticipant','roomClose'].includes(action))
        return res.json(await roomAction({action,input:req.body,user,db,at:timestamp(),closeMedia,listMediaParticipants,removeMediaParticipant,canRemove:access.role==='owner'}));
      if (action === 'health') return res.json(await health());
      const now = timestamp();

      if (action === 'dashboard') {
        const queries = [
          db.collection('users'), db.collection('rooms').where('status','==','open'),
          db.collection('reports'), db.collectionGroup('targets')
        ];
        const [profiles, openRooms, messages, members] = await Promise.all(
          queries.map(query => query.count().get().then(result => result.data().count)));
        return res.json({profiles, openRooms, reports:messages + members});
      }

      if (action === 'list') {
        // Both streams are bounded independently. Existing reports need no backfill.
        const query = req.body.kind === 'member' ? db.collectionGroup('targets') : db.collection('reports');
        const ordered = query.orderBy('createdAt','desc').orderBy('__name__','desc').limit(21);
        let page = ordered;
        if (req.body.after !== undefined && req.body.after !== '') {
          const cursor = reportReference(req.body.after);
          if (cursor.kind !== (req.body.kind === 'member' ? 'member' : 'message'))
            throw new AdminError(400,'Geçersiz sayfa.');
          const snapshot = await db.doc(cursor.path).get();
          if (!snapshot.exists) throw new AdminError(404,'Sayfa kaydı bulunamadı.');
          page = ordered.startAfter(snapshot);
        }
        const source = await page.get();
        const docs = source.docs.slice(0,20);
        const reviews = docs.length ? await db.getAll(...docs.map(doc =>
          db.collection('adminReportReviews').doc(reportReference(doc.ref.path).key))) : [];
        return res.json({
          reports:docs.map((doc,i) => reportSummary(doc,reviews[i])),
          after:source.size > 20 ? docs.at(-1).ref.path : null
        });
      }

      const target = reportReference(req.body.report);
      const source = db.doc(target.path);
      const review = db.collection('adminReportReviews').doc(target.key);
      const audit = db.collection('adminAudit').doc();
      if (action === 'resolve') {
        const result = decision(req.body);
        await db.runTransaction(async tx => {
          const [report, existing] = await tx.getAll(source,review);
          if (!report.exists) throw new AdminError(404,'Şikâyet bulunamadı.');
          if (existing.exists) throw new AdminError(409,'Bu şikâyet zaten sonuçlandırılmış.');
          tx.create(review,{...result, actorUid:user.uid, report:target.path, at:now});
          tx.create(audit,{actorUid:user.uid, action:'report.resolve', report:target.path, at:now, status:result.status});
        });
        return res.json({status:result.status});
      }

      const [report, reviewed] = await db.getAll(source,review);
      if (!report.exists) throw new AdminError(404,'Şikâyet bulunamadı.');
      let text = null;
      if (target.kind === 'message') {
        const data = report.data();
        if (roomId.test(data.roomId) && roomId.test(data.messageId)) {
          const message = await db.doc(`rooms/${data.roomId}/messages/${data.messageId}`).get();
          const value = message.get('text');
          text = typeof value === 'string' ? value.slice(0,240) : null;
        }
      }
      await audit.create({actorUid:user.uid, action:'report.read', report:target.path, at:now});
      return res.json({...reportSummary(report,reviewed), text, note:reviewed.get('note') || null});
    } catch (error) {
      if (!(error instanceof AdminError)) console.error('Admin operation failed',error?.code || error?.name);
      return res.status(error instanceof AdminError ? error.status : 503)
        .json({error:error instanceof AdminError ? error.message : 'Yönetim servisine ulaşılamadı.'});
    }
  };
}

async function rateLimit(db,uid) {
  const now = Date.now();
  const minute = Math.floor(now / 60000);
  const ref = db.collection('adminRateLimits').doc(digest(uid));
  await db.runTransaction(async tx => {
    const snapshot = await tx.get(ref);
    const count = snapshot.get('minute') === minute ? snapshot.get('count') : 0;
    if (count >= 60) throw new AdminError(429,'Çok fazla istek. Bir dakika sonra tekrar dene.');
    tx.set(ref,{minute,count:count+1});
  });
}

function reportSummary(doc,review) {
  const reference = reportReference(doc.ref.path);
  const data = doc.data();
  const ids = reference.path.split('/');
  return {
    report:reference.path, kind:reference.kind,
    room:reference.kind === 'member' ? ids[1] : data.roomId,
    target:reference.kind === 'member' ? ids[5] : data.messageId,
    createdAt:data.createdAt?.toMillis?.() ?? null,
    status:review?.get('status') || 'pending'
  };
}

module.exports = {createAdminHandler};
