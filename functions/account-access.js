'use strict';

const collection = 'adminAccountBans';

function banActive(record, now=Date.now()) {
  if(!record?.exists)return false;
  const until=record.get('expiresAt');
  return !until || until.toMillis()>now;
}

async function accountBanned(db, uid) {
  return banActive(await db.collection(collection).doc(uid).get());
}

async function evictFromRooms(media, uid) {
  const rooms = (await media.listRooms()).filter(room => /^voxlive-[A-Za-z0-9]{20}$/.test(room.name));
  const removed = await Promise.allSettled(rooms.map(room => media.removeParticipant(room.name, uid)));
  return removed.every(result => result.status === 'fulfilled' ||
    result.reason?.code === 'not_found' || result.reason?.status === 404);
}

module.exports={collection,banActive,accountBanned,evictFromRooms};
