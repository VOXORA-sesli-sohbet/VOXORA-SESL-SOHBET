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

  function transactionId() {
    const bytes=crypto.getRandomValues(new Uint8Array(16));
    bytes[6]=(bytes[6]&15)|64;
    bytes[8]=(bytes[8]&63)|128;
    const hex=Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('');
    return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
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
        const identity = label(card,String(profile.country).toUpperCase()+' · '+ (profile.publicId || profile.uid));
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
    request,transactionId,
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
        el('partner-center').open=false;
        el('partner-applications').replaceChildren();
        el('mobile-dealer-list').replaceChildren();
        dealerId=null;
        el('mobile-dealer-transfer').hidden=true;
        el('mobile-dealer-transfer').reset();
        el('mobile-dealer-status').textContent='';
        el('mobile-partner-application').reset();
        el('mobile-partner-contact-field').hidden=true;
        el('mobile-partner-contact').required=false;
        el('mobile-partner-status').textContent='';
        el('wallet-history').open=false;
        el('wallet-history-list').replaceChildren();
        if(bridge()){
          loadAccountBalance();
          loadPublicId();
        }
      }
      if (view === 'messages' && bridge()) bridge().listThreads();
    }
  };

  async function loadPublicId(){
    const current=revision,identity=el('profile-id-preview');
    if(!window.VOXLIVEUI.isAuthenticated())return;
    identity.textContent='Yükleniyor…';
    try{
      const result=await request('publicId');
      if(revision!==current||page!=='profile')return;
      const publicId=String(result.publicId||'');
      if(!/^[1-9][0-9]{7}$/.test(publicId))throw new Error('VOXLIVE ID alınamadı.');
      identity.textContent=publicId;
      identity.setAttribute('aria-label','VOXLIVE ID '+publicId);
    }catch(error){
      if(revision===current&&page==='profile')identity.textContent='Yüklenemedi';
    }
  }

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
      balance.textContent=data.balance.toLocaleString('tr')+' coin · '+(data.diamonds??0).toLocaleString('tr')+' elmas';
      if(data.level!==null)level.textContent='Üyelik seviyesi · '+data.level;
    }catch{
      if(revision===current)balance.textContent='Bakiye alınamadı. Tekrar dene.';
    }finally{control.disabled=false;}
  }

  let dealerId=null,dealerMovement;
  const partnerNames={publisher:'Yayıncı',agency:'Ajans',dealer:'Coin bayisi'};
  const partnerStages={new:'Alındı',contacted:'İletişime geçildi',review:'İncelemede',approved:'Onaylandı',declined:'Reddedildi'};
  async function loadPartners(){
    const current=revision;
    const applications=el('partner-applications'),dealers=el('mobile-dealer-list');
    try{
      const [entries,data]=await Promise.all([request('partnerApplications'),request('publicDealers')]);
      if(current!==revision||page!=='profile')return;
      applications.replaceChildren();
      dealers.replaceChildren();
      if(!entries.items.length)label(applications,'Henüz başvurun yok.');
      entries.items.forEach(item=>label(applications,
        [partnerNames[item.kind],item.name,partnerStages[item.stage],item.agencyId?'Ajans ID '+item.agencyId:''].filter(Boolean).join(' · ')));
      if(!data.dealers.length)label(dealers,data.enabled?'Onaylı bayi bulunamadı.':'Bayi sistemi şu anda kapalı.');
      data.dealers.forEach(dealer=>label(dealers,dealer.name+' · WhatsApp +'+dealer.contact+' · '+dealer.id));
      const approved=entries.items.find(item=>item.kind==='dealer'&&item.stage==='approved');
      dealerId=data.enabled&&approved?approved.id:null;
      const form=el('mobile-dealer-transfer');
      form.hidden=!dealerId;
      if(dealerId){
        const buyingFrom=dealerId;
        const stock=await request('dealerStock',{dealerId:buyingFrom});
        if(current===revision&&buyingFrom===dealerId)el('mobile-dealer-stock').textContent=stock.balance.toLocaleString('tr')+' coin';
      }
    }catch(error){
      if(current===revision)el('mobile-partner-status').textContent=error.message;
    }
  }
  el('mobile-dealer-transfer').addEventListener('submit',async event=>{
    event.preventDefault();
    const form=event.currentTarget,button=form.querySelector('button'),status=el('mobile-dealer-status');
    if(!dealerId||button.disabled)return;
    const current=revision,selected=dealerId,buyer=el('mobile-dealer-buyer').value.trim();
    const amount=el('mobile-dealer-amount').valueAsNumber,reason=el('mobile-dealer-note').value.trim();
    if(!window.confirm(buyer+' hesabına '+amount.toLocaleString('tr')+' coin gönderilsin mi?'))return;
    const key=JSON.stringify([selected,buyer,amount,reason]);
    if(dealerMovement?.key!==key)dealerMovement={key,id:transactionId()};
    button.disabled=true;
    try{
      const result=await request('dealerTransfer',{id:dealerMovement.id,dealerId:selected,buyer,amount,reason});
      dealerMovement=undefined;
      if(current!==revision||selected!==dealerId)return;
      form.reset();
      el('mobile-dealer-stock').textContent=result.balance.toLocaleString('tr')+' coin';
      status.textContent='Coin aktarıldı.';
    }catch(error){
      if(current===revision)status.textContent=error.message;
    }finally{button.disabled=false;}
  });
  el('partner-center').addEventListener('toggle',event=>{if(event.currentTarget.open)void loadPartners();});
  el('mobile-partner-kind').addEventListener('change',event=>{
    const isDealer=event.currentTarget.value==='dealer';
    el('mobile-partner-contact-field').hidden=!isDealer;
    el('mobile-partner-contact').required=isDealer;
  });
  el('mobile-partner-application').addEventListener('submit',async event=>{
    event.preventDefault();
    const current=revision,button=event.currentTarget.querySelector('button'),status=el('mobile-partner-status');
    if(button.disabled)return;
    button.disabled=true;
    try{
      const result=await request('partnerApply',{kind:el('mobile-partner-kind').value,name:el('mobile-partner-name').value,
        note:el('mobile-partner-note').value,contact:el('mobile-partner-contact').value});
      if(current!==revision)return;
      status.textContent='Başvuru · '+partnerStages[result.stage];
      await loadPartners();
    }catch(error){
      if(current===revision)status.textContent=error.message;
    }finally{button.disabled=false;}
  });

  el('refresh-account-balance').addEventListener('click',loadAccountBalance);
  el('wallet-history').addEventListener('toggle',async event=>{
    if(!event.currentTarget.open)return;
    const current=revision,host=el('wallet-history-list');
    host.replaceChildren();
    label(host,'İşlemler yükleniyor…');
    try{
      const data=await request('walletHistory');
      if(revision!==current||page!=='profile')return;
      const items=[...(data.coins||[]).map(item=>({...item,unit:'coin'})),
        ...(data.diamonds||[]).map(item=>({...item,unit:'elmas'}))];
      items.sort((a,b)=>(b.time??0)-(a.time??0));
      host.replaceChildren();
      if(!items.length)label(host,'Henüz işlem yok.');
      items.forEach(item=>{
        const amount=(item.amount>0?'+':'')+item.amount.toLocaleString('tr')+' '+item.unit;
        const name=item.name||'Coin yüklemesi';
        const date=item.time?new Date(item.time).toLocaleString('tr-TR'):'';
        label(host,[name,amount,date].filter(Boolean).join(' · '));
      });
    }catch(error){
      if(revision===current)host.textContent=error.message;
    }
  });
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
        const paid=data.recharge??0;
        const tier=data.activeTier??0;
        status.textContent=data.items.length?'Bayi yüklemelerin '+paid.toLocaleString('tr')+' coin · '+(tier?'Seviye '+tier:'Henüz seviye açılmadı'):'Yayımlanmış seviye yok.';
        for(const item of data.items){
          const article=document.createElement('article');
          label(article,item.name,'h3');
          if(item.description)label(article,item.description);
          const terms=item.tier>0?['Seviye '+item.tier,item.amount.toLocaleString('tr')+' coin yükleme eşiği']:['Katalog önizlemesi'];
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
