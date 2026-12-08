'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {performSeatAction,SeatError}=require('../room-seats');

function fakeFirestore(){
  const rows=new Map();
  rows.set('rooms/ABCDEFGHIJKLMNOPQRST',{status:'open',mediaMode:'voice',capacity:8,createdBy:'owner',access:'public'});
  function ref(path){return {path,collection(n){return {doc(id){return ref(path+'/'+n+'/'+id)}}}};}
  function snapshot(path){const data=rows.get(path);return {exists:!!data,get(name){return data?.[name]}};}
  return {
    rows,doc:ref,
    async runTransaction(fn){
      // A deterministic serialized fake: atomic commit for unit scenarios.
      const writes=[];
      const tx={
        get:async r=>snapshot(r.path),
        getAll:async(...refs)=>refs.map(r=>snapshot(r.path)),
        set:(r,v)=>writes.push(()=>rows.set(r.path,v)),
        update:(r,v)=>writes.push(()=>rows.set(r.path,{...rows.get(r.path),...v})),
        delete:r=>writes.push(()=>rows.delete(r.path))
      };
      const result=await fn(tx);
      writes.forEach(f=>f());
      return result;
    }
  };
}
const roomId='ABCDEFGHIJKLMNOPQRST';
const perform=(db,uid,action,seatNumber,now)=>performSeatAction(db,{roomId,uid,action,seatNumber},now);
test('one seat cannot be held by different users',async()=>{
  const db=fakeFirestore(),now=new Date('2026-12-08T18:00:00Z');
  assert.deepEqual(await perform(db,'guestA','takeSeat',2,now),{seatNumber:2});
  await assert.rejects(perform(db,'guestB','takeSeat',2,now),error=>error instanceof SeatError&&error.status===409);
  assert.equal(db.rows.get('rooms/'+roomId+'/seats/2').uid,'guestA');
});
test('changing seats clears previous ownership and leaving returns to listener',async()=>{
  const db=fakeFirestore();
  await perform(db,'guestA','takeSeat',2);
  await perform(db,'guestA','takeSeat',4);
  assert.equal(db.rows.has('rooms/'+roomId+'/seats/2'),false);
  assert.equal(db.rows.get('rooms/'+roomId+'/seats/4').uid,'guestA');
  assert.deepEqual(await perform(db,'guestA','leaveSeat'),{seatNumber:null});
  assert.equal(db.rows.has('rooms/'+roomId+'/seats/4'),false);
});
test('expired seat can be reclaimed and an old owner cannot delete it',async()=>{
  const db=fakeFirestore(),now=new Date('2026-12-08T18:00:00Z');
  await perform(db,'guestA','takeSeat',2,now);
  const later=new Date(now.getTime()+121000);
  await perform(db,'guestB','takeSeat',2,later);
  await perform(db,'guestA','leaveSeat',undefined,later);
  assert.equal(db.rows.get('rooms/'+roomId+'/seats/2').uid,'guestB');
});
test('invalid seat and missing room are rejected',async()=>{
  const db=fakeFirestore();
  await assert.rejects(perform(db,'guestA','takeSeat',9),{status:400});
  db.rows.delete('rooms/'+roomId);
  await assert.rejects(perform(db,'guestA','takeSeat',1),{status:403});
});
