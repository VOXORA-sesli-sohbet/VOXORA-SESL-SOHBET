'use strict';
// This module is intentionally independent of Firebase/LiveKit SDKs for unit tests.
const ROOM_ID = /^[A-Za-z0-9]{20}$/;
class VoiceRequestError extends Error {
  constructor(code, status, message) { super(message); this.code=code; this.status=status; }
}
function supportedSignIn(user) {
  return ['google.com','phone'].includes(user?.firebase?.sign_in_provider);
}
function bad(code,status,message) { throw new VoiceRequestError(code,status,message); }
async function issueVoiceAccess(input, adapters) {
  if (!input || !ROOM_ID.test(input.roomId || '')) {
    bad('INVALID_ROOM',400,'Geçersiz oda kimliği.');
  }
  if (typeof input.firebaseToken !== 'string' ||
      input.firebaseToken.length < 100 || input.firebaseToken.length > 8192) {
    bad('UNAUTHORIZED',401,'Google oturumu gerekli.');
  }
  const user = await adapters.verifyFirebaseToken(input.firebaseToken);
  if (!user || typeof user.uid !== 'string' || !user.uid) {
    bad('UNAUTHORIZED',401,'Google hesabı doğrulanamadı.');
  }
  if (!supportedSignIn(user)) {
    bad('UNSUPPORTED_SIGN_IN',403,'Ses odaları için Google veya telefonla giriş gerekli.');
  }
  const document = await adapters.getPublicRoom(input.roomId,user.uid);
  if (!document || document.status !== 'open') {
    bad('ROOM_UNAVAILABLE',404,'Oda bulunamadı veya kapalı.');
  }
  // Missing mode is interpreted as approval-only for older rooms.
  const mediaMode = ['call','broadcast'].includes(document.mediaMode) ? document.mediaMode : 'voice';
  const freeMode=document.micMode==='free' && mediaMode !== 'broadcast';
  const isOwner=document.createdBy===user.uid;
  const approved=freeMode||isOwner?false:
    await adapters.isMicApproved(input.roomId,user.uid);
  const canPublish=freeMode||isOwner||approved;
  const name='voxlive-'+input.roomId;
  const capacity = mediaMode === 'call' ? 2 : [4,8,9,10,12,16,19].includes(document.capacity) ? document.capacity : 10;
  await adapters.ensureVoiceRoom(name,capacity);
  const displayName = String(user.name || 'VOXLIVE Üyesi').trim().slice(0,30) || 'VOXLIVE Üyesi';
  const jwt = await adapters.signParticipant({roomName:name,identity:user.uid,
    displayName, ttlSeconds:300, canPublish, ...(mediaMode === 'voice' ? {} : {mediaMode})});
  if (typeof jwt !== 'string' || !jwt) throw new Error('Token signer returned nothing');
  return {server_url:adapters.serverUrl,participant_token:jwt, ...(mediaMode === 'voice' ? {} : {media_mode:mediaMode})};
}
module.exports={issueVoiceAccess, VoiceRequestError, supportedSignIn};
