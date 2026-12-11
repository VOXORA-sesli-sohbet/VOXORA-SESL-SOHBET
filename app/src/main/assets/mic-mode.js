/* VOXLIVE mic modes. Authoritative grants are enforced by Firestore and LiveKit. */
(function(w,d){
'use strict';
var room='',owner='',mediaMode='voice',mode='approval',request='none',queue=[],connected=false,mic=false,joinAfter=false,moderator=false;
function el(x){return d.getElementById(x)}
function uid(){return w.VOXLIVEUI&&w.VOXLIVEUI.isAuthenticated()?w.VOXLIVEUI.getUid():''}
function ownerHere(){return !!room&&!!uid()&&uid()===owner}
function canModerate(){return ownerHere()||moderator}
function allowed(){return mode==='free'||ownerHere()||request==='approved'}
function live(){return uid()&&w.VOXLIVELive}
function voice(){return uid()&&w.VOXLIVEVoice}
function msg(s){el('voice-status').textContent=s}
function draw(){
 el('stage-mic-settings').hidden=!canModerate();
 el('stage-mic-requests').hidden=!canModerate();
 el('stage-mic-requests').textContent='✋ '+queue.length;
 el('stage-mic-request').disabled=!room||(!allowed()&&request==='pending');
 el('stage-mic-request').textContent=allowed()?'Koltuğa geç':request==='pending'?'Onay bekleniyor':'El kaldır';
 el('voice-toggle-mic').disabled=!connected||(!allowed()&&!mic);
 el('voice-toggle-mic').textContent=mic?'Mikrofonu kapat':allowed()?'Mikrofonu aç':'Mikrofon kapalı';
}
function popup(title){
 el('stage-overlay').hidden=false;el('stage-dialog-title').textContent=title;
 var close=d.querySelector&&d.querySelector('#stage-overlay-close');if(close)close.focus();
 var host=el('stage-overlay-content');host.replaceChildren();return host;
}
function paragraph(host,value){var p=d.createElement('p');p.textContent=value;host.appendChild(p)}
function settings(){
 if(!canModerate())return;
 var host=popup('Oda ayarları · Mikrofon');
 paragraph(host,'Onaylı modda oda sahibi veya yönetici isteği kabul eder.');
 (mediaMode==='voice'?['approval','free']:[]).forEach(function(value){
  var b=d.createElement('button');b.type='button';b.className='stage-mode-option';
  b.textContent=(value==='free'?'🔓 Serbest mod':'🔒 Onaylı mod')+(value===mode?' ✓':'');
  b.disabled=value===mode;b.addEventListener('click',function(){
   if(canModerate()&&live())live().setMicMode(room,value);
   el('stage-overlay').hidden=true;msg('Oda modu güncelleniyor…');
  });host.appendChild(b);
 });
 if(ownerHere()&&w.VOXLIVECommunityUI){
  var input=d.createElement('input');
  input.placeholder='VOXLİVE üye ID';
  input.setAttribute('aria-label','VOXLİVE üye ID');
  host.appendChild(input);
  [true,false].forEach(function(enabled){
   var button=d.createElement('button');button.type='button';button.className='stage-mode-option';
   button.textContent=enabled?'Yönetici ata':'Yetkiyi kaldır';
   button.addEventListener('click',async function(){
    if(!ownerHere()||button.disabled)return;
    button.disabled=true;
    try{
     await w.VOXLIVECommunityUI.request('moderator',{roomId:room,uid:input.value.trim(),enabled});
     msg(enabled?'Oda yöneticisi atandı.':'Yönetici yetkisi kaldırıldı.');
     el('stage-overlay').hidden=true;
    }catch(error){paragraph(host,error.message)}
    finally{button.disabled=false}
   });host.appendChild(button);
  });
 }

}
function pending(){
 if(!canModerate())return;
 var host=popup('Mikrofon istekleri ('+queue.length+')');
 if(!queue.length)paragraph(host,'Bekleyen istek yok.');
 queue.forEach(function(item){
  var line=d.createElement('div');line.className='stage-request-item';
  paragraph(line,'Üye ID: '+String(item.uid).slice(0,45));
  [true,false].forEach(function(ok){
   var b=d.createElement('button');b.type='button';b.className='stage-request-decision';
   b.textContent=ok?'Kabul et':'Reddet';b.addEventListener('click',function(){
    if(canModerate()&&live())live().decideMic(room,item.uid,ok);
    b.disabled=true;
   });line.appendChild(b);
  });host.appendChild(line);
 });
}
function ask(){
 if(!room)return msg('Önce odaya katıl.');
 if(!allowed()){
  if(live())live().requestMic(room);
  return msg('Mikrofon isteğin gönderiliyor…');
 }
 if(!voice())return msg('Android ses bağlantısı gerekli.');
 if(!connected){joinAfter=true;voice().join(room);msg('Ses kanalına bağlanılıyor…')}
 else if(!mic)voice().setMicrophoneEnabled(true);
}
var previousLive=w.voxliveLiveUpdate;
w.voxliveLiveUpdate=function(e){
 if(previousLive)previousLive(e);
 if(!e||!uid())return;
 if(e.event==='entered'&&e.room){
  room=e.room.id;owner=e.room.createdBy||'';mediaMode=e.room.mediaMode||'voice';mode=e.room.micMode==='free'?'free':'approval';
  request='none';queue=[];connected=false;mic=false;joinAfter=false;moderator=false;
 }else if(e.roomId===room&&e.event==='room-moderator'){
  moderator=e.active===true;
 }else if(e.roomId===room&&e.event==='mic-mode'){
  mode=e.mode==='free'?'free':'approval';owner=e.ownerUid||owner;
  if(mode==='approval'&&!allowed()&&mic&&voice())voice().setMicrophoneEnabled(false);
  msg(mode==='free'?'Serbest mod aktif.':'Onaylı mod aktif.');
 }else if(e.roomId===room&&e.event==='mic-my-request'){
  request=['pending','approved','denied'].includes(e.status)?e.status:'none';
  if(request==='approved'){
   msg('Mikrofon isteğin onaylandı.');
   if(voice()&&!connected){joinAfter=true;voice().join(room);msg('İsteğin onaylandı, ses kanalına bağlanılıyor…');}
   else if(voice()&&connected&&!mic)voice().setMicrophoneEnabled(true);
  }
  if(request==='denied'){
   msg('Konuşma isteğin reddedildi veya yetkin kaldırıldı.');
   if(w.VOXLIVEReleaseSeat)w.VOXLIVEReleaseSeat();
  }
 }else if(e.roomId===room&&e.event==='mic-requests'){
  queue=Array.isArray(e.requests)?e.requests.filter(function(x){
   return x&&typeof x.uid==='string';
  }).slice(0,50):[];
 }
 draw();
};
var previousVoice=w.voxliveVoiceUpdate;
w.voxliveVoiceUpdate=function(e){
 if(previousVoice)previousVoice(e);
 if(!e)return;
 if(e.status==='connected'){
  connected=true;mic=false;
  if(joinAfter&&allowed()&&voice()){joinAfter=false;voice().setMicrophoneEnabled(true);}
 }else if(e.status==='unmuted')mic=true;
 else if(e.status==='muted')mic=false;
 else if(['error','disconnected','unconfigured'].includes(e.status)){
  connected=false;mic=false;joinAfter=false;
 }
 draw();
};
el('stage-mic-settings').addEventListener('click',settings);
el('stage-mic-requests').addEventListener('click',pending);
el('stage-mic-request').addEventListener('click',ask);
el('leave-live-room').addEventListener('click',function(){
 room='';owner='';moderator=false;mode='approval';request='none';queue=[];connected=false;mic=false;joinAfter=false;draw();
});
el('voice-toggle-mic').addEventListener('click',function(e){
 if(!allowed()&&!mic&&e&&e.stopImmediatePropagation){
  e.stopImmediatePropagation();msg('Oda sahibinin onayı gerekli.');
 }
},true);
w.VOXLIVEMicMode={takeSeat:ask,maySpeak:allowed};
draw();
})(window,document);
