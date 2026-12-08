'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync('app/src/main/assets/index.html','utf8');
const src=fs.readFileSync('app/src/main/assets/voxlive-updates.js','utf8');
for(const id of ['profile-update-card','profile-update-current','profile-update-message','profile-update-check','profile-update-install','profile-update-progress']){
 assert.match(html,new RegExp('id="'+id+'"'),id+' must exist');
}
assert.match(html,/src="voxlive-updates\.js"/);
const controls=new Map();
class Control {
 constructor(id){this.id=id;this.listeners={};this.textContent='';this.disabled=false;this.hidden=id==='profile-update-install'||id==='profile-update-progress';this.value=0;this.classList={add(){},remove(){}};}
 addEventListener(name,cb){this.listeners[name]=cb;}
 click(){this.listeners.click();}
}
for(const id of ['profile-update-card','profile-update-current','profile-update-message','profile-update-check','profile-update-install','profile-update-progress'])controls.set(id,new Control(id));
const calls=[];
const window={VOXLIVEUpdates:{check(){calls.push('check');},install(){calls.push('install');}}};
vm.runInNewContext(src,{window,document:{getElementById:id=>controls.get(id)}});
controls.get('profile-update-check').click();
assert.deepEqual(calls,['check']);
window.voxliveUpdateStatus({state:'available',message:'Sürüm hazır.',version:'0.15.0',installedVersion:'0.14.6'});
assert.equal(controls.get('profile-update-install').hidden,false);
assert.equal(controls.get('profile-update-current').textContent,'Yüklü sürüm: 0.14.6');
controls.get('profile-update-install').click();
assert.deepEqual(calls,['check','install']);
window.voxliveUpdateStatus({state:'downloading',percent:43,message:'İndiriliyor'});
assert.equal(controls.get('profile-update-progress').hidden,false);
assert.equal(controls.get('profile-update-progress').value,43);
window.voxliveUpdateStatus({state:'none',message:'VOXLİVE güncel.'});
assert.equal(controls.get('profile-update-install').hidden,true);
assert.equal(controls.get('profile-update-progress').hidden,true);
assert.match(fs.readFileSync('app/src/debug/AndroidManifest.xml','utf8'),/REQUEST_INSTALL_PACKAGES/);
assert.doesNotMatch(fs.readFileSync('app/src/main/AndroidManifest.xml','utf8'),/REQUEST_INSTALL_PACKAGES/);
const manifest=JSON.parse(fs.readFileSync('updates/latest.json','utf8'));
assert.equal(manifest.enabled,false,'No unverified APK can be offered by default');
console.log('VOXLIVE update UI, debug-only permissions and disabled manifest passed.');
