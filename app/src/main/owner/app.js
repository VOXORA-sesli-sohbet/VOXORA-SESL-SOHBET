import {bindWorkspace, openWorkspace, resetWorkspace} from './workspace.js';

const el = id => document.getElementById(id);
const pending = new Map();
let sequence = 0;
let checking = false;

function request(action, payload = {}) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('Sunucu yanıt vermedi. Tekrar dene.'));
    }, action === 'session' ? 85000 : 53000);
    pending.set(id, {resolve, reject, timer});
    OwnerAndroid.request(id, JSON.stringify({...payload, action}));
  });
}

window.ownerReply = (id, ok, data) => {
  const call = pending.get(id);
  if (!call) return;
  pending.delete(id);
  clearTimeout(call.timer);
  if (ok) call.resolve(data);
  else {
    if (data.needsRecentGoogle) recentButton.hidden = false;
    call.reject(Object.assign(new Error(data.error || 'İşlem tamamlanamadı.'), {details:data}));
  }
};

const theme = document.createElement('link');
theme.rel = 'stylesheet';
theme.href = './mobile.css';
document.head.appendChild(theme);
document.body.classList.add('owner-mobile');

const gate = el('login');
const title = gate.querySelector('h1');
const info = gate.querySelector('p');
const verify = el('sign-in');
let enroll = false;
const notice = el('status');
const recentButton = document.createElement('button');
recentButton.type = 'button';
recentButton.hidden = true;
recentButton.textContent = 'Google oturumunu yenile';
recentButton.addEventListener('click', () => OwnerAndroid.verify());
const feedback = document.createElement('div');
feedback.className = 'owner-feedback';
feedback.append(notice, recentButton);
el('workspace').before(feedback);
const retry = document.createElement('button');
retry.type = 'button';
retry.textContent = 'Yetkiyi tekrar kontrol et';
retry.addEventListener('click', () => { void refresh(); });
gate.appendChild(retry);
verify.addEventListener('click', () => enroll ? OwnerAndroid.enroll() : OwnerAndroid.verify());

el('sign-out').hidden = false;
el('sign-out').textContent = 'Uygulamaya dön';
el('sign-out').addEventListener('click', () => OwnerAndroid.close());
el('status').setAttribute('aria-live', 'polite');
bindWorkspace(request);

window.ownerRecentLoginReady = () => {
  recentButton.hidden = true;
  recentButton.disabled = false;
  notice.textContent = 'Oturum yenilendi. İşlemi tekrar kaydedebilirsin.';
};

window.ownerVerificationStatus = (message, enabled) => {
  if (!recentButton.hidden && message.startsWith('Oturum kapandı')) {
    recentButton.hidden = true;
    recentButton.disabled = false;
  } else if (!recentButton.hidden && !el('workspace').hidden) {
    recentButton.disabled = !enabled;
    notice.textContent = message;
    return;
  }
  if (!enabled && !gate.hidden) retry.hidden = true;
  gate.hidden = false;
  info.textContent = message;
  verify.disabled = !enabled;
  if (enabled) {
    verify.hidden = false;
    verify.textContent = enroll ? 'Doğrulama uygulamasını kur' : 'Google ile doğrula';
    retry.hidden = false;
  } else if (el('workspace').hidden === false) {
    resetWorkspace();
  }
};

async function refresh() {
  if (checking) return;
  checking = true;
  enroll = false;
  recentButton.hidden = true;
  resetWorkspace();
  gate.hidden = false;
  verify.hidden = true;
  retry.hidden = true;
  title.textContent = 'Uygulama Sahibi';
  info.textContent = 'Hesap yetkisi doğrulanıyor…';
  el('status').textContent = '';
  try {
    const session = await request('session');
    gate.hidden = true;
    await openWorkspace(session, session.uid);
  } catch (error) {
    if (el('workspace').hidden === false) {
      el('status').textContent = error.message;
      return;
    }
    gate.hidden = false;
    const needs = error.details?.needsVerification;
    const enrolled = error.details?.hasFactor;
    enroll = error.details?.enrollmentAvailable === true;
    if (needs) {
      title.textContent = 'Uygulama Sahibi doğrulaması';
      info.textContent = enrolled
        ? 'Aynı Google hesabını seç ve doğrulama uygulamandaki kodla devam et.'
        : enroll ? 'Sunucu bu hesap için doğrulama uygulaması istiyor.' : 'VOXLİVE’de açık olan Google hesabıyla doğrula.';
      verify.hidden = false;
      verify.disabled = false;
      verify.textContent = enroll ? 'Doğrulama uygulamasını kur' : 'Google ile doğrula';
    } else {
      info.textContent = error.message;
    }
    retry.hidden = false;
  } finally {
    checking = false;
  }
}
window.ownerRefresh = refresh;
if (window.ownerPageReady) void refresh();
