'use strict';

const collection = 'adminAccountBans';

async function accountBanned(db, uid) {
  return (await db.collection(collection).doc(uid).get()).exists;
}

async function evictFromRooms(media, uid) {
  const rooms = (await media.listRooms()).filter(room => /^voxlive-[A-Za-z0-9]{20}$/.test(room.name));
  const removed = await Promise.allSettled(rooms.map(room => media.removeParticipant(room.name, uid)));
  return removed.every(result => result.status === 'fulfilled' ||
    result.reason?.code === 'not_found' || result.reason?.status === 404);
}

module.exports={collection,accountBanned,evictFromRooms};
