const el = id => document.getElementById(id);
const status = text => { el('status').textContent = text; };
const labels = {pending:'Bekliyor', resolved:'Sonuçlandı', dismissed:'Reddedildi'};
let access, selected, after, selectedPartner, selectedAccount, selectedRoom;
let dealerSaleRequest;
let revision = 0;
let catalogId;
let auditItems=[];

let request, userId;
function api(action, payload = {}) {
  return request(action, payload);
}

export function run(button, task) {
  return async event => {
    event?.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    status('');
    try {
      await task();
    } catch (error) {
      status(error.code?.startsWith('auth/') ? 'Kimlik doğrulanamadı. Kodu ve hesap ayarlarını kontrol et.' : error.message);
    } finally {
      button.disabled = false;
    }
  };
}

function selectTab(tab) {
  revision++;
  selected = null;
  el('detail').hidden = true;
  el('dashboard').hidden = tab !== 'dashboard';
  el('report-list').hidden = tab !== 'reports';
  for (const name of ['partners','rooms','accounts','staff','audit','catalog','features','settings','coins','dealer']) el(name).hidden = tab !== name;
  selectedPartner=selectedAccount=selectedRoom=null;
  el('partner-edit').hidden=el('dealer-stock-editor').hidden=true;
  el('account-result').hidden=true;
  el('room-result').hidden=true;
  for (const name of ['dashboard','reports','partners','rooms','accounts','staff','audit','catalog','features','settings','coins','dealer']) {
    const button = el(name+'-tab');
    if (name === tab) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  }
  return revision;
}

async function dashboard() {
  const current = selectTab('dashboard');
  el('health-metrics').hidden = true;
  el('cloud-quotas').hidden = true;
  el('owner-overview').hidden=el('owner-shortcuts').hidden=!can('manageStaff');
  if(can('manageStaff')){
    el('operations-metrics').replaceChildren();
    el('operations-status').textContent='Kullanım sayıları alınıyor…';
    void api('operatingMetrics').then(data=>{
      if(current!==revision)return;
      el('operations-status').textContent=data.network?'Anlık LiveKit ölçümü':'Anlık LiveKit ölçümü alınamadı.';
      const metrics=[
        ['Bugünkü kayıt',data.registrations[0]],['Son 7 gün kayıt',data.registrations[1]],
        ['Son 30 gün kayıt',data.registrations[2]],['Aktif medya odası',data.network?.rooms],
        ['Medya bağlantısı',data.network?.connections],['Medyadaki farklı üye',data.network?.unique],
        ['Dinleyici',data.network?.listeners],['Aktif yayın',data.network?.broadcasts],
        ['Yayın izleyicisi',data.network?.viewers]
      ];
      for(const [name,value] of metrics){
        const group=document.createElement('div'),term=document.createElement('dt'),count=document.createElement('dd');
        term.textContent=name;count.textContent=value==null?'—':value.toLocaleString('tr');
        group.append(term,count);el('operations-metrics').append(group);
      }
    }).catch(()=>{
      if(current===revision)el('operations-status').textContent='Kullanım sayıları alınamadı.';
    });
    el('owner-overview-status').textContent='Sahip özeti yükleniyor…';
    for(const key of ['bannedAccounts','assignedStaff','applications','openBroadcasts'])
      el('owner-'+key).textContent='—';
    void api('ownerOverview').then(data=>{
      if(current!==revision)return;
      el('owner-overview-status').textContent='';
      for(const key of ['bannedAccounts','assignedStaff','applications','openBroadcasts'])
        el('owner-'+key).textContent=data[key].toLocaleString('tr');
    }).catch(()=>{
      if(current===revision)el('owner-overview-status').textContent='Sahip özeti alınamadı.';
    });
  }
  el('health-status').textContent = 'Sunucu durumu alınıyor…';
  void api('health').then(metrics => {
    if (current !== revision) return;
    if (metrics.state === 'cloud-build') {
      el('health-status').textContent = 'LiveKit Cloud Build · Paket sınırları';
      el('cloud-minutes').textContent = metrics.limits.participantMinutes.toLocaleString('tr');
      el('cloud-traffic').textContent = metrics.limits.downstreamGb + ' GB';
      el('cloud-concurrent').textContent = metrics.limits.concurrentConnections.toLocaleString('tr');
      el('cloud-quotas').hidden = false;
      return;
    }
    if (metrics.state !== 'ok') {
      el('health-status').textContent = metrics.state === 'unconfigured' ? 'Ölçüm bağlantısı henüz yapılandırılmadı.'
        : metrics.state === 'stale' ? 'Son ölçüm güncel değil.' : 'Sunucu ölçümü alınamadı.';
      return;
    }
    el('health-metrics').hidden = false;
    const localDate = value => value ? new Date(value).toLocaleString('tr') : 'Yedek yok';
    el('health-status').textContent = 'Son ölçüm · ' + localDate(metrics.updatedAt);
    el('media-livekit').textContent = metrics.livekit ? 'Çalışıyor' : 'Durdu';
    el('media-proxy').textContent = metrics.proxy ? 'Çalışıyor' : 'Durdu';
    el('media-memory').textContent = '%' + metrics.memoryPercent;
    el('media-disk').textContent = '%' + metrics.diskPercent;
    el('media-load').textContent = String(metrics.load1);
    el('media-backup').textContent = localDate(metrics.lastBackup);
  }).catch(() => {
    if (current === revision) el('health-status').textContent = 'Sunucu ölçümü alınamadı.';
  });
  const data = await api('dashboard');
  if (current !== revision) return;
  for (const key of ['profiles','openRooms','reports']) el(key).textContent = data[key].toLocaleString('tr');
}

async function list(append = false) {
  const current = selectTab('reports');
  if (!append) { el('items').replaceChildren(); after = null; }
  el('more').hidden = true;
  const data = await api('list',{kind:el('kind').value,...(after ? {after} : {})});
  if (current !== revision) return;
  for (const report of data.reports) {
    const item = document.createElement('li');
    const info = document.createElement('span');
    const date = report.createdAt ? new Date(report.createdAt).toLocaleString('tr') : 'Tarih yok';
    info.textContent = `${date} · ${labels[report.status]} · ${report.room}`;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'İncele';
    button.addEventListener('click',run(button,() => openReport(report.report)));
    item.append(info,button);
    el('items').append(item);
  }
  if (!el('items').children.length) {
    const item = document.createElement('li');
    item.textContent = 'Bu türde şikâyet yok.';
    el('items').append(item);
  }
  after = data.after;
  el('more').hidden = !after;
}

async function openReport(report) {
  const current = ++revision;
  const result = await api('detail',{report});
  if (current !== revision) return;
  selected = result;
  el('detail-meta').textContent = `${labels[result.status]} · Oda ${result.room} · Hedef ${result.target}`;
  el('reported-text').hidden = result.kind !== 'message';
  el('reported-text').textContent = result.text || 'Bildirilen mesaj artık erişilebilir değil.';
  el('resolution').hidden = !result.note;
  el('resolution').textContent = result.note || '';
  el('decision').hidden = result.status !== 'pending' || !can('resolveReports');
  el('note').value = '';
  el('detail').hidden = false;
  el('detail-heading').focus();
}

function can(permission) {
  return access?.permissions.includes(permission) === true;
}

const followupNames={onboarding:'Başlangıç',active:'Aktif takip',paused:'Beklemede'};
const stageNames={new:'Yeni',contacted:'Görüşüldü',review:'Değerlendirmede',approved:'Onaylandı',declined:'Reddedildi'};
const roleNames={owner:'Uygulama Sahibi',superAdmin:'Süper Admin',admin:'Admin',manager:'Menajer',bd:'BD Ekibi',dealer:'Coin Bayisi',disabled:'Erişim kapalı'};
function record(host,text){
  const item=document.createElement('li');
  const name=document.createElement('span');
  name.textContent=text;
  item.appendChild(name);
  host.appendChild(item);
  return item;
}
async function partners(){
  const current=selectTab('partners');
  el('partners-title').textContent=can('assignedPartners')?'Atanmış ajans ve yayıncılar'
    :can('recruitPartners')?'Ajans ve yayıncı başvuruları':'Ajans ve yayıncılar';
  el('dealer-option').hidden=!can('managePartners');
  el('partner-create').hidden=!(can('managePartners')||can('recruitPartners'));
  const host=el('partner-items');host.replaceChildren();
  const result=await api('partnersList');
  if(current!==revision)return;
  if(!result.items.length)record(host,'Henüz kayıt yok.');
  for(const item of result.items){
    const tracking=!can('recruitPartners') && item.stage==='approved'
      ? [followupNames[item.managerStatus],item.nextMeeting].filter(Boolean).join(' · ') : '';
    const row=record(host,[({agency:'Ajans',publisher:'Yayıncı',dealer:'Coin bayisi'}[item.kind]),item.name,item.kind==='agency'?item.id:'',stageNames[item.stage],tracking]
      .filter(Boolean).join(' · '));
    const editable=!can('recruitPartners')||!['approved','declined'].includes(item.stage);
    if(!editable)continue;
    const button=document.createElement('button');
    button.type='button';button.textContent='Düzenle';
    button.addEventListener('click',()=>editPartner(item));
    row.appendChild(button);
  }
}
function editPartner(item){
  selectedPartner=item.id;
  el('partner-selected').textContent=item.name;
  const applicant=el('partner-applicant');
  applicant.textContent=[item.applicantUid,item.contact?'WhatsApp +'+item.contact:''].filter(Boolean).join(' · ');
  applicant.hidden=!applicant.textContent;
  const stock=el('dealer-stock-editor');
  stock.hidden=!(item.kind==='dealer'&&item.stage==='approved'&&can('manageStaff'));
  stock.reset();
  el('dealer-management-history').replaceChildren();
  if(!stock.hidden){
    el('dealer-stock-view').textContent='Stok yükleniyor…';
    void Promise.all([api('dealerStock',{dealerId:item.id}),api('dealerHistory',{dealerId:item.id})]).then(([result,history])=>{
      if(selectedPartner!==item.id)return;
      el('dealer-stock-view').textContent=result.balance.toLocaleString('tr')+' coin';
      const host=el('dealer-management-history');
      if(!history.items.length)record(host,'Henüz satış yok.');
      for(const row of history.items){
        const date=row.at?new Date(row.at).toLocaleString('tr'):'';
        record(host,[date,row.buyer?'Alıcı '+row.buyer:'',row.amount.toLocaleString('tr')+' coin',row.reason].filter(Boolean).join(' · '));
      }
    }).catch(error=>{if(selectedPartner===item.id)status(error.message);});
  }
  const assigned=can('assignedPartners'), management=can('managePartners');
  for(const id of ['partner-stage','partner-stage-label'])el(id).hidden=assigned;
  for(const id of ['partner-manager','partner-manager-label'])el(id).hidden=!management;
  const stages=Object.keys(stageNames).filter(key=>management||!['approved','declined'].includes(key));
  const select=el('partner-stage');select.replaceChildren();
  for(const value of stages){
    const option=document.createElement('option');option.value=value;option.textContent=stageNames[value];
    select.appendChild(option);
  }
  select.value=item.stage;
  el('partner-manager').value=item.managerUid||'';
  el('partner-agency-label').hidden=el('partner-agency').hidden=!management||item.kind!=='publisher';
  el('partner-agency').value=item.agencyId||'';
  el('manager-tracking').hidden=!assigned;
  el('manager-status').value=item.managerStatus||'onboarding';
  el('manager-meeting').value=item.nextMeeting||'';
  el('partner-note-label').textContent=assigned?'Menajer notu':'Başvuru ve görüşme notu';
  el('partner-note').value=(assigned?item.managerNote:item.intakeNote)||'';
  el('partner-edit').hidden=false;
  el('partner-note').focus();
}
async function staff(){
  const current=selectTab('staff');
  const host=el('staff-items');host.replaceChildren();
  const result=await api('staffList');
  if(current!==revision)return;
  if(!result.items.length)record(host,'Panelden atanmış ekip üyesi yok.');
  for(const item of result.items)record(host,(item.publicId?'ID '+item.publicId+' · ':'')+item.uid+' · '+(roleNames[item.role]||'Bilinmiyor')+(item.dealerId?' · Bayi '+item.dealerId:''));
}
const auditLabels={
  'staff.role':'Ekip yetkisi değişti','account.ban':'Hesap banlandı','account.unban':'Ban kaldırıldı',
  'coin.grant':'Coin yükleme talebi','coin.approve':'Coin yüklemesi onaylandı',
  'catalog.save':'Katalog kaydı değişti','settings.update':'Sistem ayarları değişti',
  'room.close':'Oda veya yayın kapatıldı','partner.create':'Başvuru kaydı açıldı',
  'partner.update':'Başvuru güncellendi','report.read':'Şikâyet incelendi','report.resolve':'Şikâyet sonuçlandı'
};
const modeNames={voice:'Sesli oda',call:'Görüntülü görüşme',broadcast:'Canlı yayın'};
function showRoom(room){
  selectedRoom=room;
  el('room-name').textContent=room.name;
  el('room-state').textContent=[
    room.id,modeNames[room.mode],room.status==='open'?'Açık':'Kapalı',
    room.locked?'Şifreli':'Herkese açık',room.ownerUid?'Sahip UID '+room.ownerUid:''
  ].filter(Boolean).join(' · ');
  el('room-participant-items').replaceChildren();
  el('room-participants').hidden=room.status!=='open'||room.mode==='call';
  el('room-reason').value='';
  el('room-decision').hidden=room.status!=='open';
  el('room-result').hidden=false;
  el('room-name').focus();
}
async function rooms(){
  const current=selectTab('rooms');
  const host=el('room-items');host.replaceChildren();
  el('rooms-limit').hidden=true;
  const data=await api('roomsList',{status:el('rooms-status').value});
  if(current!==revision)return;
  el('rooms-limit').hidden=!data.limited;
  if(!data.items.length)record(host,'Bu durumda oda yok.');
  for(const room of data.items){
    const row=record(host,room.name+' · '+modeNames[room.mode]+' · '+room.id);
    const button=document.createElement('button');
    button.type='button';button.textContent='İncele';
    button.addEventListener('click',()=>showRoom(room));
    row.appendChild(button);
  }
}
function accounts(){
  selectTab('accounts');
}
async function lookupAccount(uid){
  const current=revision;
  selectedAccount=null;
  el('account-result').hidden=true;
  const account=await api('accountDetail',{uid});
  if(revision!==current)return;
  selectedAccount=account;
  el('account-name').textContent=account.name+' · '+account.uid;
  el('account-state').textContent=account.banned?'VOXLİVE erişimi askıda.'
    :account.authDisabled?'Firebase hesabı dışarıdan devre dışı bırakılmış.':'VOXLİVE erişimi açık.';
  if(account.protected)el('account-state').textContent+=' Etkin ekip veya sahip hesabı korunuyor.';
  el('account-decision').hidden=account.protected&&!account.banned;
  el('account-submit').textContent=account.banned?'Banı kaldır':'Ban ver';
  if(account.banned && account.expiresAt)el('account-state').textContent+=' Bitiş: '+new Date(account.expiresAt).toLocaleString('tr');
  el('ban-duration').hidden=account.banned;
  el('ban-period').value='day';
  syncBanCalendar();
  el('account-reason').value='';
  el('account-result').hidden=false;
}

function syncBanCalendar(){
  const custom=!el('ban-duration').hidden && el('ban-period').value==='custom';
  el('ban-calendar').hidden=!custom;
  el('ban-end').required=custom;
}

function editCatalog(item){
  catalogId=item?.id;
  el('catalog-editor').reset();
  el('catalog-preview').hidden=true;
  el('catalog-preview-image').removeAttribute('src');
  el('catalog-mode').textContent=item?'Kaydı düzenle':'Yeni kayıt';
  if(!item)return;
  el('catalog-category').value=item.category||'custom';
  el('catalog-diamonds').value=item.diamondReward??0;
  el('catalog-points').value=item.eventPoints??0;
  el('catalog-animation').value=item.animationUrl||'';
  for(const [id,value] of [['catalog-start',item.startsAt],['catalog-end',item.endsAt]]){
    const date=new Date(value);
    if(Number.isFinite(value))el(id).value=new Date(value-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
  }
  el('catalog-paused').checked=item.paused===true;
  el('catalog-rewards').value=(item.rewards||[]).join('\n');
  Array.from(el('catalog-gifts').options).forEach(option=>{option.selected=(item.giftIds||[]).includes(option.value);});
  el('catalog-tier').value=item.tier??0;
  for(const [field,key] of Object.entries({name:'name',description:'description',image:'imageUrl',
    amount:'amount',price:'priceMinor',days:'durationDays',state:'state'}))
    el('catalog-'+field).value=item[key];
}

async function catalog(){
  const current=selectTab('catalog');
  const kind=el('catalog-kind').value;
  const host=el('catalog-items');host.replaceChildren();
  el('catalog-editor').hidden=true;
  el('catalog-publish').disabled=!['gift','entryEffect','profileFrame','vip','svip','nobility','event','badge'].includes(kind);
  el('catalog-category-field').hidden=kind!=='gift';
  el('catalog-tier-field').hidden=!['vip','svip','nobility'].includes(kind);
  el('catalog-image').required=['entryEffect','profileFrame'].includes(kind);
  el('catalog-event-field').hidden=kind!=='event';
  el('catalog-start').required=el('catalog-end').required=kind==='event';
  el('catalog-amount-label').textContent=kind==='badge'?'Karizma eşiği':'Coin miktarı';
  editCatalog();
  const [data,gifts]=await Promise.all([api('catalogList',{kind}),kind==='event'?api('catalogList',{kind:'gift'}):null]);
  if(current!==revision)return;
  const choices=(gifts?.items||[]).map(gift=>new Option(gift.name,gift.id));
  el('catalog-gifts').replaceChildren(...choices);
  el('catalog-editor').hidden=false;
  const states={draft:'Taslak',published:'Önizlemede',archived:'Arşiv'};
  if(data.limited)record(host,'İlk 50 kayıt gösteriliyor.');
  if(!data.items.length)record(host,'Bu türde kayıt yok.');
  for(const item of data.items){
    const row=record(host,item.name+' · '+states[item.state]);
    const button=document.createElement('button');
    button.type='button';button.textContent='Düzenle';
    button.addEventListener('click',()=>{editCatalog(item);el('catalog-name').focus();});
    row.append(button);
  }
}

async function features(){
  const current=selectTab('features');
  const host=el('features-groups');
  host.replaceChildren();
  const result=await api('featureList');
  if(current!==revision)return;
  el('features-count').textContent=result.count.toLocaleString('tr')+' yetki';
  const query=el('features-search').value.trim().toLocaleLowerCase('tr');
  for(const group of result.groups){
    const items=group.features.filter(item=>
      !query || (item.label+' '+item.key).toLocaleLowerCase('tr').includes(query));
    if(!items.length)continue;
    const section=document.createElement('section');section.className='feature-group';
    const heading=document.createElement('h2');heading.textContent=group.label;
    const grid=document.createElement('div');grid.className='feature-grid';
    for(const item of items){
      const row=document.createElement('div');row.className='feature-item';
      const tick=document.createElement('span');tick.textContent='✓';tick.setAttribute('aria-label','OWNER yetkisi açık');
      const text=document.createElement('span');
      const name=document.createElement('strong');name.textContent=item.label;
      const key=document.createElement('code');key.textContent=item.key;
      text.append(name,key);row.append(tick,text);grid.append(row);
    }
    section.append(heading,grid);host.append(section);
  }
  if(!host.children.length)record(host,'Arama sonucunda yetki bulunamadı.');
}

let coinRequest,dealerRequest;

async function dealerPortal(){
  const current=selectTab('dealer');
  const host=el('dealer-history');host.replaceChildren();
  const dealerId=access?.dealerId||'';
  el('dealer-id-status').textContent=dealerId?'Atanmış bayi kaydı: '+dealerId:'Bu hesabın onaylı bayi kaydı atanmamış.';
  el('dealer-stock-balance').textContent='Yükleniyor…';
  if(!dealerId){el('dealer-stock-balance').textContent='—';return;}
  const [stock,history]=await Promise.all([api('dealerStock'),api('dealerHistory')]);
  if(current!==revision)return;
  el('dealer-stock-balance').textContent=(stock.balance||0).toLocaleString('tr');
  if(!history.items.length)record(host,'Henüz coin satışı yok.');
  for(const item of history.items){
    const date=item.at?new Date(item.at).toLocaleString('tr'):'';
    record(host,[date,item.buyer?'Alıcı '+item.buyer:'',item.amount.toLocaleString('tr')+' coin','Kalan stok '+item.balance.toLocaleString('tr'),item.reason].filter(Boolean).join(' · '));
  }
}

async function coins(){
  const current=selectTab('coins');
  const host=el('coin-pending');
  host.replaceChildren();
  el('coin-form').hidden=!can('manageStaff');
  const result=await api('coinPending');
  if(current!==revision)return;
  if(!result.items.length)record(host,'Bekleyen coin işlemi yok.');
  for(const item of result.items){
    const row=record(host,item.uid+' · '+item.amount.toLocaleString('tr')+' coin · '+item.reason);
    if(item.requestedBy===userId)continue;
    const button=document.createElement('button');
    button.type='button';button.textContent='Onayla';
    button.addEventListener('click',run(button,async ()=>{
      if(!window.confirm(item.uid+' hesabına '+item.amount+' coin yüklemeyi onaylıyor musun?'))return;
      await api('coinApprove',{id:item.id});
      if(current===revision){await coins();status('Coin yüklemesi onaylandı.');}
    }));
    row.append(button);
  }
}

async function settings(){
  const current=selectTab('settings');
  el('settings-form').hidden=el('announcement-form').hidden=true;
  const data=await api('settingsGet');
  if(current!==revision)return;
  el('setting-dealer').checked=data.dealerEnabled===true;
  el('setting-agency').checked=data.agencyEnabled!==false;
  el('setting-maintenance').checked=data.maintenance;
  el('setting-voice').checked=data.voiceEnabled;
  el('setting-broadcast').checked=data.broadcastEnabled;
  el('setting-version').value=data.minVersion;
  el('setting-notice').value=data.notice;
  el('setting-announcement').value=data.announcement||'';
  el('announcement-reason').value='';
  el('announcement-form').hidden=false;
  el('setting-reason').value='';
  el('settings-form').hidden=false;
}

async function audit(){
  const current=selectTab('audit');
  const host=el('audit-items');host.replaceChildren();
  const result=await api('auditList');
  if(current!==revision)return;
  auditItems=result.items;
  el('audit-filter').value='';
  filterAudit();
}

function filterAudit(){
  const host=el('audit-items');
  host.replaceChildren();
  const query=el('audit-filter').value.trim().toLocaleLowerCase('tr');
  const matches=auditItems.map(item=>{
    const at=item.at?new Date(item.at).toLocaleString('tr'):'';
    return [at,auditLabels[item.action]||item.action,item.actorUid,item.target,item.reason].filter(Boolean).join(' · ');
  }).filter(line=>line.toLocaleLowerCase('tr').includes(query));
  if(!matches.length)record(host,'Kayıt bulunamadı.');
  for(const line of matches)record(host,line);
}

export function resetWorkspace() {
  revision++;
  userId = access = selected = selectedPartner = selectedAccount = selectedRoom = null;
  for (const list of ['partner-items','staff-items','audit-items','room-items','search-results','catalog-items','features-groups']) el(list).replaceChildren();
  for (const form of ['partner-create','partner-edit','dealer-stock-editor','staff-form','account-lookup','account-decision','room-lookup','room-decision','account-search','catalog-editor','settings-form','announcement-form']) el(form).reset();
  el('staff-dealer-field').hidden=true;
  el('dealer-stock-balance').textContent='—';
  el('dealer-id-status').textContent='';
  el('dealer-history').replaceChildren();
  el('dealer-sale-form').reset();
  auditItems=[];
  coinRequest=dealerRequest=undefined;
  dealerSaleRequest=undefined;
  el('coin-form').reset();
  el('coin-balance').textContent='';
  el('coin-history').replaceChildren();
  el('coin-pending').replaceChildren();
  el('audit-filter').value='';
  el('workspace').hidden = true;
  el('detail').hidden = true;
  el('mfa').hidden = true;
  el('items').replaceChildren();
  for (const key of ['profiles','openRooms','reports']) el(key).textContent = '—';
  for (const key of ['note','code']) el(key).value = '';
  for (const key of ['detail-meta','reported-text','resolution']) el(key).textContent = '';
}


export async function openWorkspace(session, uid) {
  access = session;
  userId = uid;
  el('staff-role-label').textContent = access.roleName;
  el('dashboard-tab').hidden = !can('viewDashboard');
  el('reports-tab').hidden = !can('reviewReports');
  el('partners-tab').hidden = !(can('managePartners') || can('assignedPartners') || can('recruitPartners'));
  el('rooms-tab').hidden = !can('moderateRooms');
  el('accounts-tab').hidden = !can('moderateAccounts');
  el('staff-tab').hidden = !can('manageStaff');
  el('audit-tab').hidden = !can('reviewAudit');
  el('coins-tab').hidden = !['owner','superAdmin'].includes(access.role);
  el('dealer-tab').hidden = !can('dealerService');
  el('catalog-tab').hidden = el('settings-tab').hidden = !can('manageStaff');
  el('features-tab').hidden = !can('manageStaff');
  el('workspace').hidden = false;
  if (can('viewDashboard')) await dashboard();
  else if (can('reviewReports')) await list();
  else if (can('dealerService')) await dealerPortal();
  else await partners();
}

export function bindWorkspace(transport) {
  document.querySelectorAll('[data-owner-tab]').forEach(button=>{
    button.addEventListener('click',()=>el(button.dataset.ownerTab+'-tab').click());
  });
  request = transport;
  el('dashboard-tab').addEventListener('click',run(el('dashboard-tab'),dashboard));
  el('reports-tab').addEventListener('click',run(el('reports-tab'),() => list()));
  for(const [tab,task] of Object.entries({partners,rooms,accounts,staff,audit,catalog,features,settings,coins,dealer:dealerPortal})){
    const control=el(tab+'-tab');control.addEventListener('click',run(control,task));
  }
  el('features-search').addEventListener('input',()=>{if(!el('features').hidden)void features();});
  el('partner-create').addEventListener('submit',run(el('partner-create').querySelector('button'),async ()=>{
    await api('partnerCreate',{name:el('partner-name').value,kind:el('partner-kind').value,note:el('partner-intake').value});
    el('partner-create').reset();
    await partners();
  }));
  el('dealer-stock-editor').addEventListener('submit',run(el('dealer-stock-editor').querySelector('button'),async ()=>{
    const dealerId=selectedPartner;
    if(!dealerId)return;
    const amount=el('dealer-stock-amount').valueAsNumber,reason=el('dealer-stock-reason').value.trim();
    if(!Number.isSafeInteger(amount)||amount===0)throw new Error('Sıfırdan farklı bir coin miktarı gir.');
    if(!window.confirm(amount.toLocaleString('tr')+' coin stok hareketi onaylansın mı?'))return;
    const key=JSON.stringify([dealerId,amount,reason]);
    if(dealerRequest?.key!==key)dealerRequest={key,id:crypto.randomUUID()};
    const result=await api('dealerAdjust',{id:dealerRequest.id,dealerId,amount,reason});
    dealerRequest=undefined;
    if(selectedPartner!==dealerId)return;
    el('dealer-stock-view').textContent=result.balance.toLocaleString('tr')+' coin';
    el('dealer-stock-editor').reset();
  }));
  el('partner-edit').addEventListener('submit',run(el('partner-edit').querySelector('button'),async ()=>{
    if(!selectedPartner)return;
    const data={id:selectedPartner,note:el('partner-note').value};
    if(can('assignedPartners')){
      data.managerStatus=el('manager-status').value;
      data.nextMeeting=el('manager-meeting').value;
    } else data.stage=el('partner-stage').value;
    if(can('managePartners'))data.managerUid=el('partner-manager').value.trim();
    if(!el('partner-agency').hidden)data.agencyId=el('partner-agency').value.trim();
    await api('partnerUpdate',data);
    await partners();
  }));
  el('rooms-status').addEventListener('change',run(el('rooms-tab'),rooms));
  el('room-lookup').addEventListener('submit',run(el('room-lookup').querySelector('button'),async ()=>{
    const current=revision;
    const result=await api('roomDetail',{id:el('room-uid').value.trim()});
    if(current===revision)showRoom(result);
  }));
  el('room-participants').addEventListener('click',run(el('room-participants'),async ()=>{
    const room=selectedRoom,current=revision;
    if(!room)return;
    const host=el('room-participant-items');
    host.replaceChildren();
    const result=await api('roomParticipants',{id:room.id});
    if(current!==revision||selectedRoom!==room)return;
    const roles={owner:'Oda sahibi',moderator:'Moderatör',speaker:'Konuşmacı',listener:'Dinleyici'};
    if(!result.items.length)record(host,'Aktif katılımcı yok.');
    if(result.limited)record(host,'İlk 50 katılımcı gösteriliyor.');
    for(const person of result.items){
      const row=record(host,person.name+' · '+roles[person.role]);
      if(!person.removableUid)continue;
      const button=document.createElement('button');
      button.type='button';
      button.textContent='Oturumdan çıkar';
      button.addEventListener('click',run(button,async ()=>{
        if(selectedRoom!==room||current!==revision)return;
        const reason=window.prompt(person.name+' adlı katılımcıyı çıkarma gerekçesi');
        if(reason===null||selectedRoom!==room||current!==revision)return;
        const result=await api('roomRemoveParticipant',{id:room.id,uid:person.removableUid,reason:reason.trim()});
        if(selectedRoom!==room||current!==revision)return;
        row.remove();
        status(result.removed?'Katılımcı oturumdan çıkarıldı.':'Katılımcı artık oturumda görünmüyor.');
      }));
      row.appendChild(button);
    }
  }));
  el('room-decision').addEventListener('submit',run(el('room-decision').querySelector('button'),async ()=>{
    const room=selectedRoom;
    if(!room)return;
    const result=await api('roomClose',{id:room.id,reason:el('room-reason').value});
    if(selectedRoom?.id!==room.id)return;
    await rooms();
    status(result.mediaClosed?'Oda kapatıldı.':'Oda kaydı kapatıldı. Medya oturumunun kapandığı henüz doğrulanmadı.');
  }));
  el('account-lookup').addEventListener('submit',run(el('account-lookup').querySelector('button'),async ()=>{
    await lookupAccount(el('account-uid').value.trim());
  }));
  el('audit-filter').addEventListener('input',filterAudit);
  el('ban-period').addEventListener('change',syncBanCalendar);
  el('account-search').addEventListener('submit',run(el('account-search').querySelector('button'),async ()=>{
    const current=revision,host=el('search-results');
    host.replaceChildren();
    const result=await api('accountSearch',{name:el('search-name').value});
    if(current!==revision)return;
    if(!result.items.length)record(host,'Kullanıcı bulunamadı.');
    for(const item of result.items){
      const row=record(host,item.name+' · '+item.uid);
      const button=document.createElement('button');
      button.type='button';button.textContent='Hesabı aç';
      button.addEventListener('click',run(button,()=>lookupAccount(item.uid)));
      row.append(button);
    }
  }));
  el('catalog-kind').addEventListener('change',run(el('catalog-tab'),catalog));
  el('catalog-preview-button').addEventListener('click',run(el('catalog-preview-button'),()=>{
    let url;
    try { url=new URL(el('catalog-image').value); } catch { throw new Error('Geçerli bir HTTPS görsel adresi gir.'); }
    if(url.protocol!=='https:'||url.username||url.password)throw new Error('Geçerli bir HTTPS görsel adresi gir.');
    const kind=el('catalog-kind').value;
    const preview=el('catalog-preview'),image=el('catalog-preview-image');
    preview.dataset.kind=kind;
    el('catalog-preview-avatar').hidden=kind!=='profileFrame';
    el('catalog-preview-caption').textContent=el('catalog-name').value.trim()||'Görsel önizleme';
    image.src=url.href;
    preview.hidden=false;
    if(kind==='entryEffect'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
      image.animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:400});
  }));
  el('catalog-preview-image').addEventListener('error',()=>{
    el('catalog-preview').hidden=true;
    status('Görsel yüklenemedi. Adresin tarayıcıdan açıldığını kontrol et.');
  });
  el('catalog-new').addEventListener('click',()=>editCatalog());
  el('catalog-editor').addEventListener('submit',run(el('catalog-save'),async ()=>{
    const current=revision;
    const kind=el('catalog-kind').value;
    const schedule=kind==='event'?{
      startsAt:new Date(el('catalog-start').value).getTime(),endsAt:new Date(el('catalog-end').value).getTime(),
      paused:el('catalog-paused').checked,rewards:el('catalog-rewards').value,
      giftIds:Array.from(el('catalog-gifts').selectedOptions,option=>option.value)
    }:{};
    await api('catalogSave',{
      ...schedule,eventPoints:el('catalog-points').valueAsNumber,animationUrl:el('catalog-animation').value,
      id:catalogId,category:el('catalog-category').value,kind:el('catalog-kind').value,name:el('catalog-name').value,
      diamondReward:el('catalog-diamonds').valueAsNumber,tier:el('catalog-tier').valueAsNumber,
      description:el('catalog-description').value,imageUrl:el('catalog-image').value,
      amount:el('catalog-amount').valueAsNumber,priceMinor:el('catalog-price').valueAsNumber,
      durationDays:el('catalog-days').valueAsNumber,state:el('catalog-state').value
    });
    if(current===revision){await catalog();status('Katalog kaydı kaydedildi.');}
  }));
  el('coin-lookup').addEventListener('click',run(el('coin-lookup'),async ()=>{
    const current=revision,uid=el('coin-uid').value.trim();
    const result=await api('coinWallet',{uid});
    if(current!==revision||el('coin-uid').value.trim()!==uid)return;
    el('coin-balance').textContent=result.balance.toLocaleString('tr')+' coin · '+(result.diamonds??0).toLocaleString('tr')+' elmas';
    const host=el('coin-history');
    host.replaceChildren();
    const labels={owner_credit:'Coin yükleme',dealer_recharge:'Bayi yüklemesi',gift_sent:'Gönderilen hediye',gift_received:'Alınan hediye'};
    const items=[...(result.entries||[]).map(entry=>({...entry,unit:'coin'})),
      ...(result.diamondEntries||[]).map(entry=>({...entry,unit:'elmas'}))];
    items.sort((a,b)=>(b.time||0)-(a.time||0));
    if(!items.length)record(host,'Cüzdan hareketi yok.');
    for(const entry of items.slice(0,20)){
      const time=entry.time?new Date(entry.time).toLocaleString('tr-TR'):'';
      const amount=(entry.amount>0?'+':'')+entry.amount.toLocaleString('tr')+' '+entry.unit;
      record(host,[labels[entry.type]||'Cüzdan hareketi',entry.name,amount,time].filter(Boolean).join(' · '));
    }
  }));
  el('coin-uid').addEventListener('input',()=>{
    el('coin-balance').textContent='';
    el('coin-history').replaceChildren();
  });
  el('coin-form').addEventListener('submit',run(el('coin-submit'),async ()=>{
    const current=revision;
    const fields={uid:el('coin-uid').value.trim(),amount:el('coin-amount').valueAsNumber,reason:el('coin-reason').value.trim()};
    const key=JSON.stringify(fields);
    if(coinRequest?.key!==key){
      if(!window.confirm(fields.uid+' hesabına '+fields.amount+' coin yüklemek istiyor musun?'))return;
      coinRequest={key,id:crypto.randomUUID()};
    }
    const result=await api('coinGrant',{...fields,id:coinRequest.id});
    coinRequest=undefined;
    if(current===revision){
      el('coin-form').reset();el('coin-balance').textContent='';el('coin-history').replaceChildren();
      await coins();
      status(result.status==='pending'?'Coin işlemi ikinci onayı bekliyor.':'Coin yüklemesi kaydedildi.');
    }
  }));
  el('announcement-form').addEventListener('submit',run(el('announcement-save'),async ()=>{
    const current=revision;
    const data=await api('announcementSave',{
      announcement:el('setting-announcement').value,reason:el('announcement-reason').value
    });
    if(current!==revision)return;
    el('setting-announcement').value=data.announcement;
    el('announcement-reason').value='';
    status(data.announcement?'Duyuru Keşfet’te yayınlandı.':'Duyuru yayından kaldırıldı.');
  }));
  el('settings-form').addEventListener('submit',run(el('settings-save'),async ()=>{
    const current=revision;
    await api('settingsSave',{dealerEnabled:el('setting-dealer').checked,agencyEnabled:el('setting-agency').checked,maintenance:el('setting-maintenance').checked,
      voiceEnabled:el('setting-voice').checked,broadcastEnabled:el('setting-broadcast').checked,
      minVersion:el('setting-version').valueAsNumber,notice:el('setting-notice').value,reason:el('setting-reason').value});
    if(current===revision){await settings();status('Sistem ayarları kaydedildi.');}
  }));
  el('account-decision').addEventListener('submit',run(el('account-submit'),async ()=>{
    const account=selectedAccount;
    if(!account)return;
    const result=await api(account.banned?'accountUnban':'accountBan',{
      uid:account.uid,reason:el('account-reason').value,
      ...(!account.banned?{
        duration:el('ban-period').value,
        ...(el('ban-period').value==='custom'?{expiresAt:new Date(el('ban-end').value).toISOString()}:{})
      }:{})
    });
    if(selectedAccount?.uid!==account.uid)return;
    await lookupAccount(account.uid);
    status(result.banned
      ? result.roomsUpdated?'Hesap askıya alındı.':'Hesap askıya alındı. Aktif ses bağlantısı henüz doğrulanamadı.'
      :'VOXLİVE banı kaldırıldı.');
  }));
  el('staff-role').addEventListener('change',()=>{el('staff-dealer-field').hidden=el('staff-role').value!=='dealer';});
  el('dealer-sale-form').addEventListener('submit',run(el('dealer-sale-form').querySelector('button'),async ()=>{
    const buyer=el('dealer-buyer').value.trim(),amount=el('dealer-sale-amount').valueAsNumber,reason=el('dealer-sale-reason').value.trim();
    if(!Number.isSafeInteger(amount)||amount<1)throw new Error('Pozitif tam coin miktarı gir.');
    const key=JSON.stringify([buyer,amount,reason]);
    if(dealerSaleRequest?.key!==key)dealerSaleRequest={key,id:crypto.randomUUID()};
    if(!window.confirm(buyer+' kullanıcısına '+amount.toLocaleString('tr')+' coin yüklensin ve bayi stoğundan düşülsün mü?'))return;
    const result=await api('dealerSale',{id:dealerSaleRequest.id,buyer,amount,reason});
    dealerSaleRequest=undefined;
    el('dealer-sale-form').reset();
    status('Coin yüklendi. Bayi stoğu: '+result.balance.toLocaleString('tr'));
    await dealerPortal();
  }));
  el('staff-form').addEventListener('submit',run(el('staff-form').querySelector('button'),async ()=>{
    const role=el('staff-role').value;
    await api('staffSet',{uid:el('staff-uid').value,role,dealerId:role==='dealer'?el('staff-dealer-id').value.trim():undefined,reason:el('staff-reason').value});
    el('staff-form').reset();
    el('staff-dealer-field').hidden=true;
    await staff();
  }));
  el('kind').addEventListener('change',run(el('reports-tab'),() => list()));
  el('more').addEventListener('click',run(el('more'),() => list(true)));
  el('decision').addEventListener('submit',run(el('decision').querySelector('button'),async () => {
    const report = selected?.report;
    if (!report) return;
    await api('resolve',{report,status:el('outcome').value,note:el('note').value});
    if (selected?.report === report) await openReport(report);
  }));
}
