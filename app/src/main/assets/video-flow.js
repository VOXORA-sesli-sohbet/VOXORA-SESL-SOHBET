(function () {
  'use strict';
  const main=document.querySelector('main');
  if(!main)return;
  const pages={
    following:{title:'Takip',body:'<div class="video-tabs"><button aria-pressed="true">Şu an odada</button><button>Takip ettiklerin</button></div><div class="video-empty"><span>♧</span><strong>Takip akışı</strong><p>Takip ettiğin canlı üyeler ve odalar burada görünür.</p><button class="outline" data-video-route="social">Üye ve oda keşfet</button></div>'},
    games:{title:'Şans Oyunları',body:'<div class="video-game-grid"><button data-video-game="Plinko"><small>ETKİLEŞİM</small><strong>Plinko</strong><span>🟣</span><b>Ücretsiz tur</b></button><button data-video-game="UEFA Çarkı"><small>POPÜLER</small><strong>UEFA Çarkı</strong><span>⚽</span><b>Ücretsiz tur</b></button><button data-video-game="Sanal Kupa"><small>ODA OYUNU</small><strong>Sanal Kupa</strong><span>🏆</span><b>Ücretsiz tur</b></button><button data-video-game="Roket"><small>HIZLI TUR</small><strong>Roket</strong><span>🚀</span><b>Ücretsiz tur</b></button></div><p class="video-disclaimer">Oyunlar ücretsiz eğlence turudur; coin yatırma, bahis ve ödül aktarımı yoktur.</p>'},
    levels:{title:'Seviye Merkezi',body:'<div class="video-level-card"><span class="video-level-number" id="video-level-number">—</span><strong id="video-level-status">Seviye bilgisi</strong><p id="video-level-detail">Hesap seviyesi sunucudan geldiğinde burada görünür.</p><div class="video-progress"><i></i></div></div><h2>Seviye Rozetleri</h2><div id="video-badges" class="video-badges"></div>'},
    backpack:{title:'Sırt Çantası',body:'<div class="video-tabs"><button aria-pressed="true">Çerçeve</button><button>Efekt</button><button>Rozet</button><button>Eşyalar</button></div><div class="video-empty"><span>🎒</span><strong>Envanter</strong><p>Hesabına tanımlı çerçeve ve efektler burada gösterilir.</p></div>'},
    store:{title:'Mağaza',body:'<div class="video-tabs"><button aria-pressed="true">Çerçeveler</button><button>Efektler</button><button>Rozetler</button><button>VIP</button></div><div class="video-store-grid"><article><span>🐺</span><strong>Kurt</strong><small>Profil çerçevesi</small><button class="outline">Önizle</button></article><article><span>🦁</span><strong>Kral Aslan</strong><small>Profil çerçevesi</small><button class="outline">Önizle</button></article><article><span>🐉</span><strong>3 Kafa Ejderha</strong><small>Profil çerçevesi</small><button class="outline">Önizle</button></article></div><p class="video-disclaimer">Mağaza ürünleri katalog yönetiminde yayınlandıktan sonra satın almaya açılır.</p>'},
    adminMenu:{title:'Yönetim',body:'<div class="video-admin-list"><button data-video-owner="catalog">▣ <span><strong>Mağaza Yönetimi</strong><small>Ürünler ve katalog</small></span>›</button><button data-video-owner="catalog">🎁 <span><strong>Hediye Yönetimi</strong><small>Hediye kataloğu</small></span>›</button><button data-video-owner="settings">▤ <span><strong>Banner Yönetimi</strong><small>Ana sayfa duyuruları</small></span>›</button><button data-video-owner="catalog">◈ <span><strong>Çerçeveler</strong><small>Profil ve giriş efektleri</small></span>›</button><button data-video-owner="rooms">⚽ <span><strong>Oda ve etkinlik yönetimi</strong><small>Oda kontrolleri</small></span>›</button><button data-video-owner="settings">✉ <span><strong>Sistem / Etkinlik mesajı</strong><small>Üyelere duyurular</small></span>›</button></div><p class="video-disclaimer">Yönetim işlemleri uygulama sahibi doğrulamasıyla açılır.</p>'}
  };
  let returnPage='profile';
  function createPages(){
    Object.entries(pages).forEach(([key,page])=>{
      const section=document.createElement('section');
      section.className='view video-reference-view';section.id='view-video-'+key;
      section.innerHTML='<header class="reference-page-heading"><button type="button" class="outline" data-video-back aria-label="Geri">‹</button><h1>'+page.title+'</h1></header>'+page.body;
      main.appendChild(section);
    });
    const game=document.createElement('section');
    game.className='view video-reference-view';game.id='view-video-game';
    game.innerHTML='<header class="reference-page-heading"><button type="button" class="outline" data-video-back aria-label="Geri">‹</button><h1 id="video-game-title">Oyun</h1></header><div class="video-game-board"><div id="video-game-result">Ücretsiz tur hazır</div><button class="primary" id="video-game-start">Turu başlat</button></div><p class="video-disclaimer">Bu tur coin harcamaz ve coin ödülü vermez.</p>';
    main.appendChild(game);
  }
  function showPage(id){
    document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id==='view-'+id));
    document.querySelectorAll('.nav [data-target]').forEach(b=>b.classList.toggle('active',b.dataset.target==='profile'));
    document.body.classList.remove('in-live-stage');
    window.scrollTo(0,0);
  }
  function addShortcuts(){
    const actions=document.querySelector('#view-profile .profile-actions');
    if(!actions)return;
    const entries=[['Oyun Merkezi','games'],['Sırt Çantası','backpack'],['Mağaza','store'],['Takip','following'],['Yönetim','adminMenu']];
    entries.forEach(([label,route])=>{
      const button=document.createElement('button');button.type='button';button.className='video-profile-shortcut';
      button.dataset.videoRoute=route;button.innerHTML='<span>'+({games:'🎮',backpack:'🎒',store:'🛍️',following:'♧',adminMenu:'🛡️'}[route])+'</span><b>'+label+'</b>';
      actions.appendChild(button);
    });
  }
  createPages();addShortcuts();
  document.addEventListener('click',event=>{
    const route=event.target.closest('[data-video-route]');
    if(route){returnPage=route.closest('.view')?.id.replace('view-','')||'profile';showPage('video-'+route.dataset.videoRoute);return;}
    if(event.target.closest('[data-video-back]')){showPage(returnPage);return;}
    const game=event.target.closest('[data-video-game]');
    if(game){returnPage='video-games';document.getElementById('video-game-title').textContent=game.dataset.videoGame;document.getElementById('video-game-result').textContent='Ücretsiz tur hazır';showPage('video-game');return;}
    const owner=event.target.closest('[data-video-owner]');
    if(owner){document.querySelector('[data-owner-tab="'+owner.dataset.videoOwner+'"]')?.click();document.getElementById('open-owner')?.click();return;}
  });
  document.getElementById('video-game-start').addEventListener('click',()=>{
    const game=document.getElementById('video-game-title').textContent;
    document.getElementById('video-game-result').textContent=game==='UEFA Çarkı'?'Sanal kura turu tamamlandı.':'Tur tamamlandı. Tekrar oynayabilirsin.';
  });
  document.querySelector('[data-room-sort="popular"]')?.addEventListener('click',()=>{});
  const level=document.getElementById('account-level')?.textContent||'';
  if(level&&!/—/.test(level)){
    document.getElementById('video-level-status').textContent=level;
    document.getElementById('video-level-detail').textContent='Profilindeki mevcut seviye';
  }
  const badges=document.getElementById('account-badges'), target=document.getElementById('video-badges');
  if(badges&&target&&badges.children.length)target.append(...Array.from(badges.children).map(x=>x.cloneNode(true)));
  const admin=document.getElementById('open-owner');
  if(admin){
    const shortcut=document.querySelector('[data-video-route="adminMenu"]');
    if(shortcut){
      shortcut.hidden=admin.hidden;
      new MutationObserver(()=>{shortcut.hidden=admin.hidden;}).observe(admin,{attributes:true,attributeFilter:['hidden']});
    }
  }
})();
