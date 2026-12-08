/* VOXLIVE 0.14.9: safe profile service center.
 * Reads published gift catalog via existing authenticated native bridge.
 * Does not send gifts, transfer coins, create roles or simulate balances.
 */
(function(window, document) {
  'use strict';
  const el = id => document.getElementById(id);
  const host = el('vl149-service-panel');
  const heading = el('vl149-service-title');
  const notice = el('vl149-service-status');
  const cards = el('vl149-gift-list');
  const filters = el('vl149-gift-categories');
  const close = el('vl149-service-close');
  if (!host || !heading || !notice || !cards || !filters || !close) return;
  let revision = 0;
  const categories = Object.freeze({
    popular: 'Popüler', custom: 'Özel', luxury: 'Lüks',
    vip: 'VIP', event: 'Etkinlik'
  });
  const titles = Object.freeze({
    gifts: 'Hediye Mağazası', family: 'Aile Merkezi',
    agency: 'Ajans Merkezi', dealers: 'Coin Bayileri'
  });
  const descriptions = Object.freeze({
    family: 'Aile oluşturma ve aile üyeliği için sunucu bağlantısı henüz açılmadı. Bu bölüm işlem yapmaz.',
    agency: 'Ajans başvuruları ve yönetici yetkileri henüz bu uygulamada aktif değil. Yetkiler sunucudan doğrulanmadan verilmez.',
    dealers: 'Onaylı coin bayisi listesi henüz yayımlanmadı. VOXLİVE burada IBAN, ödeme veya coin transferi başlatmaz.'
  });

  function label(parent, text, type) {
    const node = document.createElement(type || 'span');
    node.textContent = text;
    parent.appendChild(node);
    return node;
  }

  function renderGifts(items, selected) {
    cards.replaceChildren();
    const filtered = selected === 'all'
      ? items : items.filter(item => item.category === selected);
    if (!filtered.length) {
      label(cards, 'Bu kategoride yayımlanmış hediye yok.', 'p');
      return;
    }
    filtered.forEach(item => {
      const card = document.createElement('article');
      card.className = 'vl149-gift-card';
      const image = typeof item.imageUrl === 'string' ? item.imageUrl : '';
      if (/^https:\/\/[A-Za-z0-9.-]+(?:\/[A-Za-z0-9\-._~%!$&'()*+,;=:@/]*)?$/.test(image)) {
        const picture = document.createElement('img');
        picture.src = image;
        picture.alt = '';
        picture.loading = 'lazy';
        picture.referrerPolicy = 'no-referrer';
        card.appendChild(picture);
      } else {
        const symbol = label(card, '🎁', 'span');
        symbol.className = 'vl149-gift-placeholder';
        symbol.setAttribute('aria-hidden', 'true');
      }
      label(card, String(item.name || 'Hediye').slice(0, 60), 'strong');
      const cost = Number(item.amount);
      label(card, Number.isFinite(cost) && cost >= 0
        ? cost.toLocaleString('tr-TR') + ' coin' : 'Fiyat açıklanmadı', 'small');
      const state = label(card, 'Gönderim kapalı', 'span');
      state.className = 'vl149-gift-disabled';
      cards.appendChild(card);
    });
  }

  async function openService(kind) {
    if (!Object.prototype.hasOwnProperty.call(titles, kind)) return;
    const current = ++revision;
    host.hidden = false;
    heading.textContent = titles[kind];
    cards.replaceChildren();
    filters.replaceChildren();
    filters.hidden = true;
    if (kind !== 'gifts') {
      notice.textContent = descriptions[kind];
      host.scrollIntoView?.({behavior:'smooth',block:'nearest'});
      return;
    }
    notice.textContent = 'Yayımlanmış hediyeler yükleniyor…';
    const app = window.VOXLIVECommunityUI;
    if (!window.VOXLIVEUI?.isAuthenticated?.() || !app ||
        typeof app.request !== 'function') {
      notice.textContent = 'Hediyeleri görmek için Android uygulamasında Google ile giriş yap.';
      return;
    }
    try {
      const result = await app.request('giftCatalog');
      if (current !== revision || host.hidden) return;
      const items = Array.isArray(result?.items) ? result.items.filter(x =>
        x && typeof x.name === 'string' && x.name.trim() &&
        Number.isFinite(Number(x.amount)) && Number(x.amount) >= 0
      ).slice(0, 50).map(x => ({
        name: x.name, amount: x.amount, imageUrl:x.imageUrl,
        category: Object.prototype.hasOwnProperty.call(categories,x.category)
          ? x.category : 'custom'
      })) : [];
      if (!items.length) {
        notice.textContent = 'Şu anda yayımlanmış hediye bulunmuyor.';
        return;
      }
      notice.textContent = items.length + ' yayımlanmış hediye · Gönderim henüz açık değil.';
      const choices = [['all','Tümü'],...Object.entries(categories).filter(([key]) =>
        items.some(item => item.category === key))];
      filters.hidden = false;
      choices.forEach(([key,title]) => {
        const button = label(filters,title,'button');
        button.type = 'button';
        button.setAttribute('aria-pressed',String(key==='all'));
        button.addEventListener('click',() => {
          Array.from(filters.children).forEach(control =>
            control.setAttribute('aria-pressed',String(control === button)));
          renderGifts(items,key);
        });
      });
      renderGifts(items,'all');
    } catch(error) {
      if (current === revision && !host.hidden) {
        notice.textContent = 'Hediye kataloğu alınamadı. İnternet bağlantını ve oturumunu kontrol et.';
      }
    }
  }

  document.querySelectorAll('[data-vl149-service]').forEach(control => {
    control.addEventListener('click',() => openService(control.getAttribute('data-vl149-service')));
  });
  close.addEventListener('click',() => {
    revision += 1;
    host.hidden = true;
    cards.replaceChildren();
    filters.replaceChildren();
    filters.hidden = true;
  });
})(window,document);
