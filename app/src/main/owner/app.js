import {bindWorkspace, openWorkspace, resetWorkspace} from './workspace.js';

const el = id => document.getElementById(id);
const pending = new Map();
let sequence = 0;
let checking = false;

let waitingForGoogle;

function send(call) {
  const id = ++sequence;
  call.timer = setTimeout(() => {
    pending.delete(id);
    call.reject(new Error('Sunucu yanıt vermedi. Tekrar dene.'));
  }, call.action === 'session' ? 85000 : 53000);
  pending.set(id, call);
  OwnerAndroid.request(id, call.raw);
}

function request(action, payload = {}) {
  return new Promise((resolve, reject) => {
    send({action, raw:JSON.stringify({...payload, action}), resolve, reject, retried:false});
  });
}

window.ownerReply = (id, ok, data) => {
  const call = pending.get(id);
  if (!call) return;
  pending.delete(id);
  clearTimeout(call.timer);
  if (ok) {
    call.resolve(data);
    return;
  }
  if (data.needsRecentGoogle && !call.retried && !waitingForGoogle && !el('workspace').hidden) {
    waitingForGoogle = call;
    notice.textContent = 'Bu işlemi tamamlamak için Google oturumunu yenile.';
    recentButton.hidden = cancelRecent.hidden = false;
    return;
  }
  call.reject(Object.assign(new Error(data.error || 'İşlem tamamlanamadı.'), {details:data}));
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
const cancelRecent = document.createElement('button');
cancelRecent.type = 'button';
cancelRecent.textContent = 'Vazgeç';
cancelRecent.hidden = true;
cancelRecent.addEventListener('click', () => abandonPending('İşlem iptal edildi.'));

function hideRecentControls() {
  recentButton.hidden = cancelRecent.hidden = true;
  recentButton.disabled = cancelRecent.disabled = false;
}

function abandonPending(message) {
  const call = waitingForGoogle;
  waitingForGoogle = null;
  hideRecentControls();
  call?.reject(new Error(message));
}
const feedback = document.createElement('div');
feedback.className = 'owner-feedback';
feedback.append(notice, recentButton, cancelRecent);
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
  const call = waitingForGoogle;
  waitingForGoogle = null;
  hideRecentControls();
  if (!call) return;
  notice.textContent = 'Oturum yenilendi. İşlem tamamlanıyor…';
  call.retried = true;
  send(call);
};

window.ownerVerificationStatus = (message, enabled) => {
  if (waitingForGoogle && message.startsWith('Oturum kapandı')) {
    abandonPending(message);
  } else if (waitingForGoogle && !el('workspace').hidden) {
    recentButton.disabled = cancelRecent.disabled = !enabled;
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
  abandonPending('Panel oturumu yeniden açıldı.');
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
