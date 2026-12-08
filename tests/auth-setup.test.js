'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const java=fs.readFileSync('app/src/main/java/com/voxlive/app/MainActivity.java','utf8');
const html=fs.readFileSync('app/src/main/assets/index.html','utf8');
const manifest=fs.readFileSync('app/src/main/AndroidManifest.xml','utf8');
const gradle=fs.readFileSync('app/build.gradle','utf8');
const rules=fs.readFileSync('firestore.rules','utf8');
const ci=fs.readFileSync('.github/workflows/build-apk.yml','utf8');
for(const needle of [
 'CredentialManager.create', 'GetSignInWithGoogleOption', 'GoogleAuthProvider.getCredential',
 'signInWithCredential', 'FirebaseAuth.getInstance', 'FirebaseFirestore.getInstance',
 'webClientId.isEmpty()', 'google-services.json', 'FirebaseUser',
 'void signOutUser()', 'clearCredentialStateAsync', 'saveCloudProfile(',
 'new AuthBridge()', 'window.voxliveAuthUpdate', 'request.getUrl()'
]){
 assert(java.includes(needle),'Missing secure Android auth implementation: '+needle);
}
for(const needle of [
 'window.VOXLIVEAuth.startGoogleSignIn()', 'window.VOXLIVEAuth.signOut()',
 'window.VOXLIVEAuth.saveProfile(', 'status===\x27signed_in\x27',
 'profile-signout', 'profile-auth-state'
]){
 assert(html.includes(needle),'Missing WebView auth connection: '+needle);
}
assert(java.includes('new GetSignInWithGoogleOption.Builder(webClientId)'), 'Button flow should use explicit Google Sign-In API');
assert(java.includes('GetCredentialCancellationException'), 'Credential errors need user-friendly diagnostics');
assert(!/getIdToken\(\)[\s\S]{0,300}window\.voxliveAuthUpdate/.test(java),
 'Do not forward Google ID tokens to WebView');
assert(manifest.includes('android.permission.INTERNET'));
assert(gradle.includes("file('google-services.json').exists()"),
 'Unconfigured preview must compile without Firebase project');
assert(gradle.includes("com.google.firebase:firebase-auth"));
assert(gradle.includes("com.google.firebase:firebase-firestore"));
assert(rules.includes("request.auth.token.firebase.sign_in_provider in ['google.com','phone']"),
 'Firestore must enforce Google or verified phone login, not just WebView UI');
assert(rules.includes('request.auth.uid == uid'));
assert(rules.includes("allow list, delete: if false"));
assert(rules.includes("allow read, write: if false"));
assert(rules.includes("request.resource.data.keys().hasOnly"));
assert(!rules.includes("'role'"),'Untrusted clients must never write OWNER roles');
assert(ci.includes('FIREBASE_GOOGLE_SERVICES_JSON_B64'),
 'Firebase config should come from GitHub Actions secret');
console.log('VOXLIVE native auth wiring and static Firestore rule checks OK. Live sign-in requires Firebase console configuration.');
