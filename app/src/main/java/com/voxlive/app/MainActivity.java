package com.voxlive.app;

import android.app.Activity;
import android.content.pm.PackageManager;
import android.Manifest;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.util.Base64;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.fragment.app.FragmentActivity;

import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException;
import androidx.credentials.exceptions.GetCredentialUnsupportedException;
import androidx.credentials.exceptions.NoCredentialException;

import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import com.google.firebase.FirebaseApp;
import com.google.firebase.auth.AuthCredential;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseAuthMultiFactorException;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.auth.GoogleAuthProvider;
import com.google.firebase.firestore.DocumentSnapshot;
import com.google.firebase.firestore.FieldValue;
import com.google.firebase.firestore.FirebaseFirestore;
import com.google.firebase.firestore.SetOptions;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.OutputStream;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.Executor;

public class MainActivity extends FragmentActivity {
    private static final int EXPORT_BANNER_REQUEST = 742;
    private static final int PROFILE_PHOTO_REQUEST = 743;
    private android.webkit.ValueCallback<Uri[]> profilePhotoResult;
    private static final int RECORD_AUDIO_PERMISSION_REQUEST = 743;
    private static final int CAMERA_PERMISSION_REQUEST = 744;
    private static final int BACKGROUND_NOTIFICATION_REQUEST = 745;
    private static final int MAX_PNG_BYTES = 7 * 1024 * 1024;
    private static final String INDEX_URL = "file:///android_asset/index.html";

    private WebView web;
    private byte[] bannerPng;
    private FirebaseAuth auth;
    private FirebaseFirestore database;
    private LiveRooms liveRooms;
    private DirectMessages directMessages;
    private VoiceSession voiceSession;
    private Integer microphonePermissionConnection;
    private Integer cameraPermissionConnection;
    private Integer backgroundPermissionConnection;
    private CredentialManager credentials;
    private String webClientId;
    private boolean authInProgress;
    private boolean googleBiometricAuthenticated;
    private boolean biometricPromptActive;
    private PhoneSignIn phoneSignIn;
    private boolean pageReady;

    private boolean isMainPage(String url) {
        return url != null && INDEX_URL.equals(Uri.parse(url).buildUpon().fragment(null).build().toString());
    }
    private final Executor uiExecutor = command -> runOnUiThread(command);

    // Only bundled local pages are loaded in this WebView. Never expose an
    // ID token, Firebase credentials or Firebase admin privileges to JavaScript.
    private final AppUpdate appUpdate = new AppUpdate(this);

    private final class AuthBridge {
        @JavascriptInterface public void checkForUpdates() {
            runOnUiThread(appUpdate::check);
        }

        @JavascriptInterface public void openOwner() {
            runOnUiThread(() -> {
                if (isMainPage(web.getUrl()) && auth != null && auth.getCurrentUser() != null && !authInProgress) {
                    startActivity(new Intent(MainActivity.this, OwnerActivity.class));
                }
            });
        }

        @JavascriptInterface
        public void startGoogleSignIn() {
            runOnUiThread(() -> beginGoogleSignIn());
        }

        @JavascriptInterface
        public void signOut() {
            runOnUiThread(() -> signOutUser());
        }

        @JavascriptInterface
        public void sendPhoneCode(String number) {
            runOnUiThread(() -> {
                if (authInProgress) {
                    emitPhoneStatus("error", "Google girişinin tamamlanmasını bekle.");
                } else if (phoneSignIn == null) {
                    emitPhoneStatus("error", "Telefonla giriş için Firebase yapılandırması gerekiyor.");
                } else {
                    phoneSignIn.send(number);
                }
            });
        }

        @JavascriptInterface
        public void verifyPhoneCode(String code) {
            runOnUiThread(() -> {
                if (!authInProgress && phoneSignIn != null) phoneSignIn.verify(code);
            });
        }

        @JavascriptInterface
        public void cancelPhoneCode() {
            runOnUiThread(() -> {
                if (phoneSignIn != null) phoneSignIn.cancel();
            });
        }

        @JavascriptInterface
        public void copyAccountId(String publicId) {
            runOnUiThread(() -> {
                FirebaseUser user = auth == null ? null : auth.getCurrentUser();
                android.content.ClipboardManager clipboard = getSystemService(android.content.ClipboardManager.class);
                if (user == null || clipboard == null || publicId == null
                        || !publicId.matches("[1-9][0-9]{7}")) return;
                clipboard.setPrimaryClip(android.content.ClipData.newPlainText("VOXLİVE ID", publicId));
                if (android.os.Build.VERSION.SDK_INT < 33) {
                    Toast.makeText(MainActivity.this, "ID kopyalandı.", Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void saveProfile(String name, String avatar, String bio, String country) {
            runOnUiThread(() -> saveCloudProfile(name, avatar, bio, country));
        }
    }

    // All callable methods check the native Firebase session again; JavaScript
    // cannot create rooms or send messages by forging an auth event.
    private final class LiveBridge {
        @JavascriptInterface
        public void start() {
            runOnUiThread(() -> { if (liveRooms != null) liveRooms.start(); });
        }

        @JavascriptInterface
        public void create(String name, String region, String category, int capacity) {
            runOnUiThread(() -> { if (liveRooms != null) liveRooms.create(name, region, category, capacity); });
        }

        @JavascriptInterface
        public void enter(String roomId) {
            runOnUiThread(() -> { if (liveRooms != null) liveRooms.enter(roomId); });
        }

        @JavascriptInterface
        public void leave() {
            runOnUiThread(() -> { if (liveRooms != null) liveRooms.leave(); });
        }

        @JavascriptInterface
        public void sendMessage(String roomId, String content) {
            runOnUiThread(() -> { if (liveRooms != null) liveRooms.sendMessage(roomId, content); });
        }

        @JavascriptInterface
        public void reportMessage(String roomId, String messageId) {
            runOnUiThread(() -> { if (liveRooms != null) liveRooms.reportMessage(roomId, messageId); });
        }

        @JavascriptInterface
        public void reportMember(String roomId, String memberUid) {
            runOnUiThread(() -> { if (liveRooms != null) liveRooms.reportMember(roomId, memberUid); });
        }

        @JavascriptInterface
        public void setMemberBlocked(String memberUid, boolean blocked) {
            runOnUiThread(() -> { if (liveRooms != null) liveRooms.setMemberBlocked(memberUid, blocked); });
        }

        @JavascriptInterface
        public void setMicMode(String roomId, String mode) {
            runOnUiThread(() -> { if (liveRooms != null) liveRooms.setMicMode(roomId, mode); });
        }

        @JavascriptInterface
        public void requestMic(String roomId) {
            runOnUiThread(() -> { if (liveRooms != null) liveRooms.requestMic(roomId); });
        }

        @JavascriptInterface
        public void decideMic(String roomId, String requesterUid, boolean approve) {
            runOnUiThread(() -> {
                if (liveRooms != null) liveRooms.decideMic(roomId, requesterUid, approve);
            });
        }
    }

    private final class CommunityBridge {
        @JavascriptInterface public void request(int id, String raw) {
            runOnUiThread(() -> {
                if (auth == null || auth.getCurrentUser() == null || voiceSession == null) return;
                voiceSession.community(raw, result -> {
                    communityEvent("reply", id, result);
                    if (result.optBoolean("registered")) syncAuthState();
                });
            });
        }

        @JavascriptInterface public void listThreads() {
            runOnUiThread(() -> { if (directMessages != null) directMessages.list(); });
        }

        @JavascriptInterface public void openThread(String id) {
            runOnUiThread(() -> { if (directMessages != null) directMessages.open(id); });
        }

        @JavascriptInterface public void sendDirect(String text) {
            runOnUiThread(() -> { if (directMessages != null) directMessages.send(text); });
        }

        @JavascriptInterface public void closeThreads() {
            runOnUiThread(() -> { if (directMessages != null) directMessages.close(); });
        }
    }

    private void communityEvent(String event, int id, JSONObject data) {
        if (web == null || !pageReady) return;
        web.evaluateJavascript("if(window.voxliveCommunityUpdate)window.voxliveCommunityUpdate("
            + JSONObject.quote(event) + "," + id + "," + data + ")", null);
    }

    private final class VoiceBridge {
        @JavascriptInterface public void copyRoomCode(String code) {
            runOnUiThread(() -> {
                if (auth == null || auth.getCurrentUser() == null || code == null || !code.matches("[A-Za-z0-9]{20}")) return;
                android.content.ClipboardManager clipboard = getSystemService(android.content.ClipboardManager.class);
                if (clipboard != null) {
                    clipboard.setPrimaryClip(android.content.ClipData.newPlainText("VOXLİVE oda kodu", code));
                    emitVoiceStatus("room-code-copied", "Oda kodu kopyalandı.");
                }
            });
        }

        @JavascriptInterface public void loadPresence(String rooms) {
            runOnUiThread(() -> {
                if (auth != null && auth.getCurrentUser() != null && voiceSession != null)
                    voiceSession.loadPresence(rooms);
            });
        }

        @JavascriptInterface public void join(String id) {
            runOnUiThread(() -> {if(voiceSession!=null)voiceSession.join(id);});
        }
        @JavascriptInterface public void leave() {
            runOnUiThread(() -> {if(voiceSession!=null)voiceSession.leave();});
        }
        @JavascriptInterface public void leaveSeat() {
            runOnUiThread(() -> { if (voiceSession != null) voiceSession.leaveSeat(); });
        }
        @JavascriptInterface public void setVideoStageVisible(boolean visible) {
            runOnUiThread(() -> { if (voiceSession != null) voiceSession.setVideoStageVisible(visible); });
        }

        @JavascriptInterface public void setCameraEnabled(boolean enabled) {
            runOnUiThread(() -> {
                if (voiceSession == null) return;
                if (!enabled || checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    voiceSession.setCameraEnabled(enabled);
                } else if (cameraPermissionConnection == null) {
                    cameraPermissionConnection = voiceSession.getActiveConnection();
                    if (cameraPermissionConnection != null)
                        requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_PERMISSION_REQUEST);
                }
            });
        }

        @JavascriptInterface public void setBackgroundAudio(boolean enabled) {
            runOnUiThread(() -> {
                if (voiceSession == null) return;
                if (enabled && android.os.Build.VERSION.SDK_INT >= 33
                        && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    backgroundPermissionConnection = voiceSession.getActiveConnection();
                    if (backgroundPermissionConnection != null)
                        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, BACKGROUND_NOTIFICATION_REQUEST);
                } else {
                    voiceSession.setBackgroundAudio(enabled);
                }
            });
        }
        @JavascriptInterface public void setMicrophoneEnabled(boolean enabled) {
            runOnUiThread(() -> {
                if(voiceSession==null)return;
                if(!enabled)voiceSession.setMicrophoneEnabled(false);
                else if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)
                    voiceSession.setMicrophoneEnabled(true);
                else if (microphonePermissionConnection == null) {
                    microphonePermissionConnection = voiceSession.getActiveConnection();
                    if (microphonePermissionConnection != null) {
                        requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, RECORD_AUDIO_PERMISSION_REQUEST);
                    }
                }
            });
        }
    }

    private final class DebugVoiceBridge {
        @JavascriptInterface public void open() {
            if (BuildConfig.DEBUG) {
                runOnUiThread(() -> startActivity(
                        new Intent(MainActivity.this, DevelopmentVoiceTestActivity.class)));
            }
        }
    }

    private final class BannerBridge {
        @JavascriptInterface
        public void saveBanner(String dataUrl) {
            if (dataUrl == null || !dataUrl.startsWith("data:image/png;base64,")
                    || dataUrl.length() > MAX_PNG_BYTES * 2) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                        "Banner PNG dosyası geçersiz.", Toast.LENGTH_LONG).show());
                return;
            }
            try {
                final byte[] decoded = Base64.decode(
                        dataUrl.substring("data:image/png;base64,".length()), Base64.DEFAULT);
                if (decoded.length == 0 || decoded.length > MAX_PNG_BYTES
                        || decoded.length < 8 || decoded[0] != (byte) 0x89
                        || decoded[1] != 'P' || decoded[2] != 'N' || decoded[3] != 'G') {
                    throw new IllegalArgumentException("Invalid PNG");
                }
                runOnUiThread(() -> {
                    bannerPng = decoded;
                    try {
                        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                        intent.addCategory(Intent.CATEGORY_OPENABLE);
                        intent.setType("image/png");
                        intent.putExtra(Intent.EXTRA_TITLE, "VOXLIVE-Banner.png");
                        startActivityForResult(intent, EXPORT_BANNER_REQUEST);
                    } catch (Exception e) {
                        bannerPng = null;
                        Toast.makeText(MainActivity.this,
                                "Dosya kaydetme ekranı açılamadı.", Toast.LENGTH_LONG).show();
                    }
                });
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                        "Banner hazırlanamadı.", Toast.LENGTH_LONG).show());
            }
        }
    }

    private void initFirebase() {
        try {
            // The Google Services Gradle plugin adds these resources only when
            // the operator supplies their own app/google-services.json.
            FirebaseApp app = FirebaseApp.initializeApp(this);
            int clientIdResource = getResources().getIdentifier(
                    "default_web_client_id", "string", getPackageName());
            webClientId = clientIdResource == 0 ? "" : getString(clientIdResource).trim();
            if (app == null) return;
            auth = FirebaseAuth.getInstance(app);
            phoneSignIn = new PhoneSignIn(this, auth, this::emitPhoneStatus, this::syncAuthState);
            database = FirebaseFirestore.getInstance(app);
            directMessages = new DirectMessages(auth, database, (event,data) -> communityEvent(event,0,data));
            credentials = CredentialManager.create(this);
            liveRooms = new LiveRooms(auth, database, getSharedPreferences("member_blocks", MODE_PRIVATE),
                    this::emitLiveUpdate, members -> {
                        if (voiceSession != null) voiceSession.setBlockedMembers(members);
                    }, roomId -> {
                        if (voiceSession != null) voiceSession.refreshMediaAfterPolicyChange(roomId);
                    });
        } catch (RuntimeException exception) {
            auth = null;
            phoneSignIn = null;
            database = null;
            liveRooms = null;
            credentials = null;
            webClientId = null;
        }
    }

    private void emit(String status, String message, FirebaseUser user, Map<String, Object> profile) {
        JSONObject payload = new JSONObject();
        try {
            payload.put("status", status);
            payload.put("message", message);
            if (user != null) {
                payload.put("uid", user.getUid());
                payload.put("email", user.getEmail() == null ? "" : user.getEmail());
                payload.put("name", user.getDisplayName() == null ? "" : user.getDisplayName());
            }
            if (profile != null) payload.put("profile", new JSONObject(profile));
        } catch (JSONException exception) {
            return;
        }
        final String js = "if(window.voxliveAuthUpdate){window.voxliveAuthUpdate("
                + payload.toString() + ");}";
        runOnUiThread(() -> {
            if (web != null && pageReady) web.evaluateJavascript(js, null);
        });
    }

    private void emitVoiceStatus(String status,String message) {
        JSONObject data=new JSONObject();
        try{data.put("status",status);data.put("message",message);}
        catch(JSONException ex){return;}
        String script="if(window.voxliveVoiceUpdate){window.voxliveVoiceUpdate("+data.toString()+");}";
        runOnUiThread(() -> {if(web!=null&&pageReady)web.evaluateJavascript(script,null);});
    }

    private void emitLiveUpdate(JSONObject payload) {
        final String js = "if(window.voxliveLiveUpdate){window.voxliveLiveUpdate("
                + payload.toString() + ");}";
        runOnUiThread(() -> {
            if (web != null && pageReady) web.evaluateJavascript(js, null);
        });
    }

    private Map<String, Object> normalizedProfile(
            String name, String avatar, String bio, String country) {
        String safeName = name == null ? "" : name.trim();
        String safeBio = bio == null ? "" : bio.trim();
        if (safeName.length() < 2 || safeName.length() > 30 || safeBio.length() > 120)
            return null;
        if (!Arrays.asList("👤", "👑", "🎙️", "⭐", "🌙", "🦁").contains(avatar))
            return null;
        if (!Arrays.asList("global", "tr", "az", "kz", "kg", "uz", "tm", "cy").contains(country))
            return null;
        Map<String, Object> profile = new HashMap<>();
        profile.put("displayName", safeName);
        profile.put("avatar", avatar);
        profile.put("bio", safeBio);
        profile.put("country", country);
        return profile;
    }

    private void emitPhoneStatus(String state, String message) {
        if (web == null || !pageReady) return;
        web.evaluateJavascript("if(window.voxlivePhoneUpdate)window.voxlivePhoneUpdate("
                + JSONObject.quote(state) + "," + JSONObject.quote(message) + ")", null);
    }

    private void showAnnouncement(String message) {
        if (web != null && pageReady) {
            web.evaluateJavascript("window.voxliveAnnouncement?.("
                    + JSONObject.quote(message == null ? "" : message) + ")", null);
        }
    }

    private void syncAuthState() {
        if (auth == null) {
            emit("unconfigured",
                    "Google ile giriş için Firebase projesi henüz bağlanmadı. "
                    + "Önce Google Sign-In, SHA-1/SHA-256 ve google-services.json ayarlanmalı.",
                    null, null);
            return;
        }
        FirebaseUser user = auth.getCurrentUser();
        if (user == null) {
            emit("signed_out", "Google hesabınla veya telefon numaranla giriş yap.", null, null);
            return;
        }
        String uid = user.getUid();
        database.document("publicSettings/app").get(com.google.firebase.firestore.Source.SERVER)
                .addOnSuccessListener(settings -> {
                    if (!isStillSignedIn(uid)) return;
                    showAnnouncement(settings.getString("announcement"));
                    Long minimum = settings.getLong("minVersion");
                    if (Boolean.TRUE.equals(settings.getBoolean("maintenance"))) {
                        String notice = settings.getString("notice");
                        emit("signed_out", notice == null || notice.isEmpty() ? "VOXLİVE bakımda." : notice, null, null);
                    } else if (minimum != null && minimum > BuildConfig.VERSION_CODE) {
                        emit("signed_out", "Devam etmek için VOXLİVE’ı güncelle.", null, null);
                    } else {
                        checkAccountBan(user, uid);
                    }
                })
                .addOnFailureListener(error -> {
                    if (isStillSignedIn(uid)) emit("signed_out","Uygulama ayarları doğrulanamadı. Tekrar dene.",null,null);
                });
    }

    private void checkAccountBan(FirebaseUser user, String uid) {
        database.collection("adminAccountBans").document(uid).get(com.google.firebase.firestore.Source.SERVER)
                .addOnSuccessListener(ban -> {
                    if (!isStillSignedIn(uid)) return;
                    com.google.firebase.Timestamp expires = ban.getTimestamp("expiresAt");
                    if (ban.exists() && (expires == null || expires.toDate().getTime() > System.currentTimeMillis())) {
                        signOutUser();
                        emit("signed_out", "VOXLİVE hesabın askıya alındı.", null, null);
                    } else {
                        checkAccountEligibility(user, uid);
                    }
                })
                .addOnFailureListener(error -> {
                    if (isStillSignedIn(uid)) emit("signed_out",
                            "Hesap erişimi doğrulanamadı. Bağlantıyı kontrol edip tekrar giriş yap.", null, null);
                });
    }

    private void checkAccountEligibility(FirebaseUser user, String uid) {
        database.collection("adultAccounts").document(uid).get(com.google.firebase.firestore.Source.SERVER)
                .addOnSuccessListener(snapshot -> {
                    if (!isStillSignedIn(uid)) return;
                    if (Boolean.TRUE.equals(snapshot.getBoolean("eligible"))) fetchProfile(user);
                    else emit("registration_required", "Devam etmek için 18 yaş kaydını tamamla.", user, null);
                })
                .addOnFailureListener(error -> {
                    if (isStillSignedIn(uid)) emit("signed_out",
                        "Mevcut hesabının kayıt durumu okunamadı. İnternetini kontrol edip tekrar giriş yap. Hesabın silinmedi.", null, null);
                });
    }

    private void fetchProfile(FirebaseUser user) {
        if (database == null) return;
        final String uid = user.getUid();
        database.collection("users").document(uid).get()
                .addOnSuccessListener(snapshot -> {
                    if (!isStillSignedIn(uid)) return;
                    if (snapshot.exists()) {
                        Map<String, Object> profile = snapshot.getData();
                        if (profile == null) profile = new HashMap<>();
                        emit("signed_in", "Hesabın doğrulandı. Profilin yüklendi.",
                                user, profile);
                    } else {
                        String displayName = user.getDisplayName();
                        if (displayName == null || displayName.trim().length() < 2)
                            displayName = "VOXLIVE Üyesi";
                        if (displayName.length() > 30) displayName = displayName.substring(0, 30);
                        Map<String, Object> profile =
                                normalizedProfile(displayName, "👤", "", "global");
                        if (profile == null) return;
                        writeProfile(uid, profile, "Hesabın açıldı ve profilin oluşturuldu.");
                    }
                })
                .addOnFailureListener(exception -> {
                    if (isStillSignedIn(uid)) {
                        emit("signed_out",
                                "Google hesabın doğrulandı fakat eski profilin yüklenemedi. "
                                + "Verilerini korumak için geçici profil açılmadı. Bağlantını kontrol edip tekrar dene.",
                                null, null);
                    }
                });
    }

    private boolean isStillSignedIn(String uid) {
        FirebaseUser current = auth == null ? null : auth.getCurrentUser();
        return current != null && current.getUid().equals(uid);
    }

    private void writeProfile(String uid, Map<String, Object> profile, String message) {
        if (!isStillSignedIn(uid) || database == null) return;
        Map<String, Object> write = new HashMap<>(profile);
        write.put("updatedAt", FieldValue.serverTimestamp());
        database.collection("users").document(uid).set(write, SetOptions.merge())
                .addOnSuccessListener(unused -> {
                    if (isStillSignedIn(uid)) {
                        emit("signed_in", message, auth.getCurrentUser(), profile);
                    }
                })
                .addOnFailureListener(exception -> {
                    if (isStillSignedIn(uid)) {
                        emit("error", "Profil buluta kaydedilemedi. Firestore ayarlarını kontrol et.",
                                auth.getCurrentUser(), null);
                    }
                });
    }

    private void saveCloudProfile(String name, String avatar, String bio, String country) {
        FirebaseUser user = auth == null ? null : auth.getCurrentUser();
        if (user == null) {
            emit("error", "Bulut profilini kaydetmek için önce Google ile giriş yap.", null, null);
            return;
        }
        Map<String, Object> profile = normalizedProfile(name, avatar, bio, country);
        if (profile == null) {
            emit("error", "Profilde geçersiz bilgi var. Ad 2–30, biyografi en fazla 120 karakter olmalı.",
                    user, null);
            return;
        }
        writeProfile(user.getUid(), profile, "Profilin Firebase hesabına kaydedildi.");
    }

    private void authenticateForGoogleSignIn() {
        int authenticators = android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R
                ? BiometricManager.Authenticators.BIOMETRIC_STRONG
                        | BiometricManager.Authenticators.DEVICE_CREDENTIAL
                : BiometricManager.Authenticators.BIOMETRIC_STRONG;
        int availability = BiometricManager.from(this).canAuthenticate(authenticators);
        if (availability != BiometricManager.BIOMETRIC_SUCCESS) {
            emit("error",
                    "Google ile giriş için telefonda parmak izi kaydet veya ekran kilidini etkinleştir.",
                    null, null);
            return;
        }

        biometricPromptActive = true;
        authInProgress = true;
        emit("loading", "Google girişi için parmak izi doğrulanıyor…", null, null);
        BiometricPrompt prompt = new BiometricPrompt(this, uiExecutor,
                new BiometricPrompt.AuthenticationCallback() {
                    @Override public void onAuthenticationSucceeded(
                            BiometricPrompt.AuthenticationResult result) {
                        biometricPromptActive = false;
                        authInProgress = false;
                        googleBiometricAuthenticated = true;
                        beginGoogleSignIn();
                    }

                    @Override public void onAuthenticationError(int errorCode, CharSequence message) {
                        biometricPromptActive = false;
                        authInProgress = false;
                        googleBiometricAuthenticated = false;
                        emit("error", "Parmak izi doğrulaması iptal edildi. Tekrar deneyebilirsin.",
                                null, null);
                    }

                    @Override public void onAuthenticationFailed() {
                        emit("loading", "Parmak izi tanınmadı. Tekrar dene.", null, null);
                    }
                });
        BiometricPrompt.PromptInfo.Builder promptInfo = new BiometricPrompt.PromptInfo.Builder()
                .setTitle("VOXLIVE girişi")
                .setSubtitle("Google ile devam etmek için parmak izini doğrula");
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
            promptInfo.setAllowedAuthenticators(authenticators);
        } else {
            promptInfo.setNegativeButtonText("İptal");
        }
        try {
            prompt.authenticate(promptInfo.build());
        } catch (RuntimeException exception) {
            biometricPromptActive = false;
            authInProgress = false;
            emit("error", "Parmak izi ekranı açılamadı. Cihaz kilidi ayarlarını kontrol et.",
                    null, null);
        }
    }

    private void beginGoogleSignIn() {
        if (auth == null || credentials == null || webClientId == null
                || webClientId.isEmpty()) {
            emit("unconfigured",
                    "Google ile giriş henüz yapılandırılmadı. Firebase bilgileri eklenmeden "
                    + "gerçek hesap açılamaz.", null, null);
            return;
        }
        if (authInProgress || biometricPromptActive
                || (phoneSignIn != null && phoneSignIn.isSigningIn())) return;
        if (!googleBiometricAuthenticated) {
            authenticateForGoogleSignIn();
            return;
        }
        googleBiometricAuthenticated = false;
        if (phoneSignIn != null) phoneSignIn.cancel();
        authInProgress = true;
        emit("loading", "Google hesap seçimi açılıyor…", null, null);
        try {
            // This is a user-initiated "Sign in with Google" button, not a
            // passive credential suggestion bottom sheet. Use the explicit
            // button flow so accounts needing reauthentication can be shown.
            GetSignInWithGoogleOption option =
                    new GetSignInWithGoogleOption.Builder(webClientId).build();
            GetCredentialRequest request = new GetCredentialRequest.Builder()
                    .addCredentialOption(option).build();
            credentials.getCredentialAsync(this, request, new CancellationSignal(), uiExecutor,
                    new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                        @Override public void onResult(GetCredentialResponse result) {
                            Credential credential = result.getCredential();
                            if (credential instanceof CustomCredential
                                    && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
                                            .equals(credential.getType())) {
                                try {
                                    String idToken = GoogleIdTokenCredential
                                            .createFrom(credential.getData()).getIdToken();
                                    AuthCredential firebaseCredential =
                                            GoogleAuthProvider.getCredential(idToken, null);
                                    auth.signInWithCredential(firebaseCredential)
                                            .addOnCompleteListener(MainActivity.this, task -> {
                                                authInProgress = false;
                                                if (task.isSuccessful() && auth.getCurrentUser() != null) {
                                                    syncAuthState();
                                                } else {
                                                    Exception failure = task.getException();
                                                    if (failure instanceof FirebaseAuthMultiFactorException) {
                                                        authInProgress = true;
                                                        FirebaseAuthMultiFactorException required =
                                                                (FirebaseAuthMultiFactorException) failure;
                                                        emit("loading", "İki aşamalı doğrulama bekleniyor…", null, null);
                                                        new MultiFactorSignIn(MainActivity.this, required.getResolver(), error -> {
                                                            authInProgress = false;
                                                            if (error == null) syncAuthState();
                                                            else emit("error", error, null, null);
                                                        }).start();
                                                        return;
                                                    }
                                                    Log.e("VOXLIVEAuth", "Firebase Google authentication failed", failure);
                                                    emit("error",
                                                            "Google hesabı Firebase'de doğrulanamadı. "
                                                            + "İnternetini, Google sağlayıcısını ve SHA ayarlarını kontrol et.",
                                                            null, null);
                                                }
                                            });
                                } catch (Exception exception) {
                                    authInProgress = false;
                                    emit("error", "Google kimlik bilgisi işlenemedi.", null, null);
                                }
                            } else {
                                authInProgress = false;
                                emit("error", "Google hesabı seçilemedi.", null, null);
                            }
                        }

                        @Override public void onError(GetCredentialException error) {
                            authInProgress = false;
                            Log.w("VOXLIVEAuth", "Credential Manager sign-in failed: "
                                    + error.getClass().getSimpleName(), error);
                            String detail;
                            if (error instanceof GetCredentialCancellationException) {
                                detail = "Google hesap seçimi iptal edildi veya Google izin vermedi. "
                                        + "Tekrar giriş yapmayı deneyebilirsin.";
                            } else if (error instanceof NoCredentialException) {
                                detail = "Google hesabı bulunamadı. Telefonunda bir Google hesabı "
                                        + "olduğundan ve Google Play Hizmetleri'nin güncel olduğundan emin ol.";
                            } else if (error instanceof GetCredentialProviderConfigurationException) {
                                detail = "Google kimlik sağlayıcısı kullanılamıyor. "
                                        + "Google Play Hizmetleri'ni güncelle ve yeniden dene.";
                            } else if (error instanceof GetCredentialUnsupportedException) {
                                detail = "Bu cihaz Google kimlik seçimini desteklemiyor. "
                                        + "Google Play Hizmetleri'ni kontrol et.";
                            } else {
                                detail = "Google giriş ekranı açılamadı ("
                                        + error.getClass().getSimpleName()
                                        + "). İnternet ve Google Play Hizmetleri'ni kontrol et.";
                            }
                            emit("error", detail, null, null);
                        }
                    });
        } catch (RuntimeException exception) {
            authInProgress = false;
            emit("error", "Google giriş ekranı başlatılamadı.", null, null);
        }
    }

    private void signOutUser() {
        if (phoneSignIn != null) phoneSignIn.cancel();
        if (liveRooms != null) liveRooms.stop();
        if (directMessages != null) directMessages.close();
        if (voiceSession != null) voiceSession.leave();
        if (auth != null) auth.signOut();
        emit("signed_out", "Oturum kapatıldı.", null, null);
        if (credentials != null) {
            credentials.clearCredentialStateAsync(
                    new ClearCredentialStateRequest(), new CancellationSignal(), uiExecutor,
                    new CredentialManagerCallback<Void, ClearCredentialException>() {
                        @Override public void onResult(Void result) { }
                        @Override public void onError(ClearCredentialException error) {
                            // Firebase session is already closed; credential clearing is best-effort.
                        }
                    });
        }
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(251, 249, 255));
        getWindow().getDecorView().setSystemUiVisibility(android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        getWindow().setNavigationBarColor(Color.rgb(251, 249, 255));
        initFirebase();
        voiceSession=new VoiceSession(this,this::emitVoiceStatus);
        try {
            web = new WebView(this);
            WebSettings settings = web.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setAllowFileAccessFromFileURLs(false);
            settings.setAllowUniversalAccessFromFileURLs(false);
            settings.setJavaScriptCanOpenWindowsAutomatically(false);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            web.addJavascriptInterface(new BannerBridge(), "VOXLIVEAndroid");
            web.addJavascriptInterface(new AuthBridge(), "VOXLIVEAuth");
            web.addJavascriptInterface(new LiveBridge(), "VOXLIVELive");
            web.addJavascriptInterface(new VoiceBridge(), "VOXLIVEVoice");
            web.addJavascriptInterface(new CommunityBridge(), "VOXLIVECommunity");
            web.setWebChromeClient(new android.webkit.WebChromeClient() {
                @Override public boolean onShowFileChooser(WebView view,
                        android.webkit.ValueCallback<Uri[]> callback, FileChooserParams params) {
                    if (!isMainPage(view.getUrl()) || auth == null || auth.getCurrentUser() == null) {
                        callback.onReceiveValue(null);
                        return true;
                    }
                    if (profilePhotoResult != null) profilePhotoResult.onReceiveValue(null);
                    profilePhotoResult = callback;
                    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                            .addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
                    try {
                        startActivityForResult(intent, PROFILE_PHOTO_REQUEST);
                    } catch (android.content.ActivityNotFoundException error) {
                        profilePhotoResult = null;
                        callback.onReceiveValue(null);
                    }
                    return true;
                }
            });
            web.setWebViewClient(new WebViewClient() {
                @Override public boolean shouldOverrideUrlLoading(
                        WebView view, WebResourceRequest request) {
                    Uri uri = request.getUrl();
                    return !("file".equals(uri.getScheme())
                            && uri.toString().startsWith("file:///android_asset/"));
                }

                @Override public void onPageFinished(WebView view, String url) {
                    pageReady = isMainPage(url);
                    if (INDEX_URL.equals(url)) syncAuthState();
                }
            });
            if (BuildConfig.DEBUG) {
                web.addJavascriptInterface(new DebugVoiceBridge(), "VOXLIVEDebugVoice");
            }
            android.widget.FrameLayout layout = new android.widget.FrameLayout(this);
            layout.setFitsSystemWindows(true);
            layout.setBackgroundColor(android.graphics.Color.BLACK);
            android.widget.HorizontalScrollView video = new android.widget.HorizontalScrollView(this);
            layout.addView(video, new android.widget.FrameLayout.LayoutParams(-1, -1));
            web.setBackgroundColor(android.graphics.Color.TRANSPARENT);
            layout.addView(web, new android.widget.FrameLayout.LayoutParams(-1, -1));
            voiceSession.setVideoStrip(new RoomVideoStrip(video, web));
            setContentView(layout);
            web.loadUrl(INDEX_URL);
        } catch (Exception e) {
            android.widget.TextView fallback = new android.widget.TextView(this);
            fallback.setText("VOXLIVE acilamadi. Lutfen yeni surumu deneyin.");
            fallback.setTextSize(19);
            fallback.setPadding(26, 42, 26, 26);
            setContentView(fallback);
        }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == PROFILE_PHOTO_REQUEST) {
            android.webkit.ValueCallback<Uri[]> callback = profilePhotoResult;
            profilePhotoResult = null;
            if (callback != null) {
                Uri selected = resultCode == RESULT_OK && data != null ? data.getData() : null;
                callback.onReceiveValue(selected != null && "content".equals(selected.getScheme())
                        ? new Uri[]{selected} : null);
            }
            return;
        }
        if (requestCode != EXPORT_BANNER_REQUEST) return;
        byte[] png = bannerPng;
        bannerPng = null;
        if (resultCode != RESULT_OK || png == null || data == null || data.getData() == null) return;
        try (OutputStream output = getContentResolver().openOutputStream(data.getData())) {
            if (output == null) throw new IllegalStateException("Null output stream");
            output.write(png);
            output.flush();
            Toast.makeText(this, "VOXLIVE banner kaydedildi.", Toast.LENGTH_LONG).show();
        } catch (Exception e) {
            Toast.makeText(this, "Banner kaydedilemedi.", Toast.LENGTH_LONG).show();
        }
    }

    @Override public void onBackPressed() {
        if (liveRooms != null && liveRooms.hasActiveRoom() && web != null) {
            web.evaluateJavascript("document.getElementById('leave-live-room').click()", null);
        } else if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override public void onRequestPermissionsResult(int requestCode,String[] permissions,int[] results){
        super.onRequestPermissionsResult(requestCode,permissions,results);
        if (requestCode == CAMERA_PERMISSION_REQUEST || requestCode == BACKGROUND_NOTIFICATION_REQUEST) {
            boolean camera = requestCode == CAMERA_PERMISSION_REQUEST;
            Integer connection = camera ? cameraPermissionConnection : backgroundPermissionConnection;
            if (camera) cameraPermissionConnection = null;
            else backgroundPermissionConnection = null;
            if (connection == null || voiceSession == null || !connection.equals(voiceSession.getActiveConnection())) return;
            if (results.length == 0 || results[0] != PackageManager.PERMISSION_GRANTED) {
                emitVoiceStatus("mic-error", camera ? "Kamera izni verilmedi." : "Arka plan sesi için bildirim izni gerekiyor.");
            } else if (camera) voiceSession.setCameraEnabled(true);
            else voiceSession.setBackgroundAudio(true);
            return;
        }
        if(requestCode!=RECORD_AUDIO_PERMISSION_REQUEST)return;
        Integer connection = microphonePermissionConnection;
        microphonePermissionConnection = null;
        if (connection == null || voiceSession == null
                || !connection.equals(voiceSession.getActiveConnection())) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            voiceSession.setMicrophoneEnabled(true);
        } else {
            emitVoiceStatus("mic-error", "Mikrofon izni verilmedi; mikrofon kapalı kalacak.");
        }
    }
    @Override protected void onStart() {
        super.onStart();
        if (database != null) {
            database.document("publicSettings/app").addSnapshotListener(this, (settings, error) -> {
                if (error == null && settings != null) showAnnouncement(settings.getString("announcement"));
            });
        }
        if (voiceSession != null) voiceSession.setForeground(true);
    }

    @Override public void onStop(){
        if (voiceSession != null && cameraPermissionConnection == null
                && microphonePermissionConnection == null && backgroundPermissionConnection == null)
            voiceSession.setForeground(false);
        super.onStop();
    }
    @Override public void onDestroy() {
        bannerPng = null;
        if (profilePhotoResult != null) profilePhotoResult.onReceiveValue(null);
        profilePhotoResult = null;
        if (phoneSignIn != null) phoneSignIn.cancel();
        pageReady = false;
        if (liveRooms != null) liveRooms.stop();
        if (directMessages != null) directMessages.close();
        if (voiceSession != null) voiceSession.close();
        if (web != null) {
            web.removeJavascriptInterface("VOXLIVEAndroid");
            web.removeJavascriptInterface("VOXLIVEAuth");
            web.removeJavascriptInterface("VOXLIVELive");
            web.removeJavascriptInterface("VOXLIVEVoice");
            web.removeJavascriptInterface("VOXLIVECommunity");
            if (BuildConfig.DEBUG) web.removeJavascriptInterface("VOXLIVEDebugVoice");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
