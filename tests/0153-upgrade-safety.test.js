'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=name=>fs.readFileSync(name,'utf8');
const gradle=read('app/build.gradle');
const manifest=read('app/src/main/AndroidManifest.xml');
const updater=read('app/src/main/java/com/voxlive/app/AppUpdate.java');
const paths=read('app/src/main/res/xml/update_file_paths.xml');
const server=read('functions/community.js');
const owner=read('functions/admin/staff.js');

test('Android releases upgrade the existing package and keep Firebase and LiveKit',()=>{
 assert.match(gradle,/applicationId 'com\.voxlive\.app\.preview'/);
 assert.ok(Number(gradle.match(/versionCode (\d+)/)?.[1]) >= 33);
 assert.match(gradle,/com\.google\.firebase:firebase-auth/);
 assert.match(gradle,/io\.livekit:livekit-android:/);
 assert.match(manifest,/android:allowBackup="false"/);
});
test('in-app updates are verified and require Android installation consent',()=>{
 assert.match(updater,/sha256/);
 assert.match(updater,/matchesInstalledSigningCertificate\(apk,expectedVersion\)/);
 assert.match(updater,/MessageDigest\.getInstance\("SHA-256"\)/);
 assert.match(updater,/Arrays\.equals\(candidateSigners\[0\]\.toByteArray\(\),installedSigners\[0\]\.toByteArray\(\)\)/);
 assert.match(updater,/FileProvider\.getUriForFile/);
 assert.match(updater,/FLAG_GRANT_READ_URI_PERMISSION/);
 assert.match(updater,/version <= BuildConfig\.VERSION_CODE/);
 assert.ok(!updater.includes('clearApplicationUserData'));
 assert.ok(!updater.includes('ACTION_DELETE'));
 assert.match(manifest,/android\.permission\.REQUEST_INSTALL_PACKAGES/);
 assert.match(manifest,/androidx\.core\.content\.FileProvider/);
 assert.ok(paths.includes('path="updates/"'));
});
test('numeric IDs preserve Firebase UID as stable internal identity',()=>{
 assert.match(server,/publicCounters\/userIds/);
 assert.match(server,/publicUserIds\//);
 assert.match(server,/tx\.update\(accountRef,\{publicId\}\)/);
 assert.ok(server.includes("action === 'publicId'"));
});
test('OWNER authentication and role assignment stay on the server',()=>{
 assert.ok(owner.includes('requireStaffAuthentication'));
 assert.ok(owner.includes('requireRecent'));
 assert.ok(owner.includes("user.firebase?.sign_in_provider === 'google.com'"));
 assert.ok(owner.includes('ownerUid && user.uid===ownerUid'));
});
