'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8');
const html=read('app/src/main/assets/index.html');
const theme=read('app/src/main/assets/voxlive-0149-theme.css');
const gradle=read('app/build.gradle');
const voice=read('app/src/main/java/com/voxlive/app/VoiceSession.kt');
const server=read('functions/voice-logic.js');
test('0.15.1 retains the separate preview package',()=>{
 assert.match(gradle,/applicationId 'com\.voxlive\.app\.preview'/);
 assert.match(gradle,/versionCode 29/);
 assert.match(gradle,/versionName '0\.15\.1'/);
});
test('selected reference theme is applied after existing styles',()=>{
 const order=['room-stage.css','app-style.css','voxlive-0149-theme.css'];
 let last=-1;
 for(const name of order){let pos=html.indexOf('<link rel="stylesheet" href="'+name+'">');assert.ok(pos>last,'Missing/incorrect order: '+name);last=pos;}
 assert.ok(theme.includes('.country-selector'), 'Visible country filters');
 assert.ok(theme.includes('body.in-live-stage:not(.in-broadcast-stage)'), 'Audio-only dark theme must not affect video broadcasting');
 assert.ok(theme.includes('.stage-seat-grid'), 'Four-column seat layout');
 assert.ok(theme.includes('grid-template-columns:repeat(4,minmax(0,1fr))'));
});
test('regions remain one real interactive control and are not trapped in demo accordion',()=>{
 assert.equal((html.match(/id="regions"/g)||[]).length,1);
 assert.equal((html.match(/id="region-selection-note"/g)||[]).length,1);
 const start=html.indexOf('<section class="country-selector"');
 const end=html.indexOf('<details class="discover-more offline-only"');
 assert.ok(start>0&&end>start,'Country tabs must appear above demo-only accordion');
 for(const region of ['global','tr','az']) assert.ok(html.includes('data-region="'+region+'"'));
 assert.ok(html.includes("lobbyRegion=selected")||html.includes("lobbyRegion = selected"),'Country selection must keep its handler');
});
test('real Google login, native LiveKit and safe existing controls remain intact',()=>{
 assert.ok(html.includes('id="google-signin"'));
 assert.ok(html.includes('data-update-check'));
 assert.ok(html.includes('id="voice-seats"'));
 assert.ok(html.includes('id="stage-mic-request"'));
 assert.ok(html.includes('id="voice-camera"'));
 assert.ok(html.includes('id="voice-toggle-mic"'));
 assert.ok(html.includes('data-target="profile"'),'Ben must still route to existing profile');
 assert.ok(voice.includes('newRoom.connect(creds.url,creds.token)'));
 assert.ok(voice.includes('setMicrophoneEnabled(false)'));
 assert.ok(server.includes('canPublish'));
});
