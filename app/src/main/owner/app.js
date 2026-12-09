import {bindWorkspace, openWorkspace, resetWorkspace} from './workspace.js';

const el = id => document.getElementById(id);
const pending = new Map();
let sequence = 0;

function request(action, payload = {}) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, {resolve, reject});
    OwnerAndroid.request(id, JSON.stringify({...payload, action}));
  });
}

window.ownerReply = (id, ok, data) => {
  const call = pending.get(id);
  if (!call) return;
  pending.delete(id);
  if (ok) call.resolve(data);
  else call.reject(new Error(data.error));
};

el('login').hidden = true;
el('sign-out').hidden = false;
el('sign-out').textContent = 'Uygulamaya dön';
el('sign-out').addEventListener('click', () => OwnerAndroid.close());
el('status').textContent = 'Hesap yetkisi doğrulanıyor…';
resetWorkspace();
bindWorkspace(request);

try {
  const session = await request('session');
  el('status').textContent = '';
  await openWorkspace(session, session.uid);
} catch (error) {
  el('status').textContent = error.message;
}
