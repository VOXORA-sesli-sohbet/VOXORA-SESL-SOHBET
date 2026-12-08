import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {
  getAuth, setPersistence, inMemoryPersistence, GoogleAuthProvider, signInWithPopup,
  onAuthStateChanged, signOut, getMultiFactorResolver, PhoneAuthProvider,
  PhoneMultiFactorGenerator, TotpMultiFactorGenerator, RecaptchaVerifier
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';

const el = id => document.getElementById(id);
const status = text => { el('status').textContent = text; };
const labels = {pending:'Bekliyor', resolved:'Sonuçlandı', dismissed:'Reddedildi'};
let auth, claims, resolver, verificationId, verifier, selected, after;
let revision = 0;

async function api(action, payload = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error('Oturum aç.');
  const token = await user.getIdToken();
  const response = await fetch('./api', {
    method:'POST',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({action,...payload})
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'İşlem tamamlanamadı.');
  if (auth.currentUser !== user) throw new Error('Oturum sona erdi.');
  return result;
}

function run(button, task) {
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
  for (const name of ['dashboard','reports']) {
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
  return claims?.superAdmin === true || claims?.[permission] === true;
}

function resetSession() {
  revision++;
  claims = selected = resolver = verificationId = null;
  verifier?.clear();
  verifier = null;
  el('workspace').hidden = true;
  el('detail').hidden = true;
  el('mfa').hidden = true;
  el('items').replaceChildren();
  for (const key of ['profiles','openRooms','reports']) el(key).textContent = '—';
  for (const key of ['note','code']) el(key).value = '';
  for (const key of ['detail-meta','reported-text','resolution']) el(key).textContent = '';
}

try {
  const config = await fetch('./config').then(response => response.json());
  if (!config.apiKey || !config.authDomain) throw new Error('Yönetim panelinin Firebase Web ayarları eksik.');
  auth = getAuth(initializeApp(config));
  await setPersistence(auth,inMemoryPersistence);
  onAuthStateChanged(auth,async user => {
    resetSession();
    status('');
    el('login').hidden = !!user;
    el('sign-out').hidden = !user;
    if (!user) return;
    try {
      const token = await user.getIdTokenResult();
      if (auth.currentUser !== user) return;
      claims = token.claims.voxliveAdmin;
      if (!token.claims.firebase?.sign_in_second_factor || !(can('viewDashboard') || can('reviewReports'))) {
        status('Bu hesap için yönetim yetkisi ve iki aşamalı giriş gerekiyor.');
        return;
      }
      el('dashboard-tab').hidden = !can('viewDashboard');
      el('reports-tab').hidden = !can('reviewReports');
      el('workspace').hidden = false;
      if (can('viewDashboard')) await dashboard();
      else await list();
    } catch (error) {
      status(error.message);
    }
  });
  el('sign-in').disabled = false;
  el('sign-in').addEventListener('click',run(el('sign-in'), async () => {
    try {
      await signInWithPopup(auth,new GoogleAuthProvider());
    } catch (error) {
      if (error.code !== 'auth/multi-factor-auth-required') throw error;
      resolver = getMultiFactorResolver(auth,error);
      el('factor').replaceChildren();
      resolver.hints.forEach((hint,index) => {
        const option = document.createElement('option');
        option.value = index;
        option.textContent = hint.factorId === 'phone' ? `SMS · •••• ${hint.phoneNumber.slice(-4)}` : 'Doğrulama uygulaması';
        el('factor').append(option);
      });
      el('mfa').hidden = false;
      updateFactor();
    }
  }));
  function updateFactor() {
    verificationId = null;
    verifier?.clear();
    verifier = null;
    el('recaptcha').replaceChildren();
    el('code').value = '';
    const isPhone = resolver.hints[el('factor').value]?.factorId === 'phone';
    el('send-code').hidden = !isPhone;
    el('verify').hidden = isPhone;
  }
  el('factor').addEventListener('change',updateFactor);
  el('send-code').addEventListener('click',run(el('send-code'),async () => {
    const current = resolver;
    const factor = el('factor').value;
    verifier ||= new RecaptchaVerifier(auth,'recaptcha',{size:'invisible'});
    const id = await new PhoneAuthProvider(auth).verifyPhoneNumber({
      multiFactorHint:current.hints[factor],session:current.session
    },verifier);
    if (resolver !== current || el('factor').value !== factor) return;
    verificationId = id;
    el('verify').hidden = false;
    el('code').focus();
  }));
  el('verify').addEventListener('submit',run(el('verify').querySelector('button'),async () => {
    const hint = resolver.hints[el('factor').value];
    const code = el('code').value;
    const assertion = hint.factorId === 'phone'
      ? PhoneMultiFactorGenerator.assertion(PhoneAuthProvider.credential(verificationId,code))
      : TotpMultiFactorGenerator.assertionForSignIn(hint.uid,code);
    await resolver.resolveSignIn(assertion);
  }));
  el('sign-out').addEventListener('click',run(el('sign-out'),() => signOut(auth)));
  el('dashboard-tab').addEventListener('click',run(el('dashboard-tab'),dashboard));
  el('reports-tab').addEventListener('click',run(el('reports-tab'),() => list()));
  el('kind').addEventListener('change',run(el('reports-tab'),() => list()));
  el('more').addEventListener('click',run(el('more'),() => list(true)));
  el('decision').addEventListener('submit',run(el('decision').querySelector('button'),async () => {
    const report = selected?.report;
    if (!report) return;
    await api('resolve',{report,status:el('outcome').value,note:el('note').value});
    if (selected?.report === report) await openReport(report);
  }));
} catch (error) {
  status(error.message);
}
