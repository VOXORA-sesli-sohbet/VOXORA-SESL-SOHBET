'use strict';

const {publicEvents}=require('./gift-events');

const {randomBytes,scrypt:derive,timingSafeEqual,createHash} = require('node:crypto');
const {promisify} = require('node:util');
const {supportedSignIn} = require('./voice-logic');
const {sendRoomGift,walletEntries} = require('./room-gifts');
const {submitPartnerApplication,ownPartnerApplications,publicDealers} = require('./partner-applications');
const {dealerCoins} = require('./dealer-coins');
const {roomPk} = require('./room-pk');
const {qualifiedTier}=require('./vip-tier');
const scrypt = promisify(derive);
const uidPattern = /^[A-Za-z0-9_-]{1,128}$/;
const roomPattern = /^[A-Za-z0-9]{20}$/;
const countries = ['global','tr','az','kz','kg','uz','tm','cy'];

class CommunityError extends Error {
  constructor(status,message) { super(message); this.status=status; }
}

function requireValue(ok,message,status=400) {
  if (!ok) throw new CommunityError(status,message);
}

function adultDate(date, now = new Date()) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const birth = new Date(date+'T00:00:00Z');
  if (!Number.isFinite(+birth) || birth.toISOString().slice(0,10) !== date) return false;
  const age = now.getUTCFullYear() - birth.getUTCFullYear();
  const birthdayReached = now.toISOString().slice(5,10) >= date.slice(5);
  return age <= 120 && age - Number(!birthdayReached) >= 18;
}

function passwordValid(value) {
  return typeof value === 'string' && value.length >= 8 && Buffer.byteLength(value) <= 128;
}
function digest(value) { return createHash('sha256').update(value).digest('hex'); }
function directThreadId(a,b) { return digest(JSON.stringify([a,b].sort())); }

async function requireAdult(db, uid) {
  const account = await db.doc('adultAccounts/'+uid).get();
  requireValue(account.get('eligible') === true,'Önce hesap kaydını tamamla.',403);
}

// User-facing VOXLIVE IDs are 8-digit decimal numbers. Firebase UIDs remain
// internal identity keys, preserving login, room access, voice, and DMs.
// Firestore transaction + counter guarantees stable IDs under concurrency.
async function ensurePublicId(db, uid) {
  const accountRef = db.doc('adultAccounts/'+uid);
  const counterRef = db.doc('publicCounters/userIds');
  return db.runTransaction(async tx => {
    const account = await tx.get(accountRef);
    requireValue(account.get('eligible') === true,'Önce hesap kaydını tamamla.',403);
    const existing = account.get('publicId');
    if (typeof existing === 'string' && /^[1-9][0-9]{7}$/.test(existing)) return existing;
    const counter = await tx.get(counterRef);
    const last = Number(counter.get('last') ?? 9999999);
    requireValue(Number.isSafeInteger(last) && last >= 9999999 && last < 99999999,
      'Yeni kullanıcı ID numarası verilemiyor.',503);
    const next = last + 1;
    const publicId = String(next);
    tx.set(counterRef,{last:next},{merge:true});
    tx.update(accountRef,{publicId});
    tx.create(db.doc('publicUserIds/'+publicId),{uid});
    return publicId;
  });
}

async function roomAccess(db, room, uid) {
  if (!room.exists || room.get('status') !== 'open') return false;
  return room.get('access') !== 'locked' || room.get('createdBy') === uid ||
    (await room.ref.collection('members').doc(uid).get()).exists;
}

function directoryProfile(doc) {
  const {displayName,avatar,country,bio} = doc.data();
  return {uid:doc.id,displayName,avatar,country,bio};
}

async function rateLimit(db, key, max, interval) {
  const period = Math.floor(Date.now()/interval);
  const ref = db.doc('communityLimits/'+digest(key));
  await db.runTransaction(async tx => {
    const doc = await tx.get(ref);
    const count = doc.get('period') === period ? doc.get('count') : 0;
    requireValue(count < max,'Çok fazla deneme yapıldı. Biraz bekle.',429);
    tx.set(ref,{period,count:count+1});
  });
}

async function voiceSeatAction({db,uid,input,action,at}) {
  const id=input.roomId;
  requireValue(typeof id==='string'&&roomPattern.test(id),'Oda kimliği geçersiz.');
  const room=db.doc('rooms/'+id), map=room.collection('voiceSeatUsers').doc(uid);
  if(action==='releaseVoiceSeat'){
    return db.runTransaction(async tx=>{
      const saved=await tx.get(map);
      if(!saved.exists)return {released:false};
      const slot=room.collection('voiceSeats').doc(String(saved.get('seatNo')));
      const occupied=await tx.get(slot);
      if(occupied.exists&&occupied.get('uid')===uid)tx.delete(slot);
      tx.delete(map);
      return {released:true};
    });
  }
  if(action==='heartbeatVoiceSeat'){
    return db.runTransaction(async tx=>{
      const [saved,roomDoc]=await tx.getAll(map,room);
      if(!saved.exists||!roomDoc.exists||roomDoc.get('status')!=='open')return {claimed:false};
      const slot=room.collection('voiceSeats').doc(String(saved.get('seatNo')));
      const occupied=await tx.get(slot);
      if(!occupied.exists||occupied.get('uid')!==uid)return {claimed:false};
      const expiresAt=new Date(Date.now()+150000);
      tx.update(map,{expiresAt,updatedAt:at});tx.update(slot,{expiresAt,updatedAt:at});
      return {claimed:true,seatNo:saved.get('seatNo')};
    });
  }
  const seatNo=input.seatNo;
  requireValue(Number.isInteger(seatNo)&&seatNo>=1&&seatNo<=16,'Mikrofon koltuğu geçersiz.');
  const slot=room.collection('voiceSeats').doc(String(seatNo));
  const membership=room.collection('members').doc(uid);
  return db.runTransaction(async tx=>{
    const [roomDoc,target,current,member]=await tx.getAll(room,slot,map,membership);
    requireValue(roomDoc.exists&&roomDoc.get('status')==='open'&&roomDoc.get('mediaMode')!=='call',
      'Oda artık açık değil.');
    const capacity=roomDoc.get('capacity')||8;
    requireValue(seatNo<=capacity,'Bu oda koltuk sayısını desteklemiyor.');
    requireValue(roomDoc.get('access')!=='locked'||roomDoc.get('createdBy')===uid||member.exists,
      'Bu kilitli odaya katılma yetkin yok.',403);
    if(target.exists&&target.get('uid')!==uid){
      const expiry=target.get('expiresAt')?.toMillis?.()||0;
      requireValue(expiry<=Date.now(),'Bu mikrofon koltuğu dolu.',409);
    }
    let oldSlot=null,oldSlotDoc=null,staleMap=null;
    if(current.exists&&current.get('seatNo')!==seatNo){
      oldSlot=room.collection('voiceSeats').doc(String(current.get('seatNo')));
      oldSlotDoc=await tx.get(oldSlot);
    }
    if(target.exists&&target.get('uid')!==uid){
      staleMap=room.collection('voiceSeatUsers').doc(target.get('uid'));
      const stale=await tx.get(staleMap);
      if(stale.exists&&stale.get('seatNo')===seatNo)tx.delete(staleMap);
    }
    if(oldSlotDoc?.exists&&oldSlotDoc.get('uid')===uid)tx.delete(oldSlot);
    const expiresAt=new Date(Date.now()+150000);
    tx.set(slot,{uid,seatNo,expiresAt,updatedAt:at});
    tx.set(map,{seatNo,expiresAt,updatedAt:at});
    return {claimed:true,seatNo};
  });
}

async function runCommunity(db, user, input, time, services={}) {
  requireValue(supportedSignIn(user) && uidPattern.test(user.uid),'Geçerli oturum gerekli.',403);
  const uid = user.uid;
  const action = input.action;
  if (action === 'register') {
    await rateLimit(db,'register:'+uid,5,60000);
    const displayName = typeof input.name === 'string' ? input.name.trim() : '';
    requireValue(adultDate(input.birth),'VOXLİVE için geçerli bir doğum tarihi ve 18 yaş şartı gerekiyor.');
    requireValue(displayName.length >= 2 && displayName.length <= 30 &&
      !/[\u0000-\u001f\u007f]/.test(displayName),'Görünen ad 2–30 karakter olmalı.');
    requireValue(countries.includes(input.country),'Bölge seç.');
    requireValue(typeof input.discoverable === 'boolean','Keşfet tercihini seç.');
    await db.runTransaction(async tx => {
      const account = db.doc('adultAccounts/'+uid);
      const profile = db.doc('users/'+uid);
      const [existing,saved] = await tx.getAll(account,profile);
      if (existing.get('eligible') === true) return;
      requireValue(!existing.exists,'Hesap kaydı destek gerektiriyor.',409);
      const data = {displayName,avatar:saved.get('avatar') || '👤',
        bio:saved.get('bio') || '',country:input.country};
      tx.set(profile,{...data,updatedAt:time()},{merge:true});
      tx.create(account,{eligible:true,method:'self_declared',registeredAt:time()});
      if (input.discoverable) tx.set(db.doc('directory/'+uid),{...data,publishedAt:time()});
    });
    return {registered:true};
  }
  await requireAdult(db,uid);
  await rateLimit(db,'account:'+uid,90,60000);
  if(action==='partnerApply'){
    await rateLimit(db,'partner-apply:'+uid,10,3600000);
    return submitPartnerApplication({db,uid,input,check:requireValue,at:time()});
  }
  if(['claimVoiceSeat','releaseVoiceSeat','heartbeatVoiceSeat'].includes(action))
    return voiceSeatAction({db,uid,input,action,at:time()});
  if(action==='partnerApplications')return {items:await ownPartnerApplications(db,uid)};
  if(action==='publicDealers')return publicDealers(db);
  if(['pkStatus','pkChallenge','pkDecision'].includes(action))return roomPk({db,uid,input,check:requireValue});
  if(action==='dealerStock'||action==='dealerTransfer')return dealerCoins({db,uid,input,check:requireValue,at:time()});
  if (action === 'publicId') return {publicId:await ensurePublicId(db,uid)};
  if(action==='giftEvents')return publicEvents(db,input,requireValue);
  if (action === 'wallet') {
    const coinRef=db.doc('coinWallets/'+uid),diamondRef=db.doc('diamondWallets/'+uid);
    const [wallet,account,diamond]=await db.getAll(coinRef,db.doc('adultAccounts/'+uid),diamondRef);
    const since=account.get('registeredAt')?.toMillis?.();
    const days=Number.isFinite(since)?Math.max(0,Math.floor((Date.now()-since)/86400000)):null;
    const charisma=diamond.get('charisma')??0;
    const badges=await db.collection('publishedBadges').where('amount','<=',charisma).orderBy('amount','desc').limit(10).get();
    return {balance:wallet.get('balance')??0,diamonds:diamond.get('balance')??0,charisma,
      badges:badges.docs.map(doc=>({name:doc.get('name'),imageUrl:doc.get('imageUrl')})),
      dealerRechargeTotal:wallet.get('dealerRechargeTotal')??0,level:days===null?null:Math.floor(days/30)+1};
  }
  if(action==='walletHistory'){
    const [coins,diamonds]=await Promise.all([
      walletEntries(db.doc('coinWallets/'+uid)),walletEntries(db.doc('diamondWallets/'+uid))
    ]);
    return {coins,diamonds};
  }
  if(action==='sendGift'){
    return sendRoomGift({db,uid,input,at:time(),check:requireValue,peopleInRoom:services.peopleInRoom});
  }
  if (action === 'membershipCatalog') {
    requireValue(['vip','svip','nobility'].includes(input.kind),'Geçersiz üyelik türü.');
    const [rows,wallet]=await Promise.all([
      db.collection('publishedMembershipCatalog').where('kind','==',input.kind).limit(50).get(),
      db.doc('coinWallets/'+uid).get()
    ]);
    const recharge=wallet.get('dealerRechargeTotal')??0;
    const items=rows.docs.map(doc=>{
      const {name,description,amount,durationDays,tier}=doc.data();
      return {name,description,amount,durationDays,tier:tier??0};
    });
    return {items,activeTier:qualifiedTier(items,recharge),recharge};
  }
  if (action === 'giftCatalog') {
    const rows=await db.collection('publishedGiftCatalog').limit(50).get();
    return {items:rows.docs.map(doc=>{
      const {name,description,imageUrl,amount,category,diamondReward,eventPoints,animationUrl}=doc.data();
      return {id:doc.id,name,description,imageUrl,amount,diamondReward:diamondReward??0,eventPoints:eventPoints??0,animationUrl:animationUrl||'',category:category||'custom'};
    })};
  }
  if (action === 'discover') {
    const search = typeof input.uid === 'string' ? input.uid.trim() : '';
    requireValue(!search || uidPattern.test(search),'Geçersiz kullanıcı ID.');
    const numeric = /^[1-9][0-9]{7}$/.test(search);
    const mapping = numeric ? await db.doc('publicUserIds/'+search).get() : null;
    const targetUid = numeric ? mapping?.get('uid') : search;
    const docs = search
      ? targetUid && uidPattern.test(targetUid)
        ? [await db.doc('directory/'+targetUid).get()] : []
      : (await db.collection('directory').orderBy('publishedAt','desc').limit(25).get()).docs;
    const visible = docs.filter(doc => doc.exists && doc.id !== uid);
    if (!visible.length) return {profiles:[]};
    const records = await db.getAll(...visible.flatMap(doc => [
      db.doc('users/'+doc.id),db.doc('adultAccounts/'+doc.id)]));
    const profiles = [];
    for (let i=0;i<visible.length;i++) {
      const profile = records[2*i],account = records[2*i+1];
      if (profile.exists) profiles.push({
        ...directoryProfile(profile),
        publicId:typeof account.get('publicId') === 'string' ? account.get('publicId') : null
      });
    }
    return {profiles};
  }
  if (action === 'visibility') {
    await ensurePublicId(db,uid);
    requireValue(typeof input.visible === 'boolean','Geçersiz görünürlük.');
    const entry = db.doc('directory/'+uid);
    if (!input.visible) await entry.delete();
    else {
      await db.runTransaction(async tx => {
        const saved = await tx.get(db.doc('users/'+uid));
        requireValue(saved.exists,'Önce profilini oluştur.');
        const {displayName,avatar,country,bio} = saved.data();
        tx.set(entry,{displayName,avatar,country,bio,publishedAt:time()});
      });
    }
    return {visible:input.visible};
  }
  if (action === 'moments') {
    const snapshot = await db.collection('moments').orderBy('createdAt','desc').limit(15).get();
    return {moments:snapshot.docs.map(doc => {
      const {author,displayName,text} = doc.data();
      return {id:doc.id,displayName,text,mine:author === uid};
    })};
  }
  if (action === 'postMoment') {
    const text = typeof input.text === 'string' ? input.text.trim() : '';
    requireValue(text.length >= 1 && text.length <= 280,'Gönderi 1–280 karakter olmalı.');
    await rateLimit(db,'moments:'+uid,5,60000);
    const profile = await db.doc('users/'+uid).get();
    requireValue(profile.exists,'Önce profilini oluştur.');
    const moment = await db.collection('moments').add({author:uid,displayName:profile.get('displayName'),text,createdAt:time()});
    return {momentId:moment.id};
  }
  if (action === 'deleteMoment') {
    requireValue(typeof input.id === 'string' && roomPattern.test(input.id),'Geçersiz gönderi.');
    const ref = db.doc('moments/'+input.id);
    await db.runTransaction(async tx => {
      const moment = await tx.get(ref);
      requireValue(moment.get('author') === uid,'Bu gönderiyi yalnızca yazarı silebilir.',403);
      tx.delete(ref);
    });
    return {deleted:true};
  }
  if (action === 'createRoom' || action === 'createLockedRoom' || action === 'createMediaRoom') {
    const mediaMode = ['createRoom','createLockedRoom'].includes(action) ? 'voice' : input.mediaMode;
    requireValue(['voice','call','broadcast'].includes(mediaMode) &&
      (action !== 'createMediaRoom' || mediaMode !== 'voice') &&
      (action !== 'createRoom' || mediaMode === 'voice'),'Geçersiz medya türü.');
    const locked = action === 'createLockedRoom' || mediaMode === 'call' || Boolean(input.password);
    const capacity = mediaMode === 'call' ? 2 : input.capacity;
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    requireValue(name.length >= 2 && name.length <= 35 && countries.includes(input.region) &&
      ['chat','music','game'].includes(input.category) && (mediaMode === 'call' || [4,8,10,12,16].includes(capacity)),
    'Oda bilgilerini kontrol et.');
    requireValue(!locked || passwordValid(input.password),'Oda şifresi en az 8 karakter olmalı ve 128 baytı aşmamalı.');
    await rateLimit(db,'createRoom:'+uid,5,60000);
    const ref = db.collection('rooms').doc();
    const batch = db.batch();
    batch.create(ref,{name,region:input.region,category:input.category,capacity,
      access:locked?'locked':'public',mediaMode,createdBy:uid,status:'open',
      micMode:mediaMode==='call'?'free':'approval',createdAt:time()});
    if (locked) {
      const salt = randomBytes(16);
      const hash = await scrypt(input.password,salt,64);
      batch.create(db.doc('roomSecrets/'+ref.id),{salt:salt.toString('hex'),hash:hash.toString('hex')});
    }
    await batch.commit();
    return {roomId:ref.id};
  }
  if (action === 'unlockRoom') {
    requireValue(typeof input.roomId === 'string' && roomPattern.test(input.roomId) &&
      passwordValid(input.password),'Oda kodunu ve şifreyi kontrol et.');
    await rateLimit(db,'unlock:'+uid+':'+input.roomId,5,300000);
    await rateLimit(db,'roomUnlock:'+input.roomId,60,60000);
    const ref = db.doc('rooms/'+input.roomId);
    const secret = db.doc('roomSecrets/'+input.roomId);
    const saved = await secret.get();
    requireValue(saved.exists,'Oda bulunamadı veya şifre yanlış.',403);
    const hash = await scrypt(input.password,Buffer.from(saved.get('salt'),'hex'),64);
    requireValue(timingSafeEqual(hash,Buffer.from(saved.get('hash'),'hex')),'Oda bulunamadı veya şifre yanlış.',403);
    await db.runTransaction(async tx => {
      const [room,current] = await tx.getAll(ref,secret);
      requireValue(room.get('status') === 'open' && room.get('access') === 'locked' &&
        current.get('hash') === saved.get('hash'),'Oda artık açık değil.',403);
      tx.set(ref.collection('members').doc(uid),{joinedAt:time()});
    });
    return {roomId:ref.id};
  }
  if (action === 'roomSettings') {
    requireValue(typeof input.roomId==='string' && roomPattern.test(input.roomId),'Geçersiz oda kodu.');
    const name=typeof input.name==='string'?input.name.trim():'';
    const announcement=typeof input.announcement==='string'?input.announcement.trim():'';
    requireValue(name.length>=2 && name.length<=35 && !/[\u0000-\u001f\u007f]/.test(name),'Oda adı 2–35 karakter olmalı.');
    requireValue(announcement.length<=200,'Duyuru 200 karakteri geçemez.');
    const ref=db.doc('rooms/'+input.roomId);
    const secretRef=db.doc('roomSecrets/'+input.roomId);
    await db.runTransaction(async tx=>{
      const room=await tx.get(ref);
      requireValue(room.exists && room.get('status')==='open' && room.get('createdBy')===uid,'Bu ayarları oda sahibi değiştirebilir.',403);
      const changes={name,announcement};
      if(input.capacity!==undefined){
        requireValue(room.get('mediaMode')!=='call'&&[4,8,10,12,16].includes(input.capacity),'Mikrofon sayısı geçersiz.');
        changes.capacity=input.capacity;
      }
      if(input.cover!==undefined){
        requireValue(['default','night','chat','music','game'].includes(input.cover),'Oda kapak seçimi geçersiz.');
        changes.cover=input.cover;
      }
      if(input.access!==undefined){
        requireValue(['public','locked'].includes(input.access) && room.get('mediaMode')!=='call','Oda erişim seçimi geçersiz.');
        changes.access=input.access;
        if(input.access==='locked'){
          if(input.password){
            requireValue(passwordValid(input.password),'Kilit için en az 8 karakterlik yeni oda şifresi gir.');
            const salt=randomBytes(16);
            const hash=await scrypt(input.password,salt,64);
            tx.set(secretRef,{salt:salt.toString('hex'),hash:hash.toString('hex')});
          }else requireValue(room.get('access')==='locked','Kilit için en az 8 karakterlik oda şifresi gir.');
        }else tx.delete(secretRef);
      }
      tx.update(ref,changes);
    });
    return {saved:true};
  }
  if (action === 'moderator') {
    requireValue(typeof input.roomId === 'string' && roomPattern.test(input.roomId) &&
      typeof input.enabled === 'boolean','Geçersiz oda ayarı.');
    const target = checkedUid(input.uid);
    requireValue(target !== uid,'Oda sahibi zaten yetkilidir.');
    const ref = db.doc('rooms/'+input.roomId);
    await db.runTransaction(async tx => {
      const room = await tx.get(ref);
      requireValue(room.get('createdBy') === uid && room.get('status') === 'open',
        'Bu ayarı yalnızca oda sahibi değiştirebilir.',403);
      if (input.enabled) {
        const [account,member] = await tx.getAll(db.doc('adultAccounts/'+target),ref.collection('members').doc(target));
        requireValue(account.get('eligible') === true &&
          (room.get('access') !== 'locked' || member.exists),'Üye önce odaya katılmalı.',403);
        tx.set(ref.collection('moderators').doc(target),{assignedAt:time()});
      } else tx.delete(ref.collection('moderators').doc(target));
    });
    return {moderator:input.enabled};
  }
  if (action === 'blockDirect') {
    const peer = checkedUid(input.uid);
    requireValue(peer !== uid && typeof input.blocked === 'boolean','Geçersiz üye.');
    const ref = db.doc('directBlocks/'+directThreadId(uid,peer)+'/by/'+uid);
    if (input.blocked) await ref.set({at:time()});
    else await ref.delete();
    return {blocked:input.blocked};
  }
  if (action === 'directThread') {
    const peer = checkedUid(input.uid);
    requireValue(peer !== uid,'Kendine özel mesaj gönderemezsin.');
    const id = directThreadId(uid,peer);
    const thread = db.doc('directThreads/'+id);
    await db.runTransaction(async tx => {
      const [existing,profile,blockA,blockB] = await tx.getAll(thread,db.doc('directory/'+peer),
        db.doc('directBlocks/'+id+'/by/'+uid),db.doc('directBlocks/'+id+'/by/'+peer));
      requireValue(!blockA.exists && !blockB.exists && (existing.exists || profile.exists),
        'Bu kullanıcıyla yeni sohbet açılamıyor.',403);
      if (!existing.exists) {
        const own = await tx.get(db.doc('users/'+uid));
        tx.create(thread,{members:[uid,peer],names:{[uid]:own.get('displayName'),[peer]:profile.get('displayName')},createdAt:time()});
        tx.set(db.doc('directEntries/'+uid+'/threads/'+id),{peer,name:profile.get('displayName'),createdAt:time()});
        tx.set(db.doc('directEntries/'+peer+'/threads/'+id),{peer:uid,name:own.get('displayName'),createdAt:time()});
      }
    });
    return {threadId:id};
  }
  throw new CommunityError(404,'İşlem bulunamadı.');
}

function checkedUid(value) {
  requireValue(typeof value === 'string' && uidPattern.test(value),'Geçersiz kullanıcı ID.');
  return value;
}

module.exports = {CommunityError,runCommunity,adultDate,requireAdult,roomAccess,directThreadId};
