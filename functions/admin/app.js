import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {
  getAuth, setPersistence, inMemoryPersistence, GoogleAuthProvider, signInWithPopup,
  onAuthStateChanged, signOut, getMultiFactorResolver, PhoneAuthProvider,
  PhoneMultiFactorGenerator, TotpMultiFactorGenerator, RecaptchaVerifier
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';

import {bindWorkspace, openWorkspace, resetWorkspace, run} from './workspace.js';

const el = id => document.getElementById(id);
const status = text => { el('status').textContent = text; };
let auth, resolver, verificationId, verifier;

async function webRequest(action, payload) {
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

try {
  const config = await fetch('./config').then(response => response.json());
  if (!config.apiKey || !config.authDomain) throw new Error('Yönetim panelinin Firebase Web ayarları eksik.');
  auth = getAuth(initializeApp(config));
  await setPersistence(auth,inMemoryPersistence);
  onAuthStateChanged(auth,async user => {
    resetWorkspace();
    resolver = verificationId = null;
    verifier?.clear();
    verifier = null;
    status('');
    el('login').hidden = !!user;
    el('sign-out').hidden = !user;
    if (!user) return;
    try {
      const session = await webRequest('session', {});
      if (auth.currentUser !== user) return;
      await openWorkspace(session, user.uid);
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
  bindWorkspace(webRequest);
} catch (error) {
  status(error.message);
}
