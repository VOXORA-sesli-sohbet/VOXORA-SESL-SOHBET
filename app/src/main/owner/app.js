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
    }, 39000);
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
  else call.reject(Object.assign(new Error(data.error), {details:data}));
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
const retry = document.createElement('button');
retry.type = 'button';
retry.textContent = 'Yetkiyi tekrar kontrol et';
retry.addEventListener('click', () => { void refresh(); });
gate.appendChild(retry);
verify.addEventListener('click', () => OwnerAndroid.verify());

el('sign-out').hidden = false;
el('sign-out').textContent = 'Uygulamaya dön';
el('sign-out').addEventListener('click', () => OwnerAndroid.close());
el('status').setAttribute('aria-live', 'polite');
bindWorkspace(request);

window.ownerVerificationStatus = (message, enabled) => {
  if (!enabled && !gate.hidden) retry.hidden = true;
  gate.hidden = false;
  info.textContent = message;
  verify.disabled = !enabled;
  if (enabled) {
    verify.hidden = false;
    verify.textContent = 'Google ile doğrula';
    retry.hidden = false;
  } else if (el('workspace').hidden === false) {
    resetWorkspace();
  }
};

async function refresh() {
  if (checking) return;
  checking = true;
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
    if (needs) {
      title.textContent = 'Uygulama Sahibi doğrulaması';
      info.textContent = enrolled
        ? 'Aynı Google hesabını seç ve doğrulama uygulamandaki kodla devam et.'
        : 'Önce aynı Google hesabını doğrula. Ardından doğrulama uygulamanı kurmak için anahtarı ve kod alanını göstereceğiz.';
      verify.hidden = false;
      verify.disabled = false;
      verify.textContent = enrolled ? 'Google ile doğrula' : 'Kurulumu başlat';
    } else {
      info.textContent = error.message;
    }
    retry.hidden = false;
  } finally {
    checking = false;
  }
}
window.ownerRefresh = refresh;
await refresh();
