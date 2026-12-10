(function(window, document) {
  'use strict';
  const el = id => document.getElementById(id);
  const bridge = () => window.VOXLIVECommunity;
  const pending = new Map();
  let sequence = 0, page = '', revision = 0, selected = null, benefitRevision=0;

  function request(action, fields = {}) {
    const native = bridge();
    if (!native) return Promise.reject(new Error('Bu işlem Android uygulamasında kullanılabilir.'));
    return new Promise((resolve,reject) => {
      const id = ++sequence;
      const timeout = setTimeout(() => {
        pending.delete(id);
        reject(new Error('Sunucu yanıt vermedi. Tekrar dene.'));
      },25000);
      pending.set(id,{resolve,reject,timeout});
      native.request(id,JSON.stringify({action,...fields}));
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

  const eventLabels={scheduled:'Planlandı',active:'Aktif',paused:'Pasif',finished:'Bitmiş'};
  const eventWhen=value=>new Date(value).toLocaleString('tr-TR');

  function eventImage(host,url){
    if(typeof url!=='string'||!url.startsWith('https://'))return;
    const image=document.createElement('img');
    image.src=url;
    image.alt='';
    image.referrerPolicy='no-referrer';
    image.loading='lazy';
    host.append(image);
  }

  function eventButton(title,run){
    const button=document.createElement('button');
    button.type='button';
    button.className='outline';
    button.textContent=title;
    button.addEventListener('click',run);
    return button;
  }

  let eventDetailRequest=0;
  async function openEvent(id){
    if(page!=='gift-events')window.VOXLIVEUI.navigate('gift-events');
    const current=revision,detail=++eventDetailRequest;
    const host=el('gift-event-detail');
    host.hidden=false;
    host.replaceChildren();
    label(host,'Etkinlik yükleniyor…');
    try{
      const {item,ranking}=await request('giftEvents',{id});
      if(current!==revision||detail!==eventDetailRequest)return;
      host.replaceChildren();
      eventImage(host,item.imageUrl);
      label(host,item.name,'h2');
      label(host,eventLabels[item.status]+' · '+eventWhen(item.startsAt)+' – '+eventWhen(item.endsAt));
      if(item.description)label(host,item.description);
      if(item.rewards?.length){
        label(host,'Ödüller','h3');
        item.rewards.forEach((reward,index)=>label(host,(index+1)+'. sıra · '+reward));
      }
      const rows=document.createElement('ol');
      const heading=label(host,'TOP 3','h3');
      function showScores(count){
        heading.textContent='TOP '+count;
        rows.replaceChildren();
        for(const row of ranking.slice(0,count))label(rows,row.name+' · '+row.points.toLocaleString('tr')+' puan','li');
        if(!ranking.length)label(rows,'Henüz puan yok.','li');
      }
      host.append(eventButton('TOP 3',()=>showScores(3)),eventButton('TOP 10',()=>showScores(10)),
        eventButton('Yenile',()=>openEvent(id)),rows);
      showScores(3);
      host.scrollIntoView({block:'start'});
    }catch(error){
      if(current===revision&&detail===eventDetailRequest)host.textContent=error.message;
    }
  }

  async function loadEvents(view){
    const current=revision;
    const host=el(view==='home'?'gift-event-banner':'gift-events-list');
    host.replaceChildren();
    if(view==='home')host.hidden=true;
    else label(host,'Etkinlikler yükleniyor…');
    try{
      const {items}=await request('giftEvents');
      if(current!==revision)return;
      host.replaceChildren();
      if(view==='home'){
        const event=items.find(item=>item.status==='active')||items.find(item=>item.status==='scheduled');
        if(!event)return;
        const banner=eventButton(event.name,()=>openEvent(event.id));
        eventImage(banner,event.imageUrl);
        host.append(banner);
        host.hidden=false;
        return;
      }
      if(!items.length)label(host,'Yayımlanmış etkinlik yok.');
      for(const event of items){
        host.append(eventButton(event.name+' · '+eventLabels[event.status],()=>openEvent(event.id)));
      }
    }catch(error){
      if(current===revision&&view!=='home')host.textContent=error.message;
    }
  }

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
      if (page === 'wallet') {
        el('wallet-history').open=false;
        el('wallet-history-list').replaceChildren();
        el('wallet-coins').textContent=el('wallet-diamonds').textContent='—';
      }
      page = view;
      revision++;
      selected = null;
      if (view !== 'home') el('moment-results').replaceChildren();
      el('direct-conversation').hidden = true;
      el('direct-feed').replaceChildren();
      el('direct-threads').replaceChildren();
      el('direct-text').value = '';
      if (view === 'home' && bridge()) { discover(); moments(); loadEvents(view); }
      if(view==='gift-events'&&bridge()){
        el('gift-event-detail').hidden=true;
        el('gift-event-detail').replaceChildren();
        loadEvents(view);
      }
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
      }
      if(view==='profile'||view==='wallet'){
        if(bridge())loadAccountBalance();
        if(view==='wallet')el('wallet-history').open=true;
      }
      if (view === 'messages' && bridge()) bridge().listThreads();
    }
  };

  async function loadAccountBalance(){
    const current=revision,control=el('refresh-account-balance');
    const balance=el('account-balance'),level=el('account-level');
    control.disabled=true;
    el('wallet-coins').textContent=el('wallet-diamonds').textContent='—';
    balance.textContent='Bakiye yükleniyor…';
    el('account-badges').replaceChildren();
    level.textContent='Üyelik seviyesi · —';
    try{
      const data=await request('wallet');
      if(revision!==current)return;
      el('wallet-coins').textContent=(data.balance??0).toLocaleString('tr-TR');
      el('wallet-diamonds').textContent=(data.diamonds??0).toLocaleString('tr-TR');
      balance.textContent='';
      if(page==='profile'){
        const badges=el('account-badges');
        label(badges,'Karizma · '+(data.charisma??0).toLocaleString('tr'));
        for(const badge of data.badges||[]){
          const entry=label(badges,badge.name,'span');
          eventImage(entry,badge.imageUrl);
        }
      }
      if(data.level!==null)level.textContent='Üyelik seviyesi · '+data.level;
    }catch{
      if(revision===current)balance.textContent='Bakiye alınamadı. Tekrar dene.';
    }finally{if(revision===current)control.disabled=false;}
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
      if(revision!==current||page!=='wallet')return;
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
