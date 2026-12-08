'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('app/src/main/assets/index.html','utf8');
const code=fs.readFileSync('app/src/main/assets/voxlive-0149-hub.js','utf8');
class Element{
 constructor(){this.children=[];this.listeners={};this.textContent='';this.hidden=false;this.attrs={};this.dataset={};}
 appendChild(e){this.children.push(e);return e}
 replaceChildren(...elements){this.children=elements}
 addEventListener(type,fn){(this.listeners[type]??=[]).push(fn)}
 setAttribute(k,v){this.attrs[k]=String(v)}
 getAttribute(k){return this.attrs[k]}
 trigger(type='click'){for(const fn of this.listeners[type]||[])fn({currentTarget:this,preventDefault(){}})}
 scrollIntoView(){}
}
const ids=['vl149-service-panel','vl149-service-title','vl149-service-status','vl149-gift-list','vl149-gift-categories','vl149-service-close'];
function mount(authenticated=true, response={items:[]}){
 const els=new Map(ids.map(x=>[x,new Element()]));
 const buttons=['gifts','family','agency','dealers'].map(kind=>{const e=new Element();e.attrs['data-vl149-service']=kind;return e});
 let calls=[];
 const document={
  getElementById:id=>els.get(id),
  querySelectorAll:()=>buttons,
  createElement:()=>new Element()
 };
 const window={
  VOXLIVEUI:{isAuthenticated:()=>authenticated},
  VOXLIVECommunityUI:{request:async(action)=>{calls.push(action);return response}}
 };
 vm.runInNewContext(code,{window,document,Number,Object,Array,String,Map});
 return {els,buttons,calls};
}
test('reference profile contains the new services without breaking current identity and wallet',()=>{
 for(const id of ids)assert.ok(html.includes('id="'+id+'"'),id);
 for(const type of ['gifts','family','agency','dealers'])
  assert.ok(html.includes('data-vl149-service="'+type+'"'),type);
 for(const existing of ['id="google-signin"','id="account-balance"','id="profile-benefit-detail"','data-update-check','id="voice-seats"'])
  assert.ok(html.includes(existing),'Keep '+existing);
 assert.ok(html.includes('src="voxlive-0149-hub.js"'));
});
test('unreleased sections do not claim live roles, purchases or balances',()=>{
 const app=mount();
 for(const kind of ['family','agency','dealers']){
  app.buttons.find(x=>x.attrs['data-vl149-service']===kind).trigger();
  assert.match(app.els.get('vl149-service-status').textContent,/henüz/);
 }
 assert.equal(app.calls.length,0,'Placeholder actions must never call backend');
});
test('published gift catalog is read only and missing catalogs stay empty',async()=>{
 const app=mount(true,{items:[{name:'Gül',amount:10,category:'popular',imageUrl:''}]});
 app.buttons[0].trigger();
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(app.calls,['giftCatalog']);
 const cards=app.els.get('vl149-gift-list').children;
 assert.equal(cards.length,1);
 assert.ok(cards[0].children.some(x=>x.textContent==='Gül'));
 assert.ok(cards[0].children.some(x=>x.textContent==='10 coin'));
 assert.ok(cards[0].children.some(x=>x.textContent==='Gönderim kapalı'));
 app.els.get('vl149-service-close').trigger();
 assert.equal(app.els.get('vl149-service-panel').hidden,true);
});
test('unauthenticated users cannot query the gift catalog',()=>{
 const app=mount(false);
 app.buttons[0].trigger();
 assert.equal(app.calls.length,0);
 assert.match(app.els.get('vl149-service-status').textContent,/Google/);
});
test('catalog with no items never invents catalog entries',async()=>{
 const app=mount();
 app.buttons[0].trigger();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(app.els.get('vl149-gift-list').children.length,0);
 assert.match(app.els.get('vl149-service-status').textContent,/bulunmuyor/);
});
