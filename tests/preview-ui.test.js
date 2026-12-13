'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html=fs.readFileSync('app/src/main/assets/index.html','utf8');
const community=fs.readFileSync('app/src/main/assets/community.js','utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert(script,'Embedded preview script required');
new Function(script);
class MockEl {
 constructor(id=''){this.id=id;this.children=[];this.listeners={};this.value='';this.style={};this.attributes={};const classes=new Set();this.classList={toggle(name,force){const selected=force===undefined?!classes.has(name):!!force;if(selected)classes.add(name);else classes.delete(name);return selected},remove(name){classes.delete(name)},add(name){classes.add(name)},contains(name){return classes.has(name)}};this.textContent='';this.disabled=false;this.checked=false;this.scrollHeight=0}
 appendChild(x){this.children.push(x);return x}
 replaceChildren(...x){this.children=x}
 setAttribute(k,v){this.attributes[k]=v}
 removeAttribute(k){delete this.attributes[k]}
 getAttribute(k){return this.attributes[k]}
 addEventListener(k,fn){(this.listeners[k]??=[]).push(fn)}
 dispatch(k){for(const fn of this.listeners[k]??[])fn({preventDefault(){}})}
 click(){this.dispatch('click')}
 remove(){}
 focus(){}
 getContext(){return{createLinearGradient(){return{addColorStop(){}}},beginPath(){},arc(){},fill(){},fillRect(){},strokeRect(){},fillText(){},measureText(str){return{width:String(str).length*21}},save(){},restore(){}}}
 toDataURL(){return'data:image/png;base64,AAAA'}
}
const allIds=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const elements=new Map(allIds.map(id=>[id,new MockEl(id)]));
elements.get('star-category').value='sing';
function tagged(tag){return [...html.matchAll(new RegExp('<button[^>]*'+tag+'="([^"]+)"','g'))].map(m=>{const el=new MockEl();el.setAttribute(tag,m[1]);return el})}
const nav=tagged('data-target'),categories=tagged('data-category'),regions=tagged('data-region');
const views=allIds.filter(id=>id.startsWith('view-')).map(id=>elements.get(id));
const document={getElementById(id){const v=elements.get(id);assert(v,'Unknown ID '+id);return v},createElement(){return new MockEl()},body:new MockEl('body'),querySelectorAll(q){switch(q){case'.nav button':return nav;case'.view':return views;case'.category-tile':return categories;case'#regions button':return regions;default:return []}}};
const data={},localStorage={getItem(k){return data[k]??null},setItem(k,v){data[k]=v},removeItem(k){delete data[k]}};
const exported=[],authCalls=[];
const window={
 scrollTo(){},
 VOXLIVEAndroid:{saveBanner(url){exported.push(url)}},
 VOXLIVEAuth:{
  startGoogleSignIn(){authCalls.push(['signIn'])},
  signOut(){authCalls.push(['signOut'])},
  saveProfile(...args){authCalls.push(['save',...args])}
 }
};
new Function('document','window','localStorage','setTimeout','clearTimeout','location',script)(document,window,localStorage,()=>1,()=>{},{reload(){}});
const current=()=>JSON.parse(data.voxlive_preview_v2||'{}');
const click=id=>elements.get(id).dispatch('click');
assert(elements.get('view-login').classList.contains('active'),'Google login is the first screen');
assert(!elements.get('view-home').classList.contains('active'),'Home cannot show before login');
assert(!document.body.classList.contains('auth-verified'),'Navigation locked before Firebase authentication');
nav.find(v=>v.getAttribute('data-target')==='rooms').click();
assert(elements.get('view-login').classList.contains('active'),'Rooms remain locked before Google authentication');
click('google-signin');
assert.deepEqual(authCalls[0],['signIn'],'Google button invokes native Credential Manager bridge');
window.voxliveAuthUpdate({
 status:'signed_in',uid:'uid-only-in-native-firebase',email:'demo@example.com',
 name:'Firebase adı',message:'Google hesabın doğrulandı.',
 profile:{displayName:'Bulut kullanıcı',avatar:'🎙️',bio:'Bulut biyografi',country:'kz'}
});
assert(document.body.classList.contains('auth-verified'),'Native Firebase login unlocks app');
assert(elements.get('view-home').classList.contains('active'),'Successful login opens home');
assert.equal(elements.get('featured').children.length,8,'Global featured room limit');
assert.equal(elements.get('allrooms').children.length,11,'All sample rooms across Turkic regions');
assert.equal(regions.length,8,'Global plus six Turkic countries and KKTC region');
function selectRegion(code){
 const button=regions.find(v=>v.getAttribute('data-region')===code);
 assert(button,'Region button missing: '+code);
 button.dispatch('click');
}
for(const code of ['az','kz','kg','uz','tm','cy']){
 selectRegion(code);
 assert.equal(elements.get('featured').children.length,1,'Region '+code+' sample room');
 assert.equal(elements.get('allrooms').children.length,1,'Region '+code+' search');
 assert.equal(current().previewRegion,code,'Saved preview region '+code);
}
selectRegion('tr');
assert.equal(elements.get('allrooms').children.length,5,'Türkiye sample rooms');
selectRegion('global');
assert.equal(elements.get('allrooms').children.length,11,'Global restores rooms');
// The only account is Firebase Google authentication; no local ID/password login.
assert(!html.includes('id="login-id"'),'ID login field removed');
assert(!html.includes('id="login-password"'),'Password login field removed');
assert(!html.includes('id="id-signin"'),'ID sign-in button removed');
assert(!current().firebaseUid,'No fake Firebase ID in localStorage');
assert.equal(elements.get('profile-heading').textContent,'Bulut kullanıcı','Firebase cloud display name');
assert.equal(elements.get('profile-id-preview').textContent,'Yükleniyor…','Firebase UID is never displayed as the public VOXLIVE ID');
assert(community.includes("request('publicId')"),'Profile requests the server-assigned public ID');
assert(community.includes("/^[1-9][0-9]{7}$/"),'Public ID is validated as an eight-digit number');
assert.equal(elements.get('profile-charisma').textContent,'Henüz aktif değil','Karizma is not fabricated');
assert(html.includes('Seviye <em>Demo</em>'),'Level is visibly labelled as demo');
assert(html.includes('VOXLİVE kullanıcı kimliği'),'Public ID label does not expose Firebase account details');
click('profile-edit-open');
assert.equal(elements.get('profile-editor').open,true,'Ben edit control opens editable profile panel');
assert.equal(elements.get('profile-region-preview').textContent,'🇰🇿 Kazakistan','Cloud region');
assert.equal(elements.get('profile-auth-state').textContent,'Bağlı Google hesabı: demo@example.com','Signed in user');
elements.get('nickname').value='Güncel Bulut Adı';
elements.get('profile-bio').value='Güncel biyografi';
elements.get('profile-form').dispatch('submit');
assert.deepEqual(authCalls.at(-1),['save','Güncel Bulut Adı','🎙️','Güncel biyografi','kz'],'Cloud profile saved via native bridge');
assert.equal(current().nickname,'','Cloud profile not persisted to offline local state');
click('profile-signout');
assert.deepEqual(authCalls.at(-1),['signOut'],'Sign-out reaches native Firebase');
window.voxliveAuthUpdate({status:'signed_out',message:'Çıkış yapıldı.'});
assert.equal(elements.get('profile-heading').textContent,'Google hesabı','No guest profile when signed out');
assert.equal(elements.get('profile-id-preview').textContent,'Giriş gerekli','Account ID cleared when signed out');
assert(elements.get('view-login').classList.contains('active'),'Signing out returns to Google login');
assert(!document.body.classList.contains('auth-verified'),'Signing out locks app navigation');
nav.find(v=>v.getAttribute('data-target')==='rooms').click();
assert(elements.get('view-login').classList.contains('active'),'Navigation remains locked after logout');
assert.equal(elements.get('profile-signout').style.display,'none','Sign-out control hidden after logout');
window.voxliveAuthUpdate({status:'signed_in',uid:'uid-only-in-native-firebase',email:'demo@example.com',name:'Firebase adı'});
assert(elements.get('view-home').classList.contains('active'),'Signing in again unlocks home');
assert(!JSON.stringify(current()).includes('demo@example.com'),'Google email not stored in demo localStorage');
click('open-admin-demo');
assert(views.some(v=>v.id==='view-admin'),'Admin studio screen present');
elements.get('banner-title-input').value='Haftanın Ses Yıldızı';
elements.get('banner-subtitle-input').value='Sesini göster';
elements.get('banner-action-input').value='Katıl';
elements.get('banner-theme').value='neon';
elements.get('banner-region').value='kz';
elements.get('banner-theme').dispatch('change');
click('banner-local-save');
assert.equal(current().localBanner.title,'Haftanın Ses Yıldızı','Banner persisted');
assert.equal(current().localBanner.region,'kz','Kazakhstan banner targeting persisted');
assert.equal(elements.get('home-banner-title').textContent,'Haftanın Ses Yıldızı','Home banner text');
click('banner-export');assert.equal(exported.length,1,'Android PNG export bridge');
click('banner-event-preset');assert.equal(elements.get('banner-theme').value,'istanbul');
click('banner-clear');assert.equal(current().localBanner,null,'Clear banner');
click('star-join');assert.equal(current().starSignup.category,'sing','Star signup');
click('star-cancel');assert.equal(current().starSignup,null,'Star cancel');
click('daily-claim');assert.equal(current().demoCoins,525,'Daily coins');
elements.get('allrooms').children[0].dispatch('click');
assert.equal(elements.get('seat-grid').children.length,8,'8 seats');
assert(html.indexOf('id="gift-grid"')>html.indexOf('id="room-chat-form"'),'Demo gifts appear below chat too');
click('star-request');assert.equal(current().starRequests.lounge,true,'Raise hand');
console.log('VOXLIVE preview interactions OK: Google-only entry gate, logout lock, country choices and existing demos');
