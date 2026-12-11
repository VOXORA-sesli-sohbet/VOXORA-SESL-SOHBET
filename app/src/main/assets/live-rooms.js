/* VOXLIVE Firebase public text rooms. Only the native Android bridge can
   access Firestore; this file never handles Firebase credentials or ID tokens. */
(function (window, document) {
  'use strict';
  var onlineRooms = [];
  var activeRoomId = null;
  var pendingText = '';
  var voiceConnected = false, microphoneOn = false;
  var voiceParticipants = [];
  var roomSeatAssignments = [];
  var seatHeartbeat = null;
  var cameraOn = false, backgroundOn = false;
  var currentRoom = null;
  var blockedMembers = new Set();
  var lastMessages = [];
  var visibleRoomIds = [];
  var presence = null;
  var presenceCards = new Map();
  var view = '';
  var refreshTimer;
  var expiryTimer;
  var roomSort='new';
  var roomMemoryUid='';
  var followedRoomIds=[];
  var recentRoomIds=[];
  var recentRoomNames={};
  var currentModerator=false;
  var minimized=false;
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
    var cameraBridge=voiceBridge();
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
    var capacity = currentRoom && [2,4,8,12,16].includes(currentRoom.capacity) ? currentRoom.capacity : 8;
    var speakers=voiceConnected?voiceParticipants.filter(function(person){
      return person && person.hasSeat;
    }).slice(0,capacity):[];
    var assigned=Object.create(null),usedSpeakers=new Set();
    roomSeatAssignments.forEach(function(item){if(item&&Number.isInteger(item.seatNo))assigned[item.seatNo]=item.uid;});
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
    var count=Object.keys(assigned).length;
    el('voice-seat-summary').textContent=count+' / '+capacity;
    for(var i=0;i<capacity;i++){
      var seatNo=i+1,occupant=assigned[seatNo];
      var person=occupant?speakers.find(function(candidate){return candidate.uid===occupant;}):null;
      if(occupant&&person)usedSpeakers.add(person.uid);
      if(occupant&&!person)person={uid:occupant,name:occupant===accountUid()?'Sen':'Mikrofon isteği bekleniyor',
        isSelf:occupant===accountUid(),hasSeat:true,micOn:false,reserved:true};
      if(!occupant){person=speakers.find(function(candidate){return !usedSpeakers.has(candidate.uid);})||null;
        if(person)usedSpeakers.add(person.uid);}
      var blocked=person && blockedMembers.has(person.uid);
      var seat=document.createElement('button');
      seat.type='button';
      seat.className='stage-seat'+(person?' is-occupied':'')+(person&&person.reserved?' is-reserved':'')+
        (person&&person.isSelf?' is-self':'')+(person&&person.speaking&&!blocked?' is-speaking':'');
      var avatar=document.createElement('span');
      avatar.className='stage-seat-avatar';
      avatar.textContent=blocked?'×':person?(person.isSelf?'👤':String(person.name||'?').trim().charAt(0).toUpperCase()):'+';
      var no=document.createElement('span');no.className='stage-seat-number';no.textContent=String(i+1);
      var name=document.createElement('span');
      name.className='stage-seat-name';
      name.textContent=blocked?'Engelli üye':person?(person.isSelf?'Sen':String(person.name||'Katılımcı').slice(0,16)):'Boş koltuk';
      seat.appendChild(avatar);seat.appendChild(no);seat.appendChild(name);
      seat.setAttribute('aria-label', person
        ? name.textContent + (person.micOn ? ', mikrofon açık' : ', mikrofon kapalı')
        : 'Boş koltuk, konuşma seçeneklerini aç');
      (function(user,targetSeat){
        seat.addEventListener('click',function(){
          if(!user)return claimVoiceSeat(targetSeat);
          if(user.isSelf&&user.reserved&&!voiceConnected&&window.VOXLIVEMicMode)
            return window.VOXLIVEMicMode.takeSeat();
          if(!voiceConnected){
            if(!activeRoomId)return stageFeedback('Önce odaya giriş yap.');
            var native=voiceBridge();
            if(native) {stageFeedback('Ses kanalına bağlanılıyor…');native.join(activeRoomId);}
            else stageFeedback('Sesli sohbet için Android uygulamasını kullan.');
          }else if(user) openStageDialog('person',user);
          else stageFeedback('Açık mikrofon koltukları, katılan gerçek üyelerle dolar.');
        });
      })(person,seatNo);
      host.appendChild(seat);
    }
  }
  async function claimVoiceSeat(seatNo){
    if(!activeRoomId)return stageFeedback('Önce bir odaya gir.');
    if(!accountUid()||!window.VOXLIVECommunityUI)return stageFeedback('Mikrofon koltuğu için giriş yapmalısın.');
    stageFeedback('Seçtiğin mikrofon koltuğu ayrılıyor…');
    try{
      var result=await window.VOXLIVECommunityUI.request('claimVoiceSeat',{roomId:activeRoomId,seatNo});
      if(!result.claimed)return stageFeedback('Mikrofon koltuğu alınamadı. Tekrar dene.');
      if(!seatHeartbeat)seatHeartbeat=setInterval(function(){
        var roomId=activeRoomId,uid=accountUid();
        if(!roomId||!uid||!window.VOXLIVECommunityUI)return;
        window.VOXLIVECommunityUI.request('heartbeatVoiceSeat',{roomId}).then(function(beat){
          if(!beat.claimed&&roomId===activeRoomId){roomSeatAssignments=roomSeatAssignments.filter(function(item){return item.uid!==uid;});renderVoiceSeats();}
        }).catch(function(){});
      },45000);
      stageFeedback('Koltuk '+seatNo+' seçildi. Mikrofon isteğin işleniyor…');
      if(window.VOXLIVEMicMode&&typeof window.VOXLIVEMicMode.takeSeat==='function')window.VOXLIVEMicMode.takeSeat();
      else {var native=voiceBridge();if(native)native.join(activeRoomId);}
    }catch(error){stageFeedback(error.message||'Mikrofon koltuğu alınamadı.');}
  }
  async function releaseVoiceSeat(){
    clearInterval(seatHeartbeat);seatHeartbeat=null;
    var roomId=activeRoomId,uid=accountUid();
    roomSeatAssignments=roomSeatAssignments.filter(function(item){return item.uid!==uid;});renderVoiceSeats();
    if(roomId&&uid&&window.VOXLIVECommunityUI)try{
      await window.VOXLIVECommunityUI.request('releaseVoiceSeat',{roomId});
    }catch(_){}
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
          releaseVoiceSeat();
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
    var receiverLabel=document.createElement('label');
    receiverLabel.textContent='Alıcı ';
    var recipient=document.createElement('select');
    receiverLabel.appendChild(recipient);
    voiceParticipants.filter(function(person){
      return voiceConnected&&person.uid&&!person.isSelf&&!blockedMembers.has(person.uid);
    }).forEach(function(person){
      var option=document.createElement('option');
      option.value=person.uid;
      option.textContent=person.name||'Üye';
      recipient.appendChild(option);
    });
    if(selected&&Array.from(recipient.options).some(function(option){return option.value===selected.uid;}))
      recipient.value=selected.uid;
    receiverLabel.hidden=!recipient.options.length;
    var controls=document.createElement('div');
    controls.className='stage-gift-filters';
    controls.setAttribute('aria-label','Hediye kategorileri');
    var grid=document.createElement('div');
    grid.className='stage-gift-preview';
    var notice=document.createElement('p');
    notice.className='gift-preview-note';
    notice.setAttribute('role','status');
    notice.textContent='Hediye kataloğu yükleniyor…';
    host.append(receiverLabel,controls,grid,notice);

    function current(){return host.contains(grid)&&!el('stage-overlay').hidden&&activeRoomId===roomId&&accountUid()===sender;}
    async function send(gift,button){
      var target=recipient.value;
      if(giftSending||!current()||!target||!voiceConnected)return;
      var coins=gift.amount,diamonds=gift.diamondReward;
      var name=recipient.selectedOptions[0]?.textContent||'Üye';
      if(!window.confirm(name+' adlı üyeye '+gift.name+' gönderilsin mi? '+coins.toLocaleString('tr')+' coin harcanır.'))return;
      var key=[sender,roomId,target,gift.id,coins,diamonds].join(':');
      var id=pendingGiftIds.get(key)||window.VOXLIVECommunityUI.transactionId();
      pendingGiftIds.set(key,id);
      giftSending=true;
      button.disabled=true;
      notice.textContent='Hediye gönderiliyor…';
      try{
        var result=await window.VOXLIVECommunityUI.request('sendGift',{id,roomId,recipient:target,giftId:gift.id,coins,diamonds});
        pendingGiftIds.delete(key);
        if(current())notice.textContent=gift.name+' gönderildi. Kalan coin '+result.balance.toLocaleString('tr')+'.';
      }catch(error){
        if(current())notice.textContent=error.message;
      }finally{
        giftSending=false;
        button.disabled=false;
      }
    }

    function showGroup(group) {
      Array.from(controls.children).forEach(function(button){
        button.setAttribute('aria-pressed',String(button.textContent===group.name));
      });
      grid.replaceChildren();
      group.items.forEach(function(gift){
        var card=document.createElement('div');
        card.className='stage-gift-item';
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
        if(gift.amount>0&&gift.diamondReward>0&&recipient.options.length){
          var button=document.createElement('button');
          button.type='button';
          button.className='stage-request-decision';
          button.textContent='Gönder';
          button.addEventListener('click',function(){void send(gift,button);});
          card.appendChild(button);
        }
        grid.appendChild(card);
      });
    }

    if(!window.VOXLIVECommunityUI){notice.textContent='Hediye kataloğu alınamadı.';return;}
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
      groups.forEach(function(group){
        var button=document.createElement('button');
        button.type='button';
        button.textContent=group.name;
        button.addEventListener('click',function(){showGroup(group);});
        controls.appendChild(button);
      });
      if(groups.size)showGroup(groups.values().next().value);
      notice.textContent=!recipient.options.length?'Hediye göndermek için ses kanalında başka bir üye olmalı.':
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
      var capacity=room.mediaMode==='call'?null:field('select','Mikrofon sayısı (sonraki ses oturumunda)');
      if(capacity)addOptions(capacity,[4,8,12,16].map(function(n){return [n,String(n)];}),room.capacity||8);
      var cover=field('select','Oda kapağı');
      addOptions(cover,[['default','Varsayılan'],['night','Gece'],['chat','Sohbet'],['music','Müzik'],['game','Oyun']],room.cover||'default');
      var save=document.createElement('button');save.type='submit';save.className='primary';save.textContent='Kaydet';form.appendChild(save);
      form.addEventListener('submit',async function(event){
        event.preventDefault();
        if(save.disabled||!window.VOXLIVECommunityUI)return;
        save.disabled=true;
        try{
          var fields={roomId:room.id,name:name.value,announcement:announcement.value,cover:cover.value};
          if(capacity)fields.capacity=Number(capacity.value);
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

  function openStageDialog(mode, person) {
    clearTimeout(pkTimer);
    if(el('stage-overlay').hidden)dialogTrigger = document.activeElement;
    el('stage-overlay').hidden=false;
    el('stage-overlay-close').focus();
    var host=el('stage-overlay-content');
    if(mode==='members'||mode==='person'){
      el('stage-dialog-title').textContent=person?person.name:'Ses katılımcıları';
      renderMemberDialog(person);
    }else if(['menu','announcement','room-settings','ranking','pk'].includes(mode)){
      host.replaceChildren();
      el('stage-dialog-title').textContent={menu:'Oda menüsü',announcement:'Oda duyurusu','room-settings':'Oda ayarları',ranking:'Oda sıralaması',pk:'Oda PK'}[mode];
      if(mode==='menu'){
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
        if(Array.isArray(next))voiceParticipants=next.slice(0,16).filter(function(p){return p&&typeof p.name==='string';});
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
  function loadRoomMemory() {
    var uid=accountUid();
    if(uid===roomMemoryUid)return;
    roomMemoryUid=uid;followedRoomIds=[];recentRoomIds=[];recentRoomNames={};
    if(!uid)return;
    try {
      followedRoomIds=JSON.parse(localStorage.getItem('voxlive_followed_rooms_'+uid)||'[]');
      recentRoomIds=JSON.parse(localStorage.getItem('voxlive_recent_rooms_'+uid)||'[]');
      recentRoomNames=JSON.parse(localStorage.getItem('voxlive_recent_room_names_'+uid)||'{}');
      if(!Array.isArray(followedRoomIds))followedRoomIds=[];
      if(!Array.isArray(recentRoomIds))recentRoomIds=[];
      if(!recentRoomNames||typeof recentRoomNames!=='object'||Array.isArray(recentRoomNames))recentRoomNames={};
    } catch (_) { followedRoomIds=[];recentRoomIds=[];recentRoomNames={}; }
  }
  function saveRoomMemory() {
    if(!roomMemoryUid)return;
    try {
      Object.keys(recentRoomNames).forEach(function(id){if(!recentRoomIds.includes(id))delete recentRoomNames[id];});
      localStorage.setItem('voxlive_followed_rooms_'+roomMemoryUid,JSON.stringify(followedRoomIds.slice(0,100)));
      localStorage.setItem('voxlive_recent_rooms_'+roomMemoryUid,JSON.stringify(recentRoomIds.slice(0,20)));
      localStorage.setItem('voxlive_recent_room_names_'+roomMemoryUid,JSON.stringify(recentRoomNames));
    } catch (_) { }
  }
  function rememberRoom(id, room) {
    loadRoomMemory();
    recentRoomIds=[id].concat(recentRoomIds.filter(function(value){return value!==id;})).slice(0,20);
    if(room&&room.name)recentRoomNames[id]=String(room.name).slice(0,35);
    saveRoomMemory();renderProfileRooms();
  }
  function renderProfileRooms() {
    var host=el('profile-room-shortcuts');
    if(!host)return;
    loadRoomMemory();host.replaceChildren();
    var recentId=recentRoomIds[0],recent=recentId&&onlineRooms.find(function(room){return room.id===recentId;});
    var followed=followedRoomIds.map(function(id){return onlineRooms.find(function(room){return room.id===id;});}).filter(Boolean);
    if(recent||recentId){
      var last=document.createElement('button');last.type='button';last.className='profile-room-shortcut';
      last.textContent='Son girdiğin oda · '+String(recent&&recent.name||recentRoomNames[recentId]||'VOXLİVE odası')+
        (recent?'':' · şu an açık değil');
      last.disabled=!recent;
      if(recent)last.addEventListener('click',function(){openRoom(recent);});host.appendChild(last);
    } else noRooms(host,'Son girdiğin açık oda burada görünür.');
    if(followed.length){
      followed.forEach(function(room){
        var item=document.createElement('button');item.type='button';item.className='profile-room-shortcut';
        item.textContent='Takip edilen · '+String(room.name||'VOXLİVE odası');
        item.addEventListener('click',function(){openRoom(room);});host.appendChild(item);
      });
    } else {
      var empty=document.createElement('p');empty.className='mini';empty.textContent='Henüz takip ettiğin açık oda yok.';host.appendChild(empty);
    }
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
    var card = document.createElement('article');
    card.className = 'live-room-card';
    var button = document.createElement('button');
    button.type = 'button';button.className='live-room-open';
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
    if (showPresence) {
      var info = document.createElement('small');
      info.className = 'live-room-presence';
      body.appendChild(info);
      if(!presenceCards.has(room.id))presenceCards.set(room.id,[]);
      presenceCards.get(room.id).push(info);
      renderPresenceCard(info,presence && presence[room.id]);
    }
    button.appendChild(cover);button.appendChild(body);
    button.addEventListener('click', function () { openRoom(room); });
    var follow=document.createElement('button');follow.type='button';follow.className='live-room-follow';
    function updateFollow(){var active=followedRoomIds.includes(room.id);follow.textContent=active?'Takipte ✓':'Takip et';follow.setAttribute('aria-pressed',String(active));}
    updateFollow();
    follow.addEventListener('click',function(event){
      event.stopPropagation();loadRoomMemory();
      if(followedRoomIds.includes(room.id))followedRoomIds=followedRoomIds.filter(function(id){return id!==room.id;});
      else followedRoomIds=[room.id].concat(followedRoomIds).slice(0,100);
      saveRoomMemory();updateFollow();renderProfileRooms();
      if(roomSort==='followed'||roomSort==='mine')render();
    });
    card.appendChild(button);card.appendChild(follow);
    return card;
  }
  function openRoom(room) {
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
        openRoom(room);
      });
      host.appendChild(control);
    });
    host.hidden=host.children.length===0;
  }
  function render() {
    loadRoomMemory();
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
      if(id==='live-rooms' && roomSort==='followed')rooms=rooms.filter(function(room){return followedRoomIds.includes(room.id);});
      if(id==='live-rooms' && roomSort==='mine'){
        rooms=rooms.filter(function(room){return room.createdBy===accountUid()||followedRoomIds.includes(room.id)||recentRoomIds.includes(room.id);});
        rooms.sort(function(a,b){
          var ai=recentRoomIds.indexOf(a.id),bi=recentRoomIds.indexOf(b.id);
          if(ai!==bi)return (ai<0?999:ai)-(bi<0?999:bi);
          var af=followedRoomIds.includes(a.id),bf=followedRoomIds.includes(b.id);
          return Number(bf)-Number(af);
        });
      }
      if (!rooms.length) {
        noRooms(host,id==='broadcast-rooms'?'Henüz görüntülü yayın yok.':
          id==='live-rooms'&&roomSort==='followed'?'Takip ettiğin açık oda yok. Bir oda kartından “Takip et” seçebilirsin.':
          id==='live-rooms'&&roomSort==='mine'?'Henüz açık bir odan yok. + düğmesiyle kendi odanı açabilirsin.':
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
    if(event.event==='voice-seats'&&event.roomId===activeRoomId&&Array.isArray(event.seats)){
      roomSeatAssignments=event.seats.filter(function(item){return item&&Number.isInteger(item.seatNo)&&typeof item.uid==='string';});
      renderVoiceSeats();
    } else if (event.event === 'member-blocks' && Array.isArray(event.uids)) {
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
      renderProfileRooms();
    } else if (event.event === 'room-created' && typeof event.roomId === 'string') {
      el('live-room-name').value = '';
      var native = bridge();
      if (native) native.enter(event.roomId);
    } else if (event.event === 'entered' && event.room && typeof event.room.id === 'string') {
      if(voiceBridge())voiceBridge().leave();
      voiceControls(false,false,'Ses kanalına henüz bağlanmadın.');
      activeRoomId = event.room.id;
      currentRoom=event.room;
      roomSeatAssignments=[];
      clearInterval(seatHeartbeat);seatHeartbeat=null;
      rememberRoom(event.room.id,event.room);
      minimized=false;
      currentModerator=false;
      document.body.classList.toggle('in-broadcast-stage',event.room.mediaMode==='broadcast');
      renderVoiceSeats();
      el('live-room-code').textContent='#'+String(activeRoomId).slice(0,6).toUpperCase();
      el('stage-owner-name').textContent=event.room.createdBy===accountUid()?'Sen · Oda sahibi':'Oda sahibi';
      el('live-room-title').textContent = String(event.room.name || 'Canlı oda').slice(0, 35);
      roomStatus('Mesajlara bağlanılıyor…');
      renderMessages([]);
      window.VOXLIVEUI.navigate('live-room');
    } else if (event.event === 'messages' && event.roomId === activeRoomId) {
      renderMessages(Array.isArray(event.messages) ? event.messages : []);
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
      roomStatus('Şikâyet kaydedildi. Yönetici inceleme ekranı henüz kurulmadı.');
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
    var capacity = Number(el('live-room-capacity').value) || 8;
    var secret = el('locked-room');
    var mediaMode = el('room-media-mode').value;
    if (!secret.value && !['call','broadcast'].includes(mediaMode)) { native.create(name, region, category, capacity); return; }
    if (mediaMode==='call' && secret.value.length<8) return status('Birebir görüşme için en az 8 karakterlik oda şifresi gir.');
    if (!window.VOXLIVECommunityUI) return status('Şifreli oda servisi kullanılamıyor.');
    var submit = this.querySelector('button[type="submit"]');
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      const result = await window.VOXLIVECommunityUI.request(mediaMode==='call'||mediaMode==='broadcast'?'createMediaRoom':'createLockedRoom',{name,region,category,capacity,mediaMode,password:secret.value});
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
  document.querySelector('.room-create-link').addEventListener('click',function(event){
    event.preventDefault();
    window.VOXLIVEUI.navigate('rooms');
    el('room-create-title').scrollIntoView({behavior:'smooth',block:'start'});
    el('live-room-name').focus({preventScroll:true});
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
  el('profile-create-room').addEventListener('click',function(){
    window.VOXLIVEUI.navigate('rooms');
    el('room-create-title').scrollIntoView({behavior:'smooth',block:'start'});
    el('live-room-name').focus({preventScroll:true});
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
    releaseVoiceSeat();
    voiceControls(false,false,'Ses kanalından ayrıldın.');
  });
  el('leave-live-room').addEventListener('click', function () {
    var native = bridge();
    if (native) native.leave();
    if(voiceBridge())voiceBridge().leave();
    releaseVoiceSeat();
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
  window.VOXLIVEReleaseSeat=releaseVoiceSeat;
  render();
  renderVoiceSeats();
  renderBlockedMembers();
})(window, document);
