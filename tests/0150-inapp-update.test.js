'use strict';
const fs=require('node:fs');
const test=require('node:test');
const assert=require('node:assert/strict');
const path=p=>fs.readFileSync(p,'utf8');
const update=path('app/src/main/java/com/voxlive/app/AppUpdate.java');
const manifest=path('app/src/main/AndroidManifest.xml');
const build=path('app/build.gradle');
const filepaths=path('app/src/main/res/xml/update_file_paths.xml');
const catalog=path('functions/admin/catalog.js');
const access=path('functions/admin/staff.js');

test('0.15.0 upgrades the installed 0.14.9 without changing Android identity',()=>{
 assert.match(build,/applicationId 'com\.voxlive\.app\.preview'/);
 assert.match(build,/versionCode 28/);
 assert.match(build,/versionName '0\.15\.0'/);
 assert.match(build,/implementation 'androidx\.core:core:/);
});
test('update downloads privately and checks identity before Android installation',()=>{
 assert.match(update,/new File\(activity\.getCacheDir\(\),"updates"\)/);
 assert.match(update,/MessageDigest\.getInstance\("SHA-256"\)/);
 assert.match(update,/matchesInstalledSigningCertificate\(apk,expectedVersion\)/);
 assert.match(update,/Arrays\.equals\(candidateSigners\[0\]\.toByteArray\(\),installedSigners\[0\]\.toByteArray\(\)\)/);
 assert.match(update,/FileProvider\.getUriForFile/);
 assert.match(update,/FLAG_GRANT_READ_URI_PERMISSION/);
 assert.ok(!update.includes('Intent.ACTION_DELETE'));
 assert.ok(!update.includes('clearApplicationUserData'));
 assert.match(manifest,/android\.permission\.REQUEST_INSTALL_PACKAGES/);
 assert.match(manifest,/androidx\.core\.content\.FileProvider/);
 assert.ok(filepaths.includes('<cache-path name="downloaded-update" path="updates/" />'));
});
test('owner catalog is already secured and existing profiles are not deleted by catalog changes',()=>{
 assert.ok(catalog.includes("requireRecent(user)"));
 assert.ok(catalog.includes("publishedGiftCatalog"));
 assert.ok(catalog.includes("publishedCosmeticCatalog"));
 assert.ok(access.includes("owner: ['viewDashboard'"));
 assert.ok(!catalog.includes("collection('users').doc("));
});
