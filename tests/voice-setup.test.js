'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
const voice=read('app/src/main/java/com/voxlive/app/VoiceSession.kt');
const java=read('app/src/main/java/com/voxlive/app/MainActivity.java');
const html=read('app/src/main/assets/index.html');
const js=read('app/src/main/assets/live-rooms.js');
const manifest=read('app/src/main/AndroidManifest.xml');
const gradle=read('app/build.gradle');
const workflow=read('.github/workflows/build-apk.yml');
const backend=read('functions/index.js');
for(const needle of ['LiveKit.create','getIdToken(true)','setMicrophoneEnabled(false)',
 'setMicrophoneEnabled(enabled)','HttpsURLConnection','instanceFollowRedirects=false',
 'leave(true)','newRoom.connect'])assert(voice.includes(needle),'Missing native voice: '+needle);
for(const needle of ['new VoiceSession(', 'class VoiceBridge','RECORD_AUDIO_PERMISSION_REQUEST',
 'voiceSession.leave()', 'onRequestPermissionsResult','onStop()','window.voxliveVoiceUpdate'])
  assert(java.includes(needle),'Missing activity voice: '+needle);
for(const needle of ['id="voice-join"','id="voice-toggle-mic"','id="voice-leave"','id="voice-status"'])
  assert(html.includes(needle),'Missing voice UI: '+needle);
for(const needle of ['window.voxliveVoiceUpdate','native.join(activeRoomId)',
 'native.setMicrophoneEnabled(!microphoneOn)'])
  assert(js.includes(needle),'Missing voice event: '+needle);
for(const needle of ['android.permission.RECORD_AUDIO','android.permission.MODIFY_AUDIO_SETTINGS'])
  assert(manifest.includes(needle),'Missing microphone manifest permission: '+needle);
for(const needle of ['io.livekit:livekit-android:2.30.0','VOICE_TOKEN_ENDPOINT'])
  assert(gradle.includes(needle),'Missing SDK config: '+needle);
for(const needle of ['verifyIdToken(token,true)','maxParticipants','canPublishSources',"'5m'"])
  assert(backend.includes(needle),'Missing trusted token server: '+needle);
assert(backend.includes(': [TrackSource.MICROPHONE]'),
 'LiveKit SDK requires the enum value for microphone-only grants');
assert(gradle.includes("https://europe-west1-voxlive-e224f.cloudfunctions.net/voiceToken"),
 'APK should use a stable HTTPS function URL even without a GitHub URL secret');
assert(voice.includes("Ses servisi henüz Firebase'e yayımlanmadı (404)"),
 'Unpublished backend must display a meaningful error to Android user');
assert(!backend.includes('.livekit.cloud'),'Media signaling has no hosted default');
assert(backend.includes("defineString('LIVEKIT_URL'"),
 'Public LiveKit URL must not consume a private Secret Manager entry');
const deployWorkflow=read('.github/workflows/deploy-firebase-voice.yml');
for(const required of ['workflow_dispatch:','FIREBASE_SERVICE_ACCOUNT_JSON',
 'LIVEKIT_API_KEY','LIVEKIT_API_SECRET','firebase functions:secrets:set',
 'firebase deploy --non-interactive','syncRoomMicMode','syncMicRequest']){
 assert(deployWorkflow.includes(required),'Incomplete manual voice deploy workflow: '+required);
}
assert(deployWorkflow.includes('VOXLIVE_LIVEKIT_URL'),'Deployment requires an explicit media URL');
assert(workflow.includes('VOXLIVE_VOICE_TOKEN_URL'));
assert(!js.includes('firebaseToken')&&!js.includes('participant_token'),
 'Credentials should never be exposed to WebView JavaScript');
// Separate no-billing path: absolutely never enabled for production builds.
const developmentVoice=read('app/src/main/java/com/voxlive/app/DevelopmentVoiceSession.kt');
const developmentActivity=read('app/src/main/java/com/voxlive/app/DevelopmentVoiceTestActivity.java');
for(const needle of [
  'BuildConfig.DEBUG', 'participantToken', 'uri?.scheme != "wss"',
  'setMicrophoneEnabled(false)', 'setMicrophoneEnabled(enabled)', 'leave(true)'
]) {
  assert(developmentVoice.includes(needle), 'Missing development voice guard: '+needle);
}
for(const needle of ['BuildConfig.DEBUG', 'DevelopmentVoiceSession',
  'RECORD_AUDIO', 'onStop()', 'onDestroy()', 'participantToken', 'serverUrl']) {
  assert(developmentActivity.includes(needle),'Missing isolated test screen: '+needle);
}
assert(java.includes('new Intent(MainActivity.this, DevelopmentVoiceTestActivity.class)'),
  'Preview entry point to voice test must exist');
assert(java.includes('if (BuildConfig.DEBUG)'), 'Voice test entry point must be debug-only');
assert(manifest.includes('com.voxlive.app.DevelopmentVoiceTestActivity'),
  'Test activity should be declared');
const devDeclaration=manifest.slice(manifest.indexOf('com.voxlive.app.DevelopmentVoiceTestActivity'));
assert(devDeclaration.split('/>')[0].includes('android:exported="false"'),
  'Test activity must not be externally exported');
for(const dangerous of ['LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET', 'FirebaseAuth',
  'FIREBASE_SERVICE_ACCOUNT_JSON']) {
  assert(!developmentVoice.includes(dangerous) || dangerous==='LIVEKIT_API_KEY' &&
    developmentVoice.includes('No LiveKit API key or secret'),
    'Development client must not use privileged authentication: '+dangerous);
}
assert(!developmentActivity.includes('FirebaseAuth'));
assert(!developmentVoice.includes('cloud-api.livekit.io'));
console.log('Isolated debug-only self-hosted LiveKit checks passed.');

console.log('VOXLIVE LiveKit native, microphone permission and secure token server wiring passed.');
