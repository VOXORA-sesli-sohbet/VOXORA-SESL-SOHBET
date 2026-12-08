'use strict';
const fs = require('node:fs');
const {AccessToken,TrackSource} = require('livekit-server-sdk');

async function main() {
  const [, , path, room, participant] = process.argv;
  if (!path || !/^test-[A-Za-z0-9_-]{1,45}$/.test(room || '') ||
      !/^[A-Za-z0-9_-]{1,40}$/.test(participant || '')) {
    throw new Error('Usage: node mint-media-test-token.js /private/signing-keys.json test-room participant-id');
  }
  const {apiKey,secret} = JSON.parse(fs.readFileSync(path,'utf8'));
  const token = new AccessToken(apiKey,secret,{identity:participant,ttl:'5m'});
  token.addGrant({room,roomJoin:true,canSubscribe:true,canPublish:true,canPublishData:false,
    canPublishSources:[TrackSource.MICROPHONE,TrackSource.CAMERA]});
  console.log(await token.toJwt());
}
main().catch(error => { console.error(error.message); process.exitCode=1; });
