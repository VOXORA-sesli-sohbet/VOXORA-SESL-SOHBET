'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('app/src/main/assets/index.html','utf8');
const native = fs.readFileSync('app/src/main/java/com/voxlive/app/MainActivity.java','utf8');
test('Google button prevents duplicate credential sheet requests and restores retry', () => {
 assert.ok(html.includes("if(el('google-signin').disabled)return;"));
 assert.ok(html.includes("el('google-signin').disabled=true"));
 assert.ok(html.includes("el('google-signin').removeAttribute('aria-busy')"));
 assert.ok(html.includes("if(status!=='loading')"));
});
test('account switching never carries previous profile data across Firebase UIDs', () => {
 assert.ok(html.includes("previousUid=cloudAccount&&cloudAccount.uid"));
 assert.ok(html.includes("if(previousUid!==payload.uid)cloudProfile=null"));
 assert.ok(native.includes('user.getUid()'));
 assert.ok(!native.includes('auth.createUserWithEmailAndPassword'));
});
test('Firestore lookup failures do not unlock a stale or made-up account', () => {
 assert.ok(native.includes('Google hesabın doğrulandı fakat eski profilin yüklenemedi'));
 assert.ok(native.includes('Mevcut hesabının kayıt durumu okunamadı'));
 assert.ok(native.includes('emit("signed_out"'));
 assert.ok(native.includes('Verilerini korumak için geçici profil açılmadı.'));
});
