(function(window, document) {
  'use strict';
  const el = id => document.getElementById(id);
  const bridge = () => window.VOXLIVECommunity;
  const pending = new Map();
  // Allow the native Render request's 10s connection and 75s read timeout to finish.
  const REQUEST_TIMEOUT_MS = 95000;
  let sequence = 0, page = '', revision = 0, selected = null, benefitRevision=0;

  function request(action, fields = {}) {
    const native = bridge();
    if (!native) return Promise.reject(new Error('Bu işlem Android uygulamasında kullanılabilir.'));
    return new Promise((resolve,reject) => {
      const id = ++sequence;
      const timeout = setTimeout(() => {
        pending.delete(id);
        reject(new Error('Sunucudan zamanında yanıt alınamadı. İşlem tamamlanmış olabilir; yeniden denemeden önce durumunu kontrol et.'));
      },REQUEST_TIMEOUT_MS);
      pending.set(id,{resolve,reject,timeout});
      try {
        native.request(id,JSON.stringify({action,...fields}));
      } catch (error) {
        clearTimeout(timeout);
        pending.delete(id);
        reject(error);
      }
    });
  }

  function label(host, text, tag = 'p') {
    const node = document.createElement(tag);
    node.textContent = text;
    host.appendChild(node);
    return node;
  }
  function button(host, text, onClick) {
    const node = label(host,text,'button');
    node.type = 'button';
    node.className = 'outline';
    node.addEventListener('click',onClick);
    return node;
  }

  function selectThread(id, peer, name) {
    if (page !== 'messages' || !bridge()) return;
    selected = {id,peer};
    el('direct-peer').textContent = name;
    el('direct-feed').replaceChildren();
    label(el('direct-feed'),'Mesajlar yükleniyor…');
    el('direct-conversation').hidden = false;
    bridge().openThread(id);
  }

  async function discover(uid = '') {
    const host = el('directory-results');
    const current = ++revision;
    host.replaceChildren();
    label(host,'Üyeler yükleniyor…');
    try {
      const result = await request('discover',{uid});
      if (current !== revision || page !== 'home') return;
      host.replaceChildren();
      if (!result.profiles.length) label(host,'Gösterilecek üye yok.');
      result.profiles.forEach(profile => {
        const card = document.createElement('article');
        card.className = 'directory-card';
        const avatar = label(card,profile.avatar || '👤','div');
        avatar.className = 'directory-portrait';
        avatar.setAttribute('aria-hidden','true');
        label(card,profile.displayName,'h3');
        const identity = label(card,String(profile.country).toUpperCase()+' · ID: '+(profile.publicId || 'hazırlanıyor'));
        identity.className = 'directory-identity';
        if (profile.bio) label(card,profile.bio);
        button(card,'Mesaj yaz',async event => {
          const control = event.currentTarget;
          if (control.disabled) return;
          control.disabled = true;
          try {
            const result = await request('directThread',{uid:profile.uid});
            if (page !== 'home' || current !== revision) return;
            window.VOXLIVEUI.navigate('messages');
            selectThread(result.threadId,profile.uid,profile.displayName);
          } catch (error) { window.VOXLIVEUI.feedback(error.message); }
          finally { control.disabled = false; }
        });
        host.appendChild(card);
      });
    } catch (error) {
      if (current !== revision || page !== 'home') return;
      host.replaceChildren();
      label(host,error.message);
    }
  }

  async function moments() {
    const host = el('moment-results');
    try {
      const result = await request('moments');
      if (page !== 'home') return;
      host.replaceChildren();
      if (!result.moments.length) label(host,'Henüz paylaşım yok.');
      result.moments.forEach(moment => {
        const card = document.createElement('article');
        card.className = 'directory-card';
        label(card,moment.displayName,'h3');
        label(card,moment.text);
        if (moment.mine) button(card,'Paylaşımı sil',async event => {
          const control = event.currentTarget;
          control.disabled = true;
          try {
            await request('deleteMoment',{id:moment.id});
            await moments();
          } catch (error) { window.VOXLIVEUI.feedback(error.message); }
          finally { control.disabled = false; }
        });
        host.appendChild(card);
      });
    } catch (error) {
      if (page !== 'home') return;
      host.replaceChildren();
      label(host,error.message);
    }
  }
  el('moment-form').addEventListener('submit',async event => {
    event.preventDefault();
    const input = el('moment-text'), control = el('moment-submit');
    if (control.disabled) return;
    control.disabled = true;
    try {
      await request('postMoment',{text:input.value});
      input.value = '';
      await moments();
    } catch (error) { window.VOXLIVEUI.feedback(error.message); }
    finally { control.disabled = false; }
  });

  window.voxliveCommunityUpdate = (event,id,data) => {
    if (event === 'reply') {
      const job = pending.get(id);
      if (!job) return;
      clearTimeout(job.timeout);
      pending.delete(id);
      if (typeof data.message === 'string') job.reject(new Error(data.message));
      else job.resolve(data);
      return;
    }
    if (page !== 'messages' || !window.VOXLIVEUI.isAuthenticated()) return;
    if (event === 'threads') {
      const host = el('direct-threads');
      host.replaceChildren();
      if (!data.items.length) label(host,'Henüz özel sohbet yok.');
      data.items.forEach(item => {
        const name = item.name || 'Üye';
        const row = button(host,'',() => selectThread(item.id,item.peer,name));
        row.classList.add('direct-thread');
        const avatar = label(row,Array.from(name.trim())[0]?.toLocaleUpperCase('tr') || '?','span');
        avatar.className = 'direct-thread-avatar';
        avatar.setAttribute('aria-hidden','true');
        row.dataset.threadId = item.id;
        const heading = document.createElement('span');
        heading.className = 'direct-thread-heading';
        label(heading,name,'strong');
        label(heading,item.preview || '','small');
        row.appendChild(heading);
        const arrow = document.createElement('img');
        arrow.src = 'icons/chevron-right.svg';
        arrow.alt = '';
        arrow.className = 'ui-icon';
        row.appendChild(arrow);
      });
    } else if (event === 'thread-preview') {
      const row = Array.from(el('direct-threads').children).find(item => item.dataset.threadId === data.id);
      if (!row || typeof data.text !== 'string') return;
      const time = new Date(data.timeMs);
      const stamp = Number.isFinite(data.timeMs) ? ' · '+time.toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}) : '';
      row.querySelector('small').textContent = data.text + stamp;
    } else if (event === 'direct-messages' && selected?.id === data.id) {
      const host = el('direct-feed');
      host.replaceChildren();
      if (!data.items.length) label(host,'Henüz mesaj yok.');
      data.items.forEach(item => {
        label(host,item.text).className = item.mine ? 'direct-own' : 'direct-peer-message';
      });
      host.scrollTop = host.scrollHeight;
    } else if (event === 'threads-error') window.VOXLIVEUI.feedback(data.message);
  };

  window.VOXLIVECommunityUI = {
    request,
    async openConversation(uid,name) {
      const current=revision;
      const result=await request('directThread',{uid});
      if(current!==revision)return;
      window.VOXLIVEUI.navigate('messages');
      selectThread(result.threadId,uid,name);
    },
    setView(view) {
      if (page === view) return;
      if (page === 'messages') bridge()?.closeThreads();
      page = view;
      revision++;
      selected = null;
      if (view !== 'home') el('moment-results').replaceChildren();
      el('direct-conversation').hidden = true;
      el('direct-feed').replaceChildren();
      el('direct-threads').replaceChildren();
      el('direct-text').value = '';
      if (view === 'home' && bridge()) { discover(); moments(); }
      if(view==='profile') {
        el('profile-benefit-detail').hidden=true;
        if(bridge())loadAccountBalance();
      }
      if (view === 'messages' && bridge()) bridge().listThreads();
    }
  };

  async function loadAccountBalance(){
    const current=revision,control=el('refresh-account-balance');
    const balance=el('account-balance'),level=el('account-level');
    if(control.disabled)return;
    control.disabled=true;
    balance.textContent='Bakiye yükleniyor…';
    level.textContent='Üyelik seviyesi · —';
    try{
      const data=await request('wallet');
      if(revision!==current||page!=='profile')return;
      balance.textContent=data.balance.toLocaleString('tr')+' coin';
      if(data.level!==null)level.textContent='Üyelik seviyesi · '+data.level;
    }catch{
      if(revision===current)balance.textContent='Bakiye alınamadı. Tekrar dene.';
    }finally{control.disabled=false;}
  }

  el('refresh-account-balance').addEventListener('click',loadAccountBalance);
  document.querySelectorAll('[data-benefit]').forEach(function(control){
    control.addEventListener('click',async ()=>{
      const current=revision,requested=++benefitRevision;
      const host=el('profile-benefit-detail');
      const kind=control.getAttribute('data-benefit');
      host.hidden=false;
      host.replaceChildren();
      label(host,control.textContent.trim(),'h2');
      const status=label(host,'Paketler yükleniyor…');
      try{
        const data=await request('membershipCatalog',{kind});
        if(page!=='profile'||revision!==current||requested!==benefitRevision)return;
        status.textContent=data.items.length?'Satın alma henüz açık değil.':'Yayımlanmış paket yok.';
        for(const item of data.items){
          const article=document.createElement('article');
          label(article,item.name,'h3');
          if(item.description)label(article,item.description);
          const terms=[item.durationDays>0?item.durationDays+' gün':'',item.amount>0?item.amount.toLocaleString('tr')+' coin':''].filter(Boolean);
          if(terms.length)label(article,terms.join(' · '));
          host.appendChild(article);
        }
      }catch{
        if(revision===current&&requested===benefitRevision)status.textContent='Paketler alınamadı. Tekrar dene.';
      }
    });
  });

  el('registration-form').addEventListener('submit',async event => {
    event.preventDefault();
    const control = el('registration-submit');
    if (control.disabled) return;
    control.disabled = true;
    const status = el('registration-status');
    status.textContent = 'Kaydediliyor…';
    try {
      await request('register',{
        name:el('registration-name').value,
        birth:el('registration-birth').value,
        country:el('registration-country').value,
        discoverable:el('registration-discovery').checked
      });
      el('registration-birth').value = '';
      status.textContent = 'Kayıt tamamlandı.';
    } catch (error) { status.textContent = error.message; }
    finally { control.disabled = false; }
  });
  el('registration-signout').addEventListener('click',() => {
    el('registration-birth').value = '';
    window.VOXLIVEAuth?.signOut();
  });
  el('directory-search').addEventListener('submit',event => {
    event.preventDefault();
    discover(el('directory-id').value.trim());
  });
  for (const [id,visible] of [['discovery-on',true],['discovery-off',false]]) {
    el(id).addEventListener('click',async () => {
      try {
        await request('visibility',{visible});
        window.VOXLIVEUI.feedback(visible ? 'Profilin keşfe açıldı.' : 'Profilin keşiften gizlendi.');
      } catch (error) { window.VOXLIVEUI.feedback(error.message); }
    });
  }
  el('direct-form').addEventListener('submit',event => {
    event.preventDefault();
    const input = el('direct-text');
    if (selected && bridge() && input.value.trim()) {
      bridge().sendDirect(input.value);
      input.value = '';
    }
  });
  for (const [id,blocked] of [['direct-block',true],['direct-unblock',false]]) {
    el(id).addEventListener('click',async () => {
      if (!selected) return;
      try {
        await request('blockDirect',{uid:selected.peer,blocked});
        window.VOXLIVEUI.feedback(blocked ? 'Yeni mesajlar engellendi.' : 'Mesaj engeli kaldırıldı.');
      } catch (error) { window.VOXLIVEUI.feedback(error.message); }
    });
  }
})(window, document);
