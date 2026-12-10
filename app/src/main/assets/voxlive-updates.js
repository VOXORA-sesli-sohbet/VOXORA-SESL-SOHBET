/* VOXLIVE preview updater: native Android performs all network, checksum and installer work. */
(function(window,document) {
  'use strict';
  const bridge=window.VOXLIVEUpdates;
  const box=document.getElementById('profile-update-card');
  const note=document.getElementById('profile-update-message');
  const version=document.getElementById('profile-update-current');
  const check=document.getElementById('profile-update-check');
  const install=document.getElementById('profile-update-install');
  const progress=document.getElementById('profile-update-progress');
  if(!box || !note || !version || !check || !install || !progress) return;

  function status(payload){
    if(!payload || typeof payload.state !== 'string') return;
    const state=payload.state;
    if(typeof payload.installedVersion === 'string') {
      version.textContent='Yüklü sürüm: '+payload.installedVersion;
    }
    // An automatic background check should not show a modal or interrupt audio.
    if(payload.silent && ['none','unavailable','error','store'].includes(state)) return;
    if(typeof payload.message === 'string') note.textContent=payload.message;
    const busy=['checking','downloading','ready','installer'].includes(state);
    check.disabled=busy;
    install.hidden=state!=='available' && state!=='permission';
    install.disabled=busy;
    if(state==='available') {
      box.classList.add('update-available');
      install.textContent='Güncelle';
    }else if(state==='permission') {
      install.textContent='Kuruluma devam et';
    }else if(state==='none'||state==='unavailable'||state==='error') {
      box.classList.remove('update-available');
    }
    if(state==='downloading') {
      progress.hidden=false;
      if(typeof payload.percent==='number'&&payload.percent>=0) {
        progress.value=Math.min(100,Math.max(0,payload.percent));
      }
    } else {
      progress.hidden=true;
      progress.value=0;
    }
  }
  window.voxliveUpdateStatus=status;

  check.addEventListener('click',function() {
    if(bridge && typeof bridge.check==='function')bridge.check();
    else note.textContent='Güncelleme kontrolü yalnızca yeni Android sürümünde kullanılabilir.';
  });
  install.addEventListener('click',function() {
    if(bridge && typeof bridge.install==='function')bridge.install();
    else note.textContent='APK indirme sistemi henüz bu sürümde yok.';
  });
  if(!bridge) note.textContent='Yeni Android sürümünde güncelleme kontrolü kullanılabilir.';
})(window,document);
