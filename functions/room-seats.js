'use strict';

// Server-authoritative seat assignment. Firestore transaction prevents two users
// from owning one numbered seat or a user from taking two seats.
const ROOM_ID=/^[A-Za-z0-9]{20}$/;
const UID=/^[A-Za-z0-9_-]{1,128}$/;
const LEASE_MS=120000;

class SeatError extends Error {
  constructor(status,message){super(message);this.status=status;}
}
function check(ok,message,status=400){if(!ok)throw new SeatError(status,message)}
function validAction(action,slot){
  check(['takeSeat','leaveSeat','renewSeat'].includes(action),'Geçersiz koltuk işlemi.');
  if(action==='takeSeat')check(Number.isInteger(slot)&&slot>=1&&slot<=16,'Geçersiz koltuk numarası.');
}
async function performSeatAction(db,{roomId,uid,action,seatNumber},now=new Date()){
  check(typeof roomId==='string'&&ROOM_ID.test(roomId)&&UID.test(uid),'Geçersiz oda veya kullanıcı.');
  validAction(action,seatNumber);
  const roomRef=db.doc('rooms/'+roomId);
  const seatMemberRef=roomRef.collection('seatMembers').doc(uid);
  const wantedRef=action==='takeSeat'?roomRef.collection('seats').doc(String(seatNumber)):null;
  return db.runTransaction(async tx=>{
    const room=await tx.get(roomRef);
    check(room.exists&&room.get('status')==='open','Oda açık değil.',403);
    check((room.get('mediaMode')||'voice')==='voice','Bu işlem yalnızca ses odaları içindir.',403);
    const capacity=room.get('capacity')||8;
    check(action!=='takeSeat'||seatNumber<=capacity,'Bu odada böyle bir koltuk yok.');
    if(room.get('access')==='locked'&&room.get('createdBy')!==uid){
      const access=await tx.get(roomRef.collection('members').doc(uid));
      check(access.exists,'Bu odaya erişimin yok.',403);
    }
    const member=await tx.get(seatMemberRef);
    const previousNumber=member.get('seatNumber');
    const oldRef=Number.isInteger(previousNumber)?roomRef.collection('seats').doc(String(previousNumber)):null;
    const refSet=[...new Map([oldRef,wantedRef].filter(Boolean).map(ref=>[ref.path,ref])).values()];
    const slotDocs=refSet.length?await tx.getAll(...refSet):[];
    const slots=new Map(slotDocs.map((snapshot,i)=>[refSet[i].path,snapshot]));
    const previous=oldRef?slots.get(oldRef.path):null;
    const stillOwns=previous&&previous.exists&&previous.get('uid')===uid;
    if(action==='leaveSeat'){
      if(stillOwns)tx.delete(oldRef);
      if(member.exists)tx.delete(seatMemberRef);
      return {seatNumber:null};
    }
    if(action==='renewSeat'){
      check(stillOwns,'Koltuk süren doldu. Yeniden koltuk seç.',409);
      const expiresAt=new Date(now.getTime()+LEASE_MS);
      tx.update(oldRef,{expiresAt});
      return {seatNumber:previousNumber};
    }
    const target=slots.get(wantedRef.path);
    const expiresAt=target?.get('expiresAt');
    const expired=expiresAt&&typeof expiresAt.toMillis==='function'
      ? expiresAt.toMillis()<=now.getTime()
      : expiresAt instanceof Date&&expiresAt.getTime()<=now.getTime();
    check(!target?.exists||target.get('uid')===uid||expired,
      'Bu koltuk dolu. Başka bir koltuğa dokun.',409);
    if(stillOwns&&previousNumber!==seatNumber)tx.delete(oldRef);
    const lease={uid,seatNumber,expiresAt:new Date(now.getTime()+LEASE_MS)};
    tx.set(wantedRef,lease);
    tx.set(seatMemberRef,{seatNumber,expiresAt:lease.expiresAt});
    return {seatNumber};
  });
}
module.exports={performSeatAction,SeatError,LEASE_MS};
