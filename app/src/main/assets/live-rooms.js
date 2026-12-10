/* VOXLIVE Firebase public text rooms. Only the native Android bridge can
   access Firestore; this file never handles Firebase credentials or ID tokens. */
(function (window, document) {
  'use strict';
  var onlineRooms = [];
  var activeRoomId = null;
  var shownGifts=new Set();
  var pendingText = '';
  var voiceConnected = false, microphoneOn = false;
  var voiceParticipants = [];
  var cameraOn = false, backgroundOn = false;
  var currentRoom = null;
  var blockedMembers = new Set();
  var lastMessages = [];
  var visibleRoomIds = [];
  var presence = null;
  var presenceCards = new Map();
  var presenceBadges = new WeakMap();
  var view = '';
  var refreshTimer;
  var expiryTimer;
  var roomSort='new';
  var currentModerator=false;
  var minimized=false;
  var counterTimer=null,counterEndsAt=0;
  var roomEffects={entry:true,gift:true};
  try{
    var savedEffects=JSON.parse(localStorage.getItem('voxliveRoomEffects')||'{}');
    roomEffects.entry=savedEffects.entry!==false;
    roomEffects.gift=savedEffects.gift!==false;
  }catch(_){}
  var presenceViews=['home','rooms','broadcast'];

  function refreshPresence() {
    var native = voiceBridge();
    if (presenceViews.includes(view) && !document.hidden && visibleRoomIds.length &&
        native && typeof native.loadPresence === 'function') {
      native.loadPresence(JSON.stringify(visibleRoomIds));
    }
  }

  function setView(page) {
    if (view === page) return;
    view = page;
    var cameraBridge=window.VOXLIVEVoice;
    if(cameraBridge?.setVideoStageVisible) cameraBridge.setVideoStageVisible(page==='live-room');
    document.body.classList.toggle('in-broadcast-stage',page==='live-room'&&currentRoom?.mediaMode==='broadcast');
    el('minimized-room').hidden=!minimized||!activeRoomId||page==='live-room'||!accountUid();
    clearInterval(refreshTimer);
    if (presenceViews.includes(view)) {
      render();
      refreshPresence();
      refreshTimer = setInterval(refreshPresence, 30000);
    }
  }

  function renderPresence(roomId, summary) {
    (presenceCards.get(roomId)||[]).forEach(function(host){ renderPresenceCard(host,summary); });
  }
  function renderPresenceCard(host, summary) {
    var live=presenceBadges.get(host);
    if(live)live.hidden=summary?.videoLive!==true;
    host.replaceChildren();
    if (!summary || !Number.isInteger(summary.listeners) || summary.listeners < 0) {
      host.textContent = presence === null ? 'Dinleyici sayısı yükleniyor…' : 'Dinleyici sayısı alınamadı';
      return;
    }
    host.textContent = '';
    var count = document.createElement('span');
    count.textContent = summary.listeners + ' dinleyici';
    host.appendChild(count);
    if (Array.isArray(summary.speakers) && summary.speakers.length) {
      var avatars = document.createElement('span');
      avatars.className = 'live-room-avatars';
      avatars.setAttribute('aria-label', 'Konuşmacı avatarları');
      summary.speakers.slice(0,4).forEach(function(initial) {
        var avatar = document.createElement('span');
        avatar.textContent = String(initial).slice(0,3);
        avatars.appendChild(avatar);
      });
      host.appendChild(avatars);
    }
  }

  function voiceBridge() {
    return accountUid() && window.VOXLIVEVoice &&
      typeof window.VOXLIVEVoice.join === 'function' ? window.VOXLIVEVoice : null;
  }
  function stageFeedback(message) {
    el('voice-status').textContent = message;
  }
  function renderVoiceSeats() {
    var host=el('voice-seats');
    host.replaceChildren();
    // Listening to a voice room is not the same as taking a microphone seat.
    var capacity = currentRoom && [2,4,8,10,12,16].includes(currentRoom.capacity) ? currentRoom.capacity : 8;
    var speakers=voiceConnected?voiceParticipants.filter(function(person){
      return person && person.hasSeat;
    }).slice(0,capacity):[];
    var listeners = el('voice-listeners');
    listeners.replaceChildren();
    voiceParticipants.filter(function(person) { return !person.hasSeat; }).forEach(function(person) {
      var item = document.createElement('li');
      item.textContent = person.isSelf ? 'Sen' : blockedMembers.has(person.uid) ? 'Engelli üye' : person.name || 'Üye';
      listeners.appendChild(item);
    });
    if (!listeners.children.length) {
      var empty = document.createElement('li');
      empty.textContent = voiceConnected ? 'Henüz dinleyici yok' : 'Sese katılınca görünür';
      listeners.appendChild(empty);
    }
    var self = voiceParticipants.find(function(person) { return person.isSelf; });
    el('stage-role').textContent = voiceConnected
      ? (self && self.hasSeat ? 'Konuşmacı' : 'Dinleyici') : 'Sese bağlı değilsin';
    var owner=voiceConnected && currentRoom && voiceParticipants.find(function(person){
      return person.uid===currentRoom.createdBy && !blockedMembers.has(person.uid);
    });
    el('stage-host-spotlight').hidden=!owner;
    if(owner){
      var ownerName=owner.isSelf?'Sen':String(owner.name||'Üye');
      el('stage-host-title').textContent=ownerName;
      el('stage-host-avatar').textContent=ownerName.trim().charAt(0).toLocaleUpperCase('tr');
    }
    var count=speakers.length;
    el('voice-seat-summary').textContent=count+' / '+capacity;
    for(var i=0;i<capacity;i++){
      var person=speakers[i]||null;
      var blocked=person && blockedMembers.has(person.uid);
      var seat=document.createElement('button');
      seat.type='button';
      seat.className='stage-seat'+(person?' is-occupied':'')+
        (person&&person.isSelf?' is-self':'')+(person&&person.speaking&&!blocked?' is-speaking':'');
      var avatar=document.createElement('span');
      avatar.className='stage-seat-avatar';
      avatar.textContent=blocked?'×':person?(person.isSelf?'👤':String(person.name||'?').trim().charAt(0).toUpperCase()):'+';
      var no=document.createElement('span');no.className='stage-seat-number';no.textContent=String(i+1);
      avatar.appendChild(no);
      var name=document.createElement('span');
      name.className='stage-seat-name';
      name.textContent=blocked?'Engelli üye':person?(person.isSelf?'Sen':String(person.name||'Katılımcı').slice(0,16)):'Boş koltuk';
      seat.appendChild(avatar);seat.appendChild(name);
      seat.setAttribute('aria-label', person
        ? name.textContent + (person.micOn ? ', mikrofon açık' : ', mikrofon kapalı')
        : 'Boş koltuk, konuşma seçeneklerini aç');
      (function(user){
        seat.addEventListener('click',function(){
          // The selected room policy decides whether to request approval.
          if(!user&&window.VOXLIVEMicMode&&typeof window.VOXLIVEMicMode.takeSeat==='function')
            return window.VOXLIVEMicMode.takeSeat();
          if(!voiceConnected){
            if(!activeRoomId)return stageFeedback('Önce odaya giriş yap.');
            var native=voiceBridge();
            if(native) {stageFeedback('Ses kanalına bağlanılıyor…');native.join(activeRoomId);}
            else stageFeedback('Sesli sohbet için Android uygulamasını kullan.');
          }else if(user) openStageDialog('person',user);
          else stageFeedback('Açık mikrofon koltukları, katılan gerçek üyelerle dolar.');
        });
      })(person);
      host.appendChild(seat);
    }
  }
  function memberAction(host, title, action) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'stage-request-decision';
    button.textContent = title;
    button.addEventListener('click', action);
    host.appendChild(button);
  }
  function renderMemberDialog(selected) {
    var host = el('stage-overlay-content');
    host.replaceChildren();
    if (!voiceParticipants.length) noRooms(host, 'Ses kanalına henüz katılım yok.');
    (selected?[selected]:voiceParticipants).forEach(function(person) {
      var row = document.createElement('div');
      row.className = 'stage-request-item';
      var label = document.createElement('p');
      var blocked = blockedMembers.has(person.uid);
      label.textContent = (person.isSelf ? 'Sen' : person.name || 'Üye') +
        (blocked ? ' · Engellendi' : person.hasSeat
          ? (person.micOn ? ' · Konuşmacı, mikrofon açık' : ' · Konuşmacı, mikrofon kapalı') : ' · Dinleyici');
      row.appendChild(label);
      if (person.isSelf && person.hasSeat) {
        memberAction(row, 'Koltuktan kalk', function() {
          var native = voiceBridge();
          if (native) native.leaveSeat();
          closeStageDialog();
        });
      } else if (!person.isSelf && person.uid) {
        memberAction(row, blocked ? 'Engeli kaldır' : 'Engelle', function() {
          var native = bridge();
          if (native) native.setMemberBlocked(person.uid, !blocked);
        });
        memberAction(row, 'Üyeyi şikâyet et', function() {
          var native = bridge();
          if (native && activeRoomId) native.reportMember(activeRoomId, person.uid);
          closeStageDialog();
        });
        if(selected&&window.VOXLIVECommunityUI){
          if(!blocked)memberAction(row,'Hediye gönder',function(){openStageDialog('gifts',person);});
          memberAction(row,'Mesaj yaz',async function(){
            try{
              await window.VOXLIVECommunityUI.openConversation(person.uid,person.name);
              closeStageDialog();
            }catch(error){stageFeedback(error.message);}
          });
        }
        if (currentRoom && currentRoom.createdBy === accountUid()
            && currentRoom.micMode !== 'free' && person.hasSeat) {
          memberAction(row, 'Konuşma iznini kaldır', function() {
            var native = bridge();
            if (native && activeRoomId) native.decideMic(activeRoomId, person.uid, false);
            closeStageDialog();
          });
        }
      }
      host.appendChild(row);
    });
  }
  var dialogTrigger = null;
  var pkTimer;
  function closeStageDialog() {
    clearTimeout(pkTimer);
    el('stage-overlay').hidden = true;
    if (dialogTrigger && dialogTrigger.isConnected) dialogTrigger.focus();
    dialogTrigger = null;
  }
  var giftSending=false;
  var pendingGiftIds=new Map();
  function renderGiftPreview(selected) {
    var host=el('stage-overlay-content');
    host.replaceChildren();
    var roomId=activeRoomId,sender=accountUid();
    var receiverLabel=document.createElement('div');
    receiverLabel.className='gift-recipient';
    receiverLabel.setAttribute('role','group');
    receiverLabel.setAttribute('aria-label','Hediye alıcısı');
    var recipients=voiceParticipants.filter(function(person){
      return voiceConnected&&person.uid&&!person.isSelf&&!blockedMembers.has(person.uid);
    });
    var recipient=recipients.find(function(person){return person.uid===selected?.uid;})||recipients[0];
    receiverLabel.hidden=!recipient;
    recipients.forEach(function(person){
      var option=document.createElement('button');
      option.type='button';
      option.className='gift-recipient-option';
      option.setAttribute('aria-pressed',String(person===recipient));
      var name=person.name||'Üye';
      var avatar=document.createElement('span');
      avatar.textContent=name.slice(0,1).toLocaleUpperCase('tr');
      avatar.setAttribute('aria-hidden','true');
      var caption=document.createElement('small');
      caption.textContent=name;
      option.append(avatar,caption);
      option.addEventListener('click',function(){
        recipient=person;
        Array.from(receiverLabel.children).forEach(function(item){
          item.setAttribute('aria-pressed',String(item===option));
        });
        updateTotal();
      });
      receiverLabel.append(option);
    });
    var controls=document.createElement('div');
    controls.className='stage-gift-filters';
    controls.setAttribute('aria-label','Hediye kategorileri');
    var grid=document.createElement('div');
    grid.className='stage-gift-preview';
    var notice=document.createElement('p');
    notice.className='gift-preview-note';
    notice.setAttribute('role','status');
    notice.textContent='Hediye kataloğu yükleniyor…';
    var quantityLabel=document.createElement('label');
    quantityLabel.textContent='Adet ';
    var quantity=document.createElement('input');
    quantity.type='number';quantity.min=1;quantity.max=99;quantity.step=1;quantity.value=1;
    quantityLabel.append(quantity);
    quantityLabel.hidden=!recipient;
    host.append(receiverLabel,controls,grid,notice);
    var footer=document.createElement('div');
    footer.className='gift-sheet-footer';
    var balance=document.createElement('span');
    balance.textContent='Bakiye yükleniyor…';
    var total=document.createElement('strong');
    var sendButton=document.createElement('button');
    sendButton.type='button';
    sendButton.className='gift-sheet-send';
    sendButton.textContent='Gönder';
    sendButton.disabled=true;
    footer.append(balance,quantityLabel,total,sendButton);
    host.append(footer);
    var chosen=null,walletBalance=null;

    function updateTotal(){
      var valid=quantity.checkValidity()&&quantity.value;
      total.textContent=chosen&&valid?(chosen.amount*quantity.valueAsNumber).toLocaleString('tr')+' coin':'Hediye seç';
      sendButton.disabled=giftSending||!chosen||!valid||!recipient;
    }
    sendButton.addEventListener('click',function(){if(chosen)void send(chosen,sendButton);});
    quantity.addEventListener('input',updateTotal);

    function current(){return host.contains(grid)&&!el('stage-overlay').hidden&&activeRoomId===roomId&&accountUid()===sender;}
    async function send(gift,button){
      var target=recipient?.uid;
      if(giftSending||!current()||!target||!voiceConnected)return;
      if(!quantity.checkValidity()||!quantity.value){notice.textContent='1 ile 99 arasında adet gir.';return;}
      var count=quantity.valueAsNumber;
      var coins=gift.amount*count,diamonds=gift.diamondReward*count;
      if(walletBalance!==null&&coins>walletBalance){notice.textContent='Coin bakiyen yetersiz.';return;}
      var key=[sender,roomId,target,gift.id,coins,diamonds,count].join(':');
      var id=pendingGiftIds.get(key)||window.VOXLIVECommunityUI.transactionId();
      pendingGiftIds.set(key,id);
      giftSending=true;
      button.disabled=true;
      notice.textContent='Hediye gönderiliyor…';
      try{
        var result=await window.VOXLIVECommunityUI.request('sendGift',{id,roomId,recipient:target,giftId:gift.id,coins,diamonds,quantity:count});
        pendingGiftIds.delete(key);
        if(current()){
          walletBalance=result.balance;
          balance.textContent=walletBalance.toLocaleString('tr')+' coin';
          closeStageDialog();
          stageFeedback(count+' × '+gift.name+' gönderildi.');
        }
      }catch(error){
        if(current())notice.textContent=error.message;
      }finally{
        giftSending=false;
        updateTotal();
      }
    }

    function showGroup(group) {
      if(chosen&&!group.items.includes(chosen))chosen=null;
      updateTotal();
      Array.from(controls.children).forEach(function(button){
        button.setAttribute('aria-pressed',String(button.textContent===group.name));
      });
      grid.replaceChildren();
      group.items.forEach(function(gift){
        var card=document.createElement('button');
        card.type='button';
        card.className='stage-gift-item';
        card.setAttribute('aria-pressed',String(chosen===gift));
        card.disabled=gift.amount<=0||gift.diamondReward<=0;
        card.addEventListener('click',function(){
          chosen=gift;
          Array.from(grid.children).forEach(function(item){item.setAttribute('aria-pressed',String(item===card));});
          updateTotal();
        });
        var picture=document.createElement('img');
        picture.referrerPolicy='no-referrer';
        if(typeof gift.imageUrl==='string'&&gift.imageUrl.startsWith('https://'))picture.src=gift.imageUrl;
        else picture.hidden=true;
        picture.alt='';
        picture.width=52;picture.height=52;
        var name=document.createElement('strong');
        name.textContent=gift.name;
        var cost=document.createElement('small');
        cost.textContent=gift.amount.toLocaleString('tr')+' coin';
        card.append(picture,name,cost);
        grid.appendChild(card);
      });
    }

    if(!window.VOXLIVECommunityUI){footer.hidden=true;notice.textContent='Hediye kataloğu alınamadı.';return;}
    window.VOXLIVECommunityUI.request('wallet').then(function(result){
      if(!current())return;
      if(walletBalance===null&&Number.isSafeInteger(result.balance)){
        walletBalance=result.balance;
        balance.textContent=walletBalance.toLocaleString('tr')+' coin';
      }
    }).catch(function(){if(current())balance.textContent='Bakiye alınamadı';});
    window.VOXLIVECommunityUI.request('giftCatalog').then(function(result){
      if(!current()||!Array.isArray(result.items))return;
      if(!result.items.length){notice.textContent='Yayımlanmış hediye yok.';return;}
      var categories={custom:'Özel',popular:'Popüler',luxury:'Lüks',vip:'VIP',event:'Etkinlik'};
      var groups=new Map();
      result.items.forEach(function(item){
        if(!Number.isSafeInteger(item.amount))return;
        var category=Object.hasOwn(categories,item.category)?item.category:'custom';
        if(!groups.has(category))groups.set(category,{name:categories[category],items:[]});
        groups.get(category).items.push(item);
      });
      var orderedGroups=Object.values(categories).map(function(name){return Array.from(groups.values()).find(function(group){return group.name===name;});}).filter(Boolean);
      orderedGroups.forEach(function(group){
        var button=document.createElement('button');
        button.type='button';
        button.textContent=group.name;
        button.addEventListener('click',function(){showGroup(group);});
        controls.appendChild(button);
      });
      if(orderedGroups.length)showGroup(orderedGroups[0]);
      notice.textContent=!recipient?'Hediye göndermek için ses kanalında başka bir üye olmalı.':
        result.items.some(function(item){return item.amount>0&&item.diamondReward>0;})?'':'Gönderime açık hediye yok.';
    }).catch(function(error){if(current())notice.textContent=error.message;});
  }

  function showRoomSettings(host) {
    var room=currentRoom;
    if(!room)return;
    var owner=room.createdBy===accountUid();
    if(owner){
      var form=document.createElement('form');
      form.className='stage-room-settings';
      function field(tag,title,value){
        var label=document.createElement('label');
        label.textContent=title;
        var input=document.createElement(tag);
        label.appendChild(input);form.appendChild(label);
        if(tag!=='select')input.value=value;
        return input;
      }
      function addOptions(select,options,value){
        options.forEach(function(pair){
          var option=document.createElement('option');
          option.value=pair[0];option.textContent=pair[1];select.appendChild(option);
        });
        select.value=String(value);
      }
      var name=field('input','Oda adı',room.name);name.required=true;name.minLength=2;name.maxLength=35;
      var announcement=field('textarea','Oda duyurusu',room.announcement||'');announcement.maxLength=200;
      var capacity=room.mediaMode==='call'?null:field('select','Mikrofon koltuğu sayısı (sonraki ses oturumunda)');
      if(capacity)addOptions(capacity,[4,8,10,12,16].map(function(n){return [n,String(n)];}),room.capacity||8);
      var cover=field('select','Oda kapağı');
      addOptions(cover,[['default','Varsayılan'],['night','Gece'],['chat','Sohbet'],['music','Müzik'],['game','Oyun']],room.cover||'default');
      var access=field('select','Odayı kilitle');
      addOptions(access,[['public','Herkese açık'],['locked','Şifreli oda']],room.access||'public');
      var password=field('input','Yeni oda şifresi (kilidi açmak için boş bırak)');
      password.type='password';password.minLength=8;password.maxLength=64;password.autocomplete='new-password';
      password.placeholder=room.access==='locked'?'Şifreyi değiştirmek için yeni şifre gir':'En az 8 karakter';
      var save=document.createElement('button');save.type='submit';save.className='primary';save.textContent='Kaydet';form.appendChild(save);
      form.addEventListener('submit',async function(event){
        event.preventDefault();
        if(save.disabled||!window.VOXLIVECommunityUI)return;
        save.disabled=true;
        try{
          var fields={roomId:room.id,name:name.value,announcement:announcement.value,cover:cover.value,access:access.value};
          if(capacity)fields.capacity=Number(capacity.value);
          if(password.value)fields.password=password.value;
          await window.VOXLIVECommunityUI.request('roomSettings',fields);
          if(activeRoomId===room.id){closeStageDialog();stageFeedback('Oda ayarları kaydedildi.');}
        }catch(error){noRooms(form,error.message);}
        finally{save.disabled=false;}
      });
      host.appendChild(form);
    }
    noRooms(host,room.access==='locked'?'Oda erişimi şifreli.':'Oda herkese açık.');
    memberAction(host,'Mikrofon modu ve yöneticiler',function(){el('stage-mic-settings').click();});
    memberAction(host,'Engellenen üyeler',function(){closeStageDialog();window.VOXLIVEUI.navigate('profile');el('blocked-members-title')?.scrollIntoView();});
  }

  function showRanking(host) {
    var direction='Gönderilen',period='Günlük';
    var content=document.createElement('p');
    var controls=document.createElement('div');
    controls.className='stage-gift-filters';
    [['Gönderilen','Alınan'],['Günlük','Haftalık']].forEach(function(values,index){
      values.forEach(function(value){
        memberAction(controls,value,function(){
          if(index===0)direction=value;else period=value;
          update();
        });
      });
    });
    function update(){
      Array.from(controls.children).forEach(function(button){
        button.setAttribute('aria-pressed',String([direction,period].includes(button.textContent)));
      });
      content.textContent=period+' '+direction.toLocaleLowerCase('tr')+' hediye sıralaması için henüz işlem yok.';
    }
    host.appendChild(controls);host.appendChild(content);update();
  }

  function renderPk(host){
    host.replaceChildren();
    var roomId=activeRoomId,owner=currentRoom&&currentRoom.createdBy===accountUid();
    var content=document.createElement('div');
    content.textContent='PK kaydı yükleniyor…';
    host.appendChild(content);
    var request=window.VOXLIVECommunityUI?.request;
    if(!request){content.textContent='PK servisine ulaşılamadı.';return;}
    function current(){return host.contains(content)&&activeRoomId===roomId&&!el('stage-overlay').hidden;}
    async function execute(action,fields){
      clearTimeout(pkTimer);
      try{await request(action,{roomId,...fields});}
      catch(error){if(current())content.textContent=error.message;return;}
      if(current())await load();
    }
    async function load(){
      if(!current())return;
      try{
        var result=await request('pkStatus',{roomId});
        if(!current())return;
        var match=result.match;
        content.replaceChildren();
        var running=match&&['pending','active'].includes(match.status);
        if(match){
          var line=document.createElement('p');
          line.textContent=match.fromTitle+' '+match.fromScore+' · '+match.toScore+' '+match.toTitle;
          content.appendChild(line);
          var state=document.createElement('p');
          var names={pending:'Davet bekliyor',active:'PK devam ediyor',declined:'Davet reddedildi',expired:'Davetin süresi doldu',ended:'Tur tamamlandı'};
          var winner=match.fromScore===match.toScore?'Berabere':(match.fromScore>match.toScore?match.fromTitle:match.toTitle)+' kazandı';
          state.textContent=names[match.status]+(running?' · '+Math.max(0,Math.ceil((match.deadline-Date.now())/1000))+' sn':match.status==='ended'?' · '+winner:'');
          content.appendChild(state);
          if(match.canDecide){
            memberAction(content,'Kabul et',function(){void execute('pkDecision',{id:match.id,accept:true});});
            memberAction(content,'Reddet',function(){void execute('pkDecision',{id:match.id,accept:false});});
          }
        }else noRooms(content,'Bu odada PK kaydı yok.');
        if(!running&&owner){
          var label=document.createElement('label');
          label.textContent='Rakip oda kodu ';
          var input=document.createElement('input');
          input.maxLength=20;
          label.appendChild(input);
          content.appendChild(label);
          memberAction(content,'PK daveti gönder',function(){void execute('pkChallenge',{target:input.value.trim()});});
        }
        if(running||!owner)pkTimer=setTimeout(load,10000);
        memberAction(content,'Yenile',function(){clearTimeout(pkTimer);void load();});
      }catch(error){if(current())content.textContent=error.message;}
    }
    void load();
  }

  function postRoomNotice(text){
    var native=bridge();
    if(!native||!activeRoomId)return stageFeedback('Önce odaya katıl.');
    native.sendMessage(activeRoomId,text.slice(0,240));
  }

  function updateGiftCounter(){
    var button=el('gift-counter-action');
    if(!button)return;
    if(!counterEndsAt){
      button.textContent='⏱ Hediye sayacı · 30 dakika';
      return;
    }
    var left=Math.max(0,Math.ceil((counterEndsAt-Date.now())/1000));
    if(!left){
      counterEndsAt=0;
      clearInterval(counterTimer);
      counterTimer=null;
      postRoomNotice('Hediye sayacı tamamlandı.');
      button.textContent='⏱ Hediye sayacı · 30 dakika';
      return;
    }
    var minutes=Math.floor(left/60),seconds=left%60;
    button.textContent='⏱ Sayaç · '+minutes+':'+String(seconds).padStart(2,'0');
  }

  function renderRoomMenu(host){
    host.replaceChildren();
    var section=document.createElement('section');
    section.className='room-tools-menu';
    var heading=document.createElement('h3');heading.textContent='Menüler';
    var grid=document.createElement('div');grid.className='room-tools-grid';
    function tile(icon,title,subtitle,action){
      var button=document.createElement('button');
      button.type='button';button.className='room-tool-tile';
      var glyph=document.createElement('span');glyph.textContent=icon;glyph.setAttribute('aria-hidden','true');
      var name=document.createElement('strong');name.textContent=title;
      var note=document.createElement('small');note.textContent=subtitle;
      button.append(glyph,name,note);button.addEventListener('click',action);grid.append(button);return button;
    }
    tile('♟','Sohbeti temizle','Bu cihazda gizle',function(){
      el('live-message-feed').replaceChildren();
      roomStatus('Sohbet görünümü temizlendi.');
      renderRoomMenu(host);
    });
    var counter=tile('⏱','Hediye sayacı',counterEndsAt?'Durdur':'30 dakika',function(){
      if(counterEndsAt){
        counterEndsAt=0;clearInterval(counterTimer);counterTimer=null;
        postRoomNotice('Hediye sayacı durduruldu.');
      }else{
        counterEndsAt=Date.now()+30*60*1000;
        postRoomNotice('Hediye sayacı başladı: 30 dakika.');
        clearInterval(counterTimer);counterTimer=setInterval(updateGiftCounter,1000);
      }
      updateGiftCounter();renderRoomMenu(host);
    });
    tile('🎒','Şanslı Çanta','Oda duyurusu',function(){
      postRoomNotice('🎒 Şanslı Çanta odaya bırakıldı.');
      stageFeedback('Şanslı Çanta duyurusu sohbete gönderildi.');
    });
    tile('✨','Efekt ayarları','Giriş ve hediye',function(){openStageDialog('effects');});
    tile('🎵','Müzik çalıyor','Arka plan sesi',function(){
      var native=window.VOXLIVEVoice;
      if(!voiceConnected||!native?.setBackgroundAudio){stageFeedback('Müziği oda yayıncısı paylaşabilir.');return;}
      native.setBackgroundAudio(!backgroundOn);
      closeStageDialog();
      stageFeedback(backgroundOn?'Arka plan sesi kapatılıyor…':'Arka plan sesi açılıyor…');
    });
    if(counter)counter.id='gift-counter-action';
    updateGiftCounter();
    var gameTitle=document.createElement('p');gameTitle.textContent='Ücretsiz mini oyunlar';
    var gameGrid=document.createElement('div');gameGrid.className='room-tools-grid';
    var gameButton=document.createElement('button');
    gameButton.type='button';gameButton.className='room-tool-tile';
    gameButton.innerHTML='<span aria-hidden="true">⚽</span><strong>Tahmin oyunu</strong><small>Sohbet içi eğlence</small>';
    gameButton.addEventListener('click',function(){openStageDialog('minigame');});
    gameGrid.append(gameButton);
    host.append(heading,document.createElement('p'),grid,gameTitle,gameGrid);
    host.className='room-tools-menu';
  }

  function renderEffects(host){
    host.replaceChildren();
    var description=document.createElement('p');
    description.textContent='Oda ekranında gösterilecek hareketleri seç.';
    host.append(description);
    [['entry','Giriş efektleri'],['gift','Hediye efektleri']].forEach(function(row){
      var label=document.createElement('label'),input=document.createElement('input');
      input.type='checkbox';input.checked=roomEffects[row[0]];
      input.addEventListener('change',function(){
        roomEffects[row[0]]=input.checked;
        try{localStorage.setItem('voxliveRoomEffects',JSON.stringify(roomEffects));}catch(_){}
      });
      label.append(input,document.createTextNode(' '+row[1]));host.append(label);
    });
    memberAction(host,'Tamam',closeStageDialog);
  }

  function renderMinigame(host){
    host.replaceChildren();
    var title=document.createElement('h3');title.textContent='Tahmin oyunu';
    var prompt=document.createElement('p');prompt.textContent='Sıradaki turda kim konuşacak?';
    host.append(title,prompt);
    [['Deniz','Elif','Efe'].find(name=>voiceParticipants.some(person=>person.name===name))||'Konuşmacı 1',
     'Sıradaki konuşmacı'].forEach(function(choice){
      memberAction(host,choice,function(){
        postRoomNotice('⚽ Tahmin turu: '+choice+'. Sonucu sohbette paylaşın.');
        stageFeedback('Tahminin odaya gönderildi.');
      });
    });
  }

  function openStageDialog(mode, person) {
    clearTimeout(pkTimer);
    if(el('stage-overlay').hidden)dialogTrigger = document.activeElement;
    el('stage-overlay').setAttribute('data-kind',mode);
    el('stage-overlay').hidden=false;
    el('stage-overlay-close').focus();
    var host=el('stage-overlay-content');
    if(mode==='members'||mode==='person'){
      el('stage-dialog-title').textContent=person?person.name:'Ses katılımcıları';
      renderMemberDialog(person);
    }else if(['menu','announcement','room-settings','ranking','pk','effects','minigame'].includes(mode)){
      host.replaceChildren();
      el('stage-dialog-title').textContent={menu:'Oda menüsü',announcement:'Oda duyurusu','room-settings':'Oda ayarları',ranking:'Oda sıralaması',pk:'Oda PK',effects:'Efekt ayarları',minigame:'Tahmin oyunu'}[mode];
      if(mode==='menu'){
        renderRoomMenu(host);
        if(currentRoom?.createdBy===accountUid()||currentModerator)
          memberAction(host,'Oda ayarları',function(){openStageDialog('room-settings');});
        memberAction(host,'Duyuru',function(){openStageDialog('announcement');});
        memberAction(host,'Küçült',function(){minimized=true;closeStageDialog();window.VOXLIVEUI.navigate('rooms');});
        memberAction(host,'Oda sıralaması',function(){openStageDialog('ranking');});
        memberAction(host,'Oda PK',function(){openStageDialog('pk');});
        memberAction(host,'Odadan çık',function(){el('leave-live-room').click();});
      }else if(mode==='announcement')noRooms(host,currentRoom?.announcement||'Bu odada henüz duyuru yok.');
      else if(mode==='room-settings')showRoomSettings(host);
      else if(mode==='pk')renderPk(host);
      else if(mode==='effects')renderEffects(host);
      else if(mode==='minigame')renderMinigame(host);
      else showRanking(host);
    }else if(mode==='gifts'){
      el('stage-dialog-title').textContent='Hediyeler';
      renderGiftPreview(person);
    }else{
      el('stage-dialog-title').textContent='Oda bilgileri';
      host.replaceChildren();
      var p=document.createElement('p');p.textContent='Bu oda kodunu arkadaşlarına gönderebilirsin. Davet bağlantısı henüz oluşturulmuyor.';
      var code=document.createElement('code');code.textContent=activeRoomId||'';
      host.appendChild(p);host.appendChild(code);
    }
  }
  function voiceControls(connected,microphone,text) {
    voiceConnected=connected;microphoneOn=microphone;
    el('voice-toggle-mic').disabled=!connected;
    el('voice-background').hidden=!connected;
    var mode=currentRoom?.mediaMode;
    var isVideo=['call','broadcast'].includes(mode);
    var canUseCamera=isVideo&&(mode==='call'||currentRoom.createdBy===accountUid());
    el('voice-camera').hidden=!connected||!canUseCamera;
    el('video-status').hidden=!connected||!isVideo;
    if(connected&&isVideo&&!el('video-status').textContent)
      el('video-status').textContent=canUseCamera?'Kameran kapalı. İstersen kameranı aç.':'Yayıncı kamerası bekleniyor…';
    if (!connected) {
      cameraOn=false; backgroundOn=false;
      el('video-status').textContent='';
      el('voice-camera').textContent='Kamerayı aç';
      el('voice-background').textContent='Arka plan sesini aç';
    }
    el('voice-leave').disabled=!connected;
    el('voice-join').hidden=connected;
    el('voice-join').disabled=connected;
    el('voice-toggle-mic').textContent=microphone?'🔇 Mikrofonu kapat':'🎙️ Mikrofonu aç';
    if(text)el('voice-status').textContent=text;
    if(!connected) {
      voiceParticipants=[];
      clearInterval(counterTimer);counterTimer=null;counterEndsAt=0;
      if (!el('stage-overlay').hidden && el('stage-dialog-title').textContent === 'Ses katılımcıları') closeStageDialog();
    }
    renderVoiceSeats();
  }
  window.voxliveVoiceUpdate=function(payload) {
    if (!payload || typeof payload.status !== 'string') return;
    if (payload.status === 'presence') {
      try {
        var snapshot = JSON.parse(payload.message);
        if (!accountUid() || snapshot.uid !== accountUid()) return;
        presence = snapshot.rooms || {};
        if(roomSort==='popular')render();
        else presenceCards.forEach(function(_, id) { renderPresence(id, presence[id]); });
        renderOnAir();
        clearTimeout(expiryTimer);
        expiryTimer = setTimeout(function() {
          presence = {};
          presenceCards.forEach(function(_, id) { renderPresence(id); });
          renderOnAir();
        }, 50000);
      } catch (_) {}
      return;
    }
    if (!activeRoomId) return;
    var status=payload.status,text=String(payload.message||'');
    if(status==='participants'){
      if(!voiceConnected)return;
      try{
        var next=JSON.parse(text);
        if(Array.isArray(next)){
          var previous=new Set(voiceParticipants.filter(function(person){return person.hasSeat;}).map(function(person){return person.uid;}));
          voiceParticipants=next.slice(0,16).filter(function(p){return p&&typeof p.name==='string';});
          if(roomEffects.entry){
            try{
              var newcomer=voiceParticipants.find(function(person){return person.hasSeat&&!person.isSelf&&!previous.has(person.uid);});
              var target=document.getElementById('room-gift-animation');
              if(newcomer&&target){
                var toast=document.createElement('div');
                toast.className='room-entry-effect';
                toast.textContent=(newcomer.name||'Üye')+' konuşma koltuğuna katıldı';
                target.replaceChildren(toast);target.hidden=false;
                setTimeout(function(){if(target.contains(toast)){target.hidden=true;target.replaceChildren();}},2400);
              }
            }catch(_){}
          }
        }
      }catch(e){return;}
      renderVoiceSeats();
      return;
    }
    if(status==='connected')voiceControls(true,false,text);
    else if(status==='unmuted')voiceControls(true,true,text);
    else if(status==='muted')voiceControls(true,false,text);
    else if(['mic-error','reconnecting','reconnected'].includes(status))stageFeedback(text);
    else if(status==='camera-error')el('video-status').textContent=text;
    else if(status==='room-code-copied')stageFeedback(text);
    else if(status==='video'){
      el('video-status').textContent=text==='on'?'Görüntü bağlantısı açık.':'Kamera görüntüsü bekleniyor…';
    }
    else if(status==='camera'){
      cameraOn=text==='on';
      el('voice-camera').textContent=cameraOn?'Kamerayı kapat':'Kamerayı aç';
    }else if(status==='background'){
      backgroundOn=text==='on';
      el('voice-background').textContent=backgroundOn?'Arka plan sesini kapat':'Arka plan sesini aç';
    }
    else if(status==='error'||status==='disconnected'||status==='unconfigured')
      voiceControls(false,false,text);
    else if(status==='connecting'){
      voiceControls(false,false,text);
      el('voice-join').disabled=true;
      el('voice-leave').disabled=false;
    }
  };

  function el(id) { return document.getElementById(id); }
  function accountUid() {
    return window.VOXLIVEUI && window.VOXLIVEUI.isAuthenticated()
      ? window.VOXLIVEUI.getUid() : '';
  }
  function bridge() {
    return accountUid() && window.VOXLIVELive
      && typeof window.VOXLIVELive.start === 'function'
      ? window.VOXLIVELive : null;
  }
  function status(text) {
    el('live-status').textContent = text;
    el('room-create-status').textContent = text;
  }
  function roomStatus(text) { el('live-room-status').textContent = text; }
  function noRooms(host, message) {
    var empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = message;
    host.appendChild(empty);
  }
  function roomButton(room, showPresence) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'live-room-card';
    var title = document.createElement('b');
    title.textContent = String(room.name || 'VOXLİVE odası').slice(0, 35);
    var cover = document.createElement('img');
    var covers = {chat:'room-chat',music:'room-music',game:'room-gaming'};
    cover.className = 'live-room-cover';
    cover.alt = '';
    var customCover={night:'night',chat:'room-chat',music:'room-music',game:'room-gaming'}[room.cover];
    cover.src = 'covers/' + (customCover || (room.name === 'Gece Sohbeti' ? 'night' : room.access==='locked' ? 'room-private' : covers[room.category] || 'room-chat')) + '.webp';
    var body = document.createElement('span');
    body.className = 'live-room-body';
    var categories = {chat:'Sohbet',music:'Müzik',game:'Oyun'};
    var category = document.createElement('small');
    category.textContent = (room.mediaMode==='call'?'Birebir görüntülü':room.mediaMode==='broadcast'?'Görüntülü yayın':categories[room.category] || 'Sohbet')+(room.access==='locked'?' · Şifreli':'');
    category.className='live-room-category';
    var meta=document.createElement('span');
    meta.className='live-room-meta';
    var identifier=document.createElement('small');
    identifier.textContent='ID: '+room.id.slice(0,6).toUpperCase();
    meta.appendChild(identifier);
    meta.appendChild(category);
    body.appendChild(title);
    body.appendChild(meta);
    var live;
    if(room.mediaMode==='broadcast'){
      live=document.createElement('span');
      live.className='room-live-indicator';
      live.textContent='CANLI';
      live.hidden=presence?.[room.id]?.videoLive!==true;
    }
    if (showPresence) {
      var info = document.createElement('small');
      info.className = 'live-room-presence';
      body.appendChild(info);
      if(live)presenceBadges.set(info,live);
      if(!presenceCards.has(room.id))presenceCards.set(room.id,[]);
      presenceCards.get(room.id).push(info);
      renderPresenceCard(info,presence && presence[room.id]);
    }
    button.appendChild(cover);
    if(live)button.appendChild(live);
    button.appendChild(body);
    button.addEventListener('click', function () {
      var native = bridge();
      if (!native) {
        status('Canlı odalar için Android uygulamasında Google ile giriş yap.');
        return;
      }
      if (room.access==='locked') {
        pendingLockedRoom = room.id;
        el('unlock-room-password').value = '';
        el('unlock-room-status').textContent = '';
        el('unlock-room-dialog').showModal();
        return;
      }
      status('Odaya bağlanılıyor…');
      native.enter(room.id);
    });
    return button;
  }
  function roomAudience(id) {
    var info=presence && presence[id];
    return info && Number.isInteger(info.listeners)
      ? info.listeners + (Array.isArray(info.speakers) ? info.speakers.length : 0) : -1;
  }
  function renderOnAir() {
    var host=el('discover-on-air');
    host.replaceChildren();
    onlineRooms.filter(function(room){
      return room.mediaMode==='broadcast' && presence[room.id]?.videoLive===true;
    }).slice(0,5).forEach(function(room){
      var control=document.createElement('button');
      control.type='button';
      var circle=document.createElement('span');
      circle.textContent=String(room.name||'Y').trim().charAt(0).toLocaleUpperCase('tr');
      var badge=document.createElement('small');
      badge.textContent='Canlı';
      var name=document.createElement('strong');
      name.textContent=room.name||'Yayın';
      control.appendChild(circle);control.appendChild(badge);control.appendChild(name);
      control.addEventListener('click',function(){
        roomButton(room,false).click();
      });
      host.appendChild(control);
    });
    host.hidden=host.children.length===0;
  }
  function render() {
    var ui = window.VOXLIVEUI;
    var region = ui ? ui.getRegion() : 'global';
    var category = ui ? ui.getCategory() : 'all';
    var visible = onlineRooms.filter(function (room) {
      return (region === 'global' || room.region === region)
        && (category === 'all' || room.category === category);
    });
    var broadcasts=onlineRooms.filter(function(room){return room.mediaMode==='broadcast';});
    var ids = (view==='home'||view==='broadcast'
      ? [...new Set(broadcasts.concat(visible))] : visible).slice(0,5).map(function(room) { return room.id; });
    var selectionChanged = ids.join(',') !== visibleRoomIds.join(',');
    visibleRoomIds = ids;
    presenceCards.clear();
    ['live-featured', 'live-rooms', 'broadcast-rooms'].forEach(function (id) {
      var host = el(id);
      host.replaceChildren();
      var rooms = id==='broadcast-rooms' ? broadcasts : visible.filter(function(room){return room.mediaMode!=='broadcast';});
      if(id==='live-rooms' && roomSort==='popular'){
        rooms=rooms.slice().sort(function(a,b){return roomAudience(b.id)-roomAudience(a.id);});
      }
      if (!rooms.length) {
        noRooms(host,id==='broadcast-rooms'?'Henüz görüntülü yayın yok.':
          onlineRooms.length?'Bu filtrede açık oda yok.':'Henüz açık oda yok. İlk odayı açabilirsin.');
        return;
      }
      rooms.slice(0, id === 'live-featured' ? 5 : 50).forEach(function (room) {
        host.appendChild(roomButton(room, ids.includes(room.id)));
      });
    });
    renderOnAir();
    if (selectionChanged) refreshPresence();
  }
  function playGiftAnimation(gift,roomId){
    var url=gift.giftAnimation;
    if(typeof url!=='string'||!url.startsWith('https://'))return;
    var effect=el('room-gift-animation');
    var banner=document.createElement('strong');
    var sender=voiceParticipants.find(function(person){return person.uid===gift.senderId;});
    var recipient=voiceParticipants.find(function(person){return person.uid===gift.giftRecipient;});
    banner.textContent=(sender?.name||'Üye')+(recipient?' → '+recipient.name:'')+' · '+gift.text;
    if(!roomEffects.gift)return;
    var reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    var video=/\.(mp4|webm)$/i.test(new URL(url).pathname);
    var media=reduced?null:document.createElement(video?'video':'img');
    var timer;
    function close(){
      clearTimeout(timer);
      if(effect.contains(banner)){effect.hidden=true;effect.replaceChildren();}
    }
    effect.replaceChildren(banner);
    effect.hidden=false;
    timer=setTimeout(close,media&&video?32000:5000);
    if(!media)return;
    media.setAttribute('aria-hidden','true');
    media.referrerPolicy='no-referrer';
    media.addEventListener('error',close,{once:true});
    if(video){
      media.muted=true;
      media.playsInline=true;
      media.addEventListener('ended',close,{once:true});
      media.addEventListener('loadeddata',function(){
        if(activeRoomId!==roomId){close();return;}
        media.play().catch(close);
      },{once:true});
    }
    effect.prepend(media);
    media.src=url;
  }

  function renderMessages(items) {
    lastMessages = items;
    items = items.filter(function(item) { return !blockedMembers.has(item.senderId); });
    var host = el('live-message-feed');
    host.replaceChildren();
    if (!items.length) {
      noRooms(host, 'Henüz mesaj yok. İlk mesajı sen yazabilirsin.');
    }
    items.forEach(function (item) {
      var own = item.senderId === accountUid();
      var bubble = document.createElement('div');
      bubble.className = 'bubble' + (own ? ' mine' : '');
      var author = document.createElement('b');
      var member=voiceParticipants.find(function(person){return person.uid===item.senderId;});
      author.textContent = own ? 'Ben' : member?.name || 'Üye ' + String(item.senderId || '').slice(0, 6);
      var body = document.createElement('div');
      body.textContent = String(item.text || '').slice(0, 240);
      var time = document.createElement('small');
      time.textContent = Number.isFinite(item.timeMs)
        ? new Date(item.timeMs).toLocaleTimeString('tr-TR', {hour: '2-digit', minute: '2-digit'})
        : 'Gönderiliyor…';
      bubble.appendChild(author);
      bubble.appendChild(body);
      bubble.appendChild(time);
      if (!own && typeof item.id === 'string') {
        var actions=document.createElement('details');
        actions.className='message-actions';
        var menu=document.createElement('summary');
        menu.setAttribute('aria-label','Mesaj seçenekleri');
        menu.textContent='⋯';
        actions.appendChild(menu);
        var report = document.createElement('button');
        report.type = 'button';
        report.className = 'report-message';
        report.textContent = 'Şikâyet et';
        report.addEventListener('click', function () {
          var native = bridge();
          if (native && activeRoomId) native.reportMessage(activeRoomId, item.id);
        });
        actions.appendChild(report);
        memberAction(actions, 'Üyeyi engelle', function() {
          var native = bridge();
          if (native) native.setMemberBlocked(item.senderId, true);
        });
        bubble.appendChild(actions);
      }
      host.appendChild(bubble);
    });
    host.scrollTop = host.scrollHeight;
  }

  window.voxliveLiveUpdate = function (event) {
    if (!event || !accountUid()) return;
    if (event.event === 'member-blocks' && Array.isArray(event.uids)) {
      blockedMembers = new Set(event.uids);
      renderMessages(lastMessages);
      renderVoiceSeats();
      renderBlockedMembers();
      if (!el('stage-overlay').hidden && el('stage-dialog-title').textContent === 'Ses katılımcıları') {
        renderMemberDialog();
        el('stage-overlay-close').focus();
      }
    } else if (event.event === 'room-closed' && event.roomId === activeRoomId) {
      el('leave-live-room').click();
      window.VOXLIVEUI.feedback('Bu oda yönetim tarafından kapatıldı.');
    } else if (event.event === 'room-moderator' && event.roomId===activeRoomId) {
      currentModerator=event.active===true;
    } else if (event.event === 'mic-mode' && currentRoom && event.roomId === activeRoomId) {
      currentRoom={...currentRoom,...event.room,micMode:event.mode};
      el('live-room-title').textContent=currentRoom.name;
      renderVoiceSeats();
    } else if (event.event === 'rooms' && Array.isArray(event.rooms)) {
      onlineRooms = event.rooms.filter(function (room) {
        return room && typeof room.id === 'string';
      });
      status(event.fromCache
        ? 'Önbellekten gösteriliyor, bağlantı doğrulanamadı.'
        : '');
      render();
    } else if (event.event === 'room-created' && typeof event.roomId === 'string') {
      el('live-room-name').value = '';
      var native = bridge();
      if (native) native.enter(event.roomId);
    } else if (event.event === 'entered' && event.room && typeof event.room.id === 'string') {
      if(voiceBridge())voiceBridge().leave();
      voiceControls(false,false,'Ses kanalına henüz bağlanmadın.');
      if(activeRoomId!==event.room.id)shownGifts.clear();
      activeRoomId = event.room.id;
      currentRoom=event.room;
      minimized=false;
      currentModerator=false;
      document.body.classList.toggle('in-broadcast-stage',event.room.mediaMode==='broadcast');
      renderVoiceSeats();
      el('live-room-code').textContent='#'+String(activeRoomId).slice(0,6).toUpperCase();
      el('stage-owner-name').textContent=event.room.createdBy===accountUid()?'Oda sahibisin':'';
      el('live-room-title').textContent = String(event.room.name || 'Canlı oda').slice(0, 35);
      roomStatus('Mesajlara bağlanılıyor…');
      renderMessages([]);
      window.VOXLIVEUI.navigate('live-room');
    } else if (event.event === 'messages' && event.roomId === activeRoomId) {
      var items=Array.isArray(event.messages)?event.messages:[];
      if(!event.fromCache){
        var gift=items.findLast(function(item){
          return item.giftAnimation&&!blockedMembers.has(item.senderId)&&item.timeMs>Date.now()-12000&&!shownGifts.has(item.id);
        });
        shownGifts=new Set(items.filter(function(item){return item.giftAnimation;}).map(function(item){return item.id;}));
        if(gift)playGiftAnimation(gift,event.roomId);
      }
      renderMessages(items);
      roomStatus(event.fromCache
        ? 'Önbellek: güncel mesajlar için internet gerekiyor.'
        : 'Gerçek zamanlı yazışma açık.');
    } else if (event.event === 'message-sent') {
      if (pendingText && el('live-chat-input').value.trim() === pendingText) {
        el('live-chat-input').value = '';
      }
      pendingText = '';
      el('live-message-send').disabled = false;
    } else if (event.event === 'reported') {
      roomStatus('Şikâyet incelemeye gönderildi.');
    } else if (event.event === 'error') {
      var text = String(event.message || 'Firestore bağlantı hatası.');
      status(text);
      roomStatus(text);
      el('live-message-send').disabled = false;
    }
  };
  function renderBlockedMembers() {
    var host = el('profile-blocked-members');
    host.replaceChildren();
    if (!blockedMembers.size) noRooms(host, 'Engellediğin üye yok.');
    blockedMembers.forEach(function(uid) {
      memberAction(host, 'Engeli kaldır · Üye ' + uid.slice(0, 6), function() {
        var native = bridge();
        if (native) native.setMemberBlocked(uid, false);
      });
    });
  }

  function start() {
    var native = bridge();
    if (native) {
      status('Canlı odalara bağlanılıyor…');
      native.start();
    } else {
      status('Canlı odalar Android uygulamasında Google girişi gerektirir.');
    }
  }
  function reset() {
    onlineRooms = [];
    presence = null;
    clearTimeout(expiryTimer);
    blockedMembers.clear();
    renderBlockedMembers();
    activeRoomId = null;
    currentRoom=null;
    minimized=false;
    el('minimized-room').hidden=true;
    pendingText = '';
    el('stage-overlay').hidden=true;
    if(voiceBridge())voiceBridge().leave();
    voiceControls(false,false,'Google ile giriş yapmadan ses açılmaz.');
    el('live-message-send').disabled = false;
    status('Google ile giriş yapmadan canlı odalar açılamaz.');
    render();
    renderMessages([]);
  }

  var pendingLockedRoom;
  el('unlock-room-form').addEventListener('submit',async function(event) {
    event.preventDefault();
    const id = pendingLockedRoom, input = el('unlock-room-password'), submit = el('unlock-room-submit');
    if (!id || submit.disabled || !window.VOXLIVECommunityUI) return;
    submit.disabled = true;
    try {
      const result = await window.VOXLIVECommunityUI.request('unlockRoom',{roomId:id,password:input.value});
      if (pendingLockedRoom !== id) return;
      el('unlock-room-dialog').close();
      if (bridge()) bridge().enter(result.roomId);
    } catch (error) {
      el('unlock-room-status').textContent = error.message;
    } finally {
      input.value = '';
      submit.disabled = false;
    }
  });
  el('unlock-room-cancel').addEventListener('click',function() { el('unlock-room-dialog').close(); });
  el('unlock-room-dialog').addEventListener('close',function() {
    if (this.open) return;
    pendingLockedRoom = null;
    el('unlock-room-password').value = '';
  });

  el('live-room-form').addEventListener('submit', async function (e) {
    e.preventDefault();
    var native = bridge();
    if (!native) return status('Önce Google ile giriş yap.');
    var name = el('live-room-name').value.trim();
    if (name.length < 2 || name.length > 35) {
      status('Oda adı 2-35 karakter olmalı.');
      return;
    }
    var region = window.VOXLIVEUI.getRegion();
    var category = el('live-room-category').value;
    status('Canlı oda oluşturuluyor…');
    var capacity = Number(el('live-room-capacity').value) || 10;
    var secret = el('locked-room');
    var mediaMode = el('room-media-mode').value;
    if (mediaMode==='call' && secret.value.length<8) return status('Birebir görüşme için en az 8 karakterlik oda şifresi gir.');
    if (!window.VOXLIVECommunityUI) return status('Oda oluşturma servisi kullanılamıyor.');
    var submit = this.querySelector('button[type="submit"]');
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      const action=mediaMode==='call'||mediaMode==='broadcast'?'createMediaRoom':secret.value?'createLockedRoom':'createRoom';
      const result = await window.VOXLIVECommunityUI.request(action,{name,region,category,capacity,mediaMode,password:secret.value});
      el('live-room-name').value = '';
      if (bridge()) bridge().enter(result.roomId);
    } catch (error) { status(error.message); }
    finally { secret.value = ''; submit.disabled = false; }
  });
  el('live-chat-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var native = bridge();
    if (!native || !activeRoomId) {
      roomStatus('Önce canlı odaya giriş yap.');
      return;
    }
    var text = el('live-chat-input').value.trim();
    if (text.length < 1 || text.length > 240) {
      roomStatus('Mesaj 1-240 karakter olmalı.');
      return;
    }
    pendingText = text;
    el('live-message-send').disabled = true;
    native.sendMessage(activeRoomId, text);
  });
  el('stage-share').addEventListener('click',function(){openStageDialog('share');});
  el('stage-members').addEventListener('click',function(){openStageDialog('members');});
  el('stage-gift').addEventListener('click',function(){openStageDialog('gifts');});
  el('stage-overlay-close').addEventListener('click',closeStageDialog);
  el('stage-overlay').addEventListener('keydown', function(event) {
    if (event.key === 'Escape') closeStageDialog();
    if (event.key !== 'Tab') return;
    var buttons = Array.from(this.querySelectorAll('button:not(:disabled)'));
    var first = buttons[0], last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first.focus();
    }
  });
  document.querySelectorAll('[data-room-sort]').forEach(function(control){
    control.addEventListener('click',function(){
      roomSort=control.getAttribute('data-room-sort');
      document.querySelectorAll('[data-room-sort]').forEach(function(button){
        button.setAttribute('aria-pressed',String(button===control));
      });
      render();
    });
  });
  el('stage-menu').addEventListener('click',function(){openStageDialog('menu');});
  el('restore-room').addEventListener('click',function(){if(activeRoomId)window.VOXLIVEUI.navigate('live-room');});
  el('close-minimized-room').addEventListener('click',function(){el('leave-live-room').click();});
  el('stage-back').addEventListener('click',function(){el('leave-live-room').click();});
  function syncRoomPassword(){
    var required=el('room-media-mode').value==='call';
    el('locked-room').required=required;
    el('room-secret-hint').hidden=!required;
  }
  el('room-media-mode').addEventListener('change',syncRoomPassword);
  syncRoomPassword();
  el('create-broadcast').addEventListener('click',function(){
    window.VOXLIVEUI.navigate('rooms');
    el('room-media-mode').value='broadcast';
    syncRoomPassword();
    el('live-room-name').focus();
  });
  el('room-code-form').addEventListener('submit',async function(event){
    event.preventDefault();
    var native=bridge(), id=el('join-room-code').value.trim(), secret=el('join-room-secret');
    if (!native) return;
    try {
      if (secret.value) await window.VOXLIVECommunityUI.request('unlockRoom',{roomId:id,password:secret.value});
      native.enter(id);
    } catch(error) { status(error.message); }
    finally { secret.value=''; }
  });
  el('voice-camera').addEventListener('click',function(){
    var native=voiceBridge();
    if (native && native.setCameraEnabled) native.setCameraEnabled(!cameraOn);
  });
  el('voice-background').addEventListener('click',function(){
    var native=voiceBridge();
    if (native && native.setBackgroundAudio) native.setBackgroundAudio(!backgroundOn);
  });
  el('voice-join').addEventListener('click',function(){
    var native=voiceBridge();
    if(!native||!activeRoomId){
      voiceControls(false,false,'Önce Google hesabınla canlı odaya giriş yap.');
      return;
    }
    voiceControls(false,false,'Ses bağlantısı kuruluyor…');
    el('voice-join').disabled=true;
    el('voice-leave').disabled=false;
    native.join(activeRoomId);
  });
  el('voice-toggle-mic').addEventListener('click',function(){
    var native=voiceBridge();
    if(native&&voiceConnected)native.setMicrophoneEnabled(!microphoneOn);
  });
  el('voice-leave').addEventListener('click',function(){
    var native=voiceBridge();
    if(native)native.leave();
    voiceControls(false,false,'Ses kanalından ayrıldın.');
  });
  el('leave-live-room').addEventListener('click', function () {
    var native = bridge();
    if (native) native.leave();
    if(voiceBridge())voiceBridge().leave();
    voiceControls(false,false,'Ses kanalından ayrıldın.');
    activeRoomId = null;
    currentRoom=null;
    minimized=false;
    el('minimized-room').hidden=true;
    pendingText = '';
    el('stage-overlay').hidden=true;
    el('live-message-send').disabled = false;
    window.VOXLIVEUI.navigate('rooms');
  });

  window.VOXLIVELiveUI = {start: start, reset: reset, render: render, setView: setView};
  render();
  renderVoiceSeats();
  renderBlockedMembers();
})(window, document);
