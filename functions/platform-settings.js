'use strict';

const path='publicSettings/app';
const defaults=Object.freeze({dealerEnabled:false,agencyEnabled:true,maintenance:false,voiceEnabled:true,broadcastEnabled:true,minVersion:0,notice:'',announcement:''});

async function appSettings(db) {
  const snapshot=await db.doc(path).get();
  return {...defaults,...snapshot.data()};
}

module.exports={path,defaults,appSettings};
