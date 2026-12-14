'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8');

const gradle=read('app/build.gradle');
const activity=read('app/src/main/java/com/voxlive/app/MainActivity.java');
const updater=read('app/src/main/java/com/voxlive/app/AppUpdate.java');
const html=read('app/src/main/assets/index.html');
const rooms=read('app/src/main/assets/live-rooms.js');
const voice=read('app/src/main/java/com/voxlive/app/VoiceSession.kt');
const manifest=read('app/src/main/AndroidManifest.xml');

test('Android package has a positive version and same preview application ID',()=>{
  assert.match(gradle, /applicationId 'com\.voxlive\.app\.preview'/);
  assert.match(gradle, /versionName '[0-9]+\.[0-9]+\.[0-9]+'/);
  const match=gradle.match(/versionCode\s+(\d+)/);
  assert.ok(match,'Missing versionCode');
  assert.ok(Number(match[1])>0,'Version code must be greater than zero');
});

test('Update button calls native Android update checker, not a dummy UI',()=>{
  assert.equal((html.match(/data-update-check/g)||[]).length,3,
    'Profile, sign-in, and event handler should reference update-check');
  assert.ok(html.includes('Güncellemeyi denetle'));
  assert.ok(html.includes("window.VOXLIVEAuth?.checkForUpdates"));
  assert.ok(activity.includes('final AppUpdate appUpdate = new AppUpdate(this)'));
  assert.ok(activity.includes('public void checkForUpdates()'));
  assert.ok(activity.includes('runOnUiThread(appUpdate::check)'));
  assert.ok(activity.includes('new AuthBridge(), "VOXLIVEAuth"'));
});

test('APK update metadata is from the pinned public channel and validates update version',()=>{
  assert.ok(updater.includes('apk-download/update.json'),'Must use the published APK channel');
  assert.ok(updater.includes('https://raw.githubusercontent.com/'));
  assert.ok(updater.includes('versionCode <= BuildConfig.VERSION_CODE'),'Never suggest downgrades');
  assert.ok(updater.includes('BuildConfig.APPLICATION_ID.equals'),'Reject wrong app package');
  assert.ok(updater.includes('revision.matches("[a-f0-9]{40}")'),'Require a full immutable Git revision');
  assert.ok(updater.includes('revision + "/VOXLIVE.apk"'),'APK must be tied to validated revision');
  assert.ok(updater.includes('HttpsURLConnection'),'Update manifest must use HTTPS');
  assert.ok(updater.includes('new AlertDialog.Builder(activity)'),'Ask before downloading');
  assert.ok(updater.includes('Intent.ACTION_VIEW'),'Hand installation to Android');
  assert.ok(!manifest.includes('REQUEST_INSTALL_PACKAGES'),
    'Current release should use the browser/Android installer, not silent install permission');
});

test('Restored room toolbar and live voice remain unchanged',()=>{
  assert.ok(/<details class="stage-more"><summary>[^<]*<\/summary>\s*<button type="button" id="stage-menu"/.test(html),
    'Room menu must stay in the overflow section');
  assert.ok(!html.includes('id="stage-announcement"'),'Old toolbar announcement must not return');
  assert.ok(html.includes('id="stage-mic-request"'),'Mic request control must remain');
  assert.ok(rooms.includes("minimized=true"),'Minimize room should remain explicit');
  assert.ok(voice.includes('getIdToken(true)'),'Native Firebase auth is required');
  assert.ok(voice.includes('newRoom.connect('),'Native LiveKit connect must remain');
  assert.ok(voice.includes('setMicrophoneEnabled(false)'),'Microphone must start muted');
  assert.ok(voice.includes('publishVideo('),'Existing video renderer pipeline is preserved');
});
