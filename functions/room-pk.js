'use strict';

const roomId=/^[A-Za-z0-9]{20}$/;
const challengeDuration=180000;
const roundDuration=300000;

function phase(match,now){
  if(match.status==='declined')return 'declined';
  if(match.status==='pending')return now<match.deadline?'pending':'expired';
  return now<match.deadline?'active':'ended';
}

async function roomPk({db,uid,input,check}){
  check(typeof input.roomId==='string'&&roomId.test(input.roomId),'Oda kimliği geçersiz.');
  const room=db.doc('rooms/'+input.roomId);
  const pointer=db.doc('roomPk/'+room.id);
  const now=Date.now();
  return db.runTransaction(async tx=>{
    const [stage,link]=await tx.getAll(room,pointer);
    check(stage.get('status')==='open'&&stage.get('access')!=='locked'&&stage.get('mediaMode')!=='call',
      'PK açık sesli odalarda ve yayınlarda kullanılabilir.',403);
    const prior=link.exists?await tx.get(db.doc('pkMatches/'+link.get('matchId'))):null;
    const match=prior?.data();
    if(input.action==='pkStatus'){
      if(!match)return {match:null};
      const status=phase(match,now);
      return {match:{id:prior.id,status,from:match.from,to:match.to,deadline:match.deadline,
        fromTitle:match.fromTitle,toTitle:match.toTitle,fromScore:match.fromScore,toScore:match.toScore,
        canDecide:status==='pending'&&room.id===match.to&&stage.get('createdBy')===uid}};
    }
    check(stage.get('createdBy')===uid,'PK kararını oda sahibi verebilir.',403);
    if(input.action==='pkChallenge'){
      check(typeof input.target==='string'&&roomId.test(input.target)&&input.target!==room.id,'Rakip oda kodu geçersiz.');
      check(!match||!['pending','active'].includes(phase(match,now)),'Odanın devam eden bir PK kaydı var.',409);
      const [target,linked]=await tx.getAll(db.doc('rooms/'+input.target),db.doc('roomPk/'+input.target));
      check(target.get('status')==='open'&&target.get('access')!=='locked'&&target.get('mediaMode')!=='call'&&
        target.get('createdBy')!==uid,'Rakip oda PK için uygun değil.',403);
      if(linked.exists){
        const other=await tx.get(db.doc('pkMatches/'+linked.get('matchId')));
        check(!other.exists||!['pending','active'].includes(phase(other.data(),now)),
          'Rakip odanın devam eden bir PK kaydı var.',409);
      }
      const created=db.collection('pkMatches').doc();
      tx.create(created,{status:'pending',from:room.id,to:target.id,fromOwner:uid,toOwner:target.get('createdBy'),
        fromTitle:stage.get('name')||'Birinci oda',toTitle:target.get('name')||'İkinci oda',
        fromScore:0,toScore:0,deadline:now+challengeDuration});
      tx.set(pointer,{matchId:created.id});
      tx.set(linked.ref,{matchId:created.id});
      return {id:created.id};
    }
    check(match&&match.to===room.id&&match.toOwner===uid&&input.id===prior.id&&phase(match,now)==='pending'&&
      typeof input.accept==='boolean','PK daveti beklemede değil.',409);
    if(input.accept){
      const source=await tx.get(db.doc('rooms/'+match.from));
      check(source.get('status')==='open'&&source.get('access')!=='locked'&&
        source.get('createdBy')===match.fromOwner,'Davet gönderen oda artık uygun değil.',409);
    }
    tx.update(prior.ref,input.accept?{status:'active',deadline:now+roundDuration}:{status:'declined'});
    return {id:prior.id};
  });
}

async function pkGiftScore(db,tx,roomId,recipient,points,now){
  const pointer=await tx.get(db.doc('roomPk/'+roomId));
  if(!pointer.exists)return null;
  const record=await tx.get(db.doc('pkMatches/'+pointer.get('matchId')));
  const match=record.data();
  if(!match||phase(match,now)!=='active')return null;
  const field=match.from===roomId&&match.fromOwner===recipient?'fromScore':
    match.to===roomId&&match.toOwner===recipient?'toScore':null;
  if(!field)return null;
  const value=match[field]+points;
  return Number.isSafeInteger(value)?{ref:record.ref,field,value}:null;
}

module.exports={roomPk,pkGiftScore};
