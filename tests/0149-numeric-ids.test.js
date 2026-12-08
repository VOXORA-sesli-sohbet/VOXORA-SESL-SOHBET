'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
const server=read('functions/community.js');
const endpoints=read('functions/index.js');
const ui=read('app/src/main/assets/index.html');
const directory=read('app/src/main/assets/community.js');
const native=read('app/src/main/java/com/voxlive/app/MainActivity.java');

test('numeric public IDs are distinct from Firebase identity and allocated atomically',()=>{
 assert.match(server,/publicCounters\/userIds/);
 assert.match(server,/publicUserIds\//);
 assert.match(server,/db\.runTransaction\(async tx =>/);
 assert.match(server,/tx\.update\(accountRef,\{publicId\}\)/);
 assert.match(server,/tx\.create\(db\.doc\('publicUserIds\/'\+publicId\),\{uid\}\)/);
 assert.match(server,/Number\.isSafeInteger\(last\)/);
 assert.match(server,/last < 99999999/);
 assert.match(server,/\^\[1-9\]\[0-9\]\{7\}\$/);
 assert.ok(endpoints.includes("'publicId'"),'Server action must be explicitly registered');
});
test('numeric search maps only visible public directory records to internal UIDs',()=>{
 assert.ok(server.includes("db.doc('publicUserIds/'+search)"));
 assert.ok(server.includes("db.doc('directory/'+targetUid)"));
 assert.ok(server.includes("publicId:typeof account.get('publicId')"));
 assert.ok(directory.includes("profile.publicId || 'hazırlanıyor'"));
 assert.ok(directory.includes("selectThread(result.threadId,profile.uid,profile.displayName)"));
 assert.match(ui,/id="directory-id"[^>]*inputmode="numeric"/);
 assert.match(ui,/pattern="\[1-9\]\[0-9\]\{7\}"/);
});
test('native clipboard validates numeric ID belongs to active Firebase account',()=>{
 assert.ok(ui.includes("id=\'profile-id-preview\'") || ui.includes('id="profile-id-preview"'));
 assert.ok(ui.includes('cloudAccount.publicId'));
 assert.ok(ui.includes("VOXLIVEAuth.copyPublicId(id)"));
 assert.ok(native.includes('void copyPublicId(String publicId)'));
 assert.ok(native.includes('publicId.equals(account.getString("publicId"))'));
 assert.ok(native.includes('auth.getCurrentUser().getUid()'));
 assert.ok(!native.includes('newPlainText("VOXLİVE ID", user.getUid())'));
});
test('existing Google sign in and LiveKit remain untouched',()=>{
 assert.ok(ui.includes('id="google-signin"'));
 assert.ok(ui.includes('id="voice-seats"'));
 assert.ok(ui.includes('data-update-check'));
 const voice=read('app/src/main/java/com/voxlive/app/VoiceSession.kt');
 assert.ok(voice.includes('newRoom.connect(creds.url,creds.token)'));
});
