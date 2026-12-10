package com.voxlive.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.net.Uri;
import android.graphics.Color;
import android.os.CancellationSignal;
import android.view.View;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import com.google.firebase.auth.FirebaseAuthException;
import com.google.firebase.auth.FirebaseAuthMultiFactorException;
import com.google.firebase.auth.GoogleAuthProvider;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.auth.TotpMultiFactorGenerator;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.net.ssl.HttpsURLConnection;

public final class OwnerActivity extends Activity {
    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String PAGE = "https://" + ASSET_HOST + "/owner/index.html";
    private static final String API = "https://voxlive-backend-bplr.onrender.com/admin/api";
    private static String assetType(String path) {
        if (path == null) return null;
        switch (path) {
            case "/owner/index.html": return "text/html";
            case "/owner/style.css":
            case "/owner/mobile.css": return "text/css";
            case "/owner/app.js":
            case "/owner/workspace.js": return "text/javascript";
            default: return null;
        }
    }

    private final ExecutorService network = Executors.newFixedThreadPool(3);
    private final FirebaseAuth.AuthStateListener accountListener = ignored -> {
        if (currentAccount() == null && this.web != null) {
            ownerVerified = false;
            verificationRequired = false;
            recentLoginRequired = false;
            verificationStatus("Oturum kapandı. Uygulamaya dönüp Google hesabınla yeniden giriş yap.", false);
        }
    };
    private FirebaseAuth auth;
    private String uid;
    private boolean ownerVerified;
    private boolean verificationRequired;
    private boolean recentLoginRequired;
    private boolean refreshNextToken;
    private boolean enrollmentAvailable;
    private boolean verifying;
    private final CancellationSignal credentialCancellation = new CancellationSignal();
    private WebView web;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        auth = FirebaseAuth.getInstance();
        FirebaseUser user = auth.getCurrentUser();
        if (user == null) {
            finish();
            return;
        }
        uid = user.getUid();
        auth.addAuthStateListener(accountListener);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        getWindow().setStatusBarColor(Color.rgb(251, 249, 255));
        getWindow().setNavigationBarColor(Color.rgb(251, 249, 255));
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(251, 249, 255));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new Bridge(), "OwnerAndroid");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                if (PAGE.equals(url) && view == web && !isFinishing()) {
                    view.evaluateJavascript("window.ownerPageReady = true; window.ownerRefresh?.()", null);
                }
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.isForMainFrame() || !PAGE.equals(request.getUrl().toString());
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!ASSET_HOST.equals(uri.getHost())) return null;
                String type = assetType(uri.getPath());
                if (!"https".equals(uri.getScheme()) || type == null) {
                    return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", java.util.Collections.emptyMap(), null);
                }
                try {
                    Map<String, String> headers = java.util.Collections.singletonMap("Content-Security-Policy",
                            "default-src 'none'; script-src 'self'; style-src 'self'; img-src https: data:; "
                                    + "base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
                    return new WebResourceResponse(type, "UTF-8", 200, "OK", headers,
                            getAssets().open(uri.getPath().substring(1)));
                } catch (IOException error) {
                    return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", java.util.Collections.emptyMap(), null);
                }
            }
        });
        FrameLayout layout = new FrameLayout(this);
        layout.setFitsSystemWindows(true);
        layout.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(layout);
        web.loadUrl(PAGE);
    }

    private FirebaseUser currentAccount() {
        FirebaseUser user = auth == null ? null : auth.getCurrentUser();
        return user != null && user.getUid().equals(uid) ? user : null;
    }

    public final class Bridge {
        @JavascriptInterface public void close() {
            runOnUiThread(OwnerActivity.this::finish);
        }

        @JavascriptInterface public void verify() {
            runOnUiThread(OwnerActivity.this::verifyOwner);
        }

        @JavascriptInterface public void enroll() {
            runOnUiThread(() -> {
                FirebaseUser user = currentAccount();
                if (user == null || !verificationRequired || !enrollmentAvailable || verifying || isFinishing()) return;
                verifying = true;
                verificationStatus("Doğrulama anahtarı alınıyor…", false);
                enrollAuthenticator(user);
            });
        }

        @JavascriptInterface public void request(int id, String raw) {
            runOnUiThread(() -> send(id, raw));
        }
    }

    private void send(int id, String raw) {
        FirebaseUser user = currentAccount();
        if (web == null || isFinishing() || !PAGE.equals(web.getUrl())) return;
        if (user == null) {
            reply(id, false, message("Oturum kapandı. Uygulamaya dönüp yeniden giriş yap."));
            return;
        }

        final String action;
        try {
            if (raw == null || raw.length() > 2500) throw new JSONException("Invalid request");
            action = new JSONObject(raw).getString("action");
        } catch (JSONException error) {
            reply(id, false, message("Geçersiz işlem."));
            return;
        }
        if (!"session".equals(action) && !ownerVerified) {
            reply(id, false, message("Uygulama sahibi yetkisi gerekiyor."));
            return;
        }
        // Only native code reads the Firebase token. Every action is checked by the server.
        boolean forceRefresh = "session".equals(action) || refreshNextToken;
        user.getIdToken(forceRefresh).addOnCompleteListener(this, task -> {
            if (currentAccount() == null || isFinishing() || web == null) return;
            String token = task.isSuccessful() ? task.getResult().getToken() : null;
            if (token == null) {
                reply(id, false, message("Oturum doğrulanamadı. Tekrar giriş yap."));
                return;
            }
            if (forceRefresh) refreshNextToken = false;
            network.execute(() -> post(id, action, raw, token));
        });
    }

    private void post(int id, String action, String raw, String token) {
        HttpsURLConnection connection = null;
        try {
            connection = (HttpsURLConnection) new URL(API).openConnection();
            connection.setRequestMethod("POST");
            connection.setInstanceFollowRedirects(false);
            boolean session = "session".equals(action);
            connection.setConnectTimeout(session ? 22000 : 15000);
            connection.setReadTimeout(session ? 50000 : 22000);
            connection.setDoOutput(true);
            connection.setRequestProperty("Authorization", "Bearer " + token);
            connection.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            try (java.io.OutputStream stream = connection.getOutputStream()) {
                stream.write(raw.getBytes(StandardCharsets.UTF_8));
            }
            int code = connection.getResponseCode();
            boolean ok = code >= 200 && code < 300;
            try (InputStream stream = ok ? connection.getInputStream() : connection.getErrorStream()) {
                if (stream == null) throw new IOException("Missing response");
                java.io.ByteArrayOutputStream bytes = new java.io.ByteArrayOutputStream();
                byte[] buffer = new byte[4096];
                for (int read; (read = stream.read(buffer)) != -1;) {
                    if (bytes.size() + read > 1024 * 1024) throw new IOException("Response too large");
                    bytes.write(buffer, 0, read);
                }
                JSONObject data = new JSONObject(bytes.toString("UTF-8"));
                runOnUiThread(() -> handleResult(id, action, ok, data));
            }
        } catch (SocketTimeoutException error) {
            String text = "session".equals(action)
                    ? "Yönetim sunucusu zamanında yanıt vermedi. Yetkiyi tekrar kontrol et."
                    : "Sunucu zamanında yanıt vermedi. Tekrar kaydetmeden önce işlem geçmişini kontrol et.";
            runOnUiThread(() -> reply(id, false, message(text)));
        } catch (IOException | JSONException error) {
            runOnUiThread(() -> reply(id, false, message("Yönetim sunucusuna ulaşılamadı. Bağlantıyı kontrol et.")));
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private void handleResult(int id, String action, boolean ok, JSONObject data) {
        if (currentAccount() == null || isFinishing()) return;
        if (!"session".equals(action) && !ok
                && ("recent_login_required".equals(data.optString("code"))
                    || data.optString("error").contains("yeniden giriş yap"))) {
            recentLoginRequired = true;
            try {
                data.put("needsRecentGoogle", true);
            } catch (JSONException error) {
                reply(id, false, message("Oturum bilgisi okunamadı."));
                return;
            }
        }
        if ("session".equals(action)) {
            ownerVerified = ok && "owner".equals(data.optString("role"));
            if (!ownerVerified) {
                verificationRequired = !ok && data.optString("error").contains("iki aşamalı giriş gerekiyor");
                if (verificationRequired) {
                    try {
                        data.put("needsVerification", true);
                        boolean hasFactor = !currentAccount().getMultiFactor().getEnrolledFactors().isEmpty();
                        data.put("hasFactor", hasFactor);
                        data.put("enrollmentAvailable", enrollmentAvailable && !hasFactor);
                    } catch (JSONException error) {
                        reply(id, false, message("Doğrulama durumu okunamadı."));
                        return;
                    }
                }
                reply(id, false, ok ? message("Bu hesap uygulama sahibi olarak yetkilendirilmemiş.") : data);
                return;
            }
            verificationRequired = false;
            enrollmentAvailable = false;
            try {
                data.put("uid", uid);
            } catch (JSONException error) {
                reply(id, false, message("Hesap bilgisi okunamadı."));
                return;
            }
        }
        reply(id, ok, data);
    }

    private void verifyOwner() {
        FirebaseUser user = currentAccount();
        if (user == null || (!verificationRequired && !recentLoginRequired) || verifying || isFinishing()) return;
        int resource = getResources().getIdentifier("default_web_client_id", "string", getPackageName());
        if (resource == 0) {
            verificationStatus("Google doğrulaması bu APK'da yapılandırılmamış.", true);
            return;
        }
        verifying = true;
        verificationStatus("Mevcut hesabının Google doğrulaması açılıyor…", false);
        try {
            GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(getString(resource)).build();
            GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
            CredentialManager.create(this).getCredentialAsync(this, request, credentialCancellation,
                    this::runOnUiThread, new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                        @Override public void onResult(GetCredentialResponse result) {
                            if (!verificationAlive()) return;
                            try {
                                String token = GoogleIdTokenCredential.createFrom(result.getCredential().getData()).getIdToken();
                                user.reauthenticate(GoogleAuthProvider.getCredential(token, null))
                                        .addOnCompleteListener(OwnerActivity.this::runOnUiThread, task -> {
                                            if (!verificationAlive()) return;
                                            if (task.getException() instanceof FirebaseAuthMultiFactorException) {
                                                FirebaseAuthMultiFactorException required =
                                                        (FirebaseAuthMultiFactorException) task.getException();
                                                new MultiFactorSignIn(OwnerActivity.this, required.getResolver(), error -> {
                                                    if (!verificationAlive()) return;
                                                    if (error == null) finishGoogleVerification(user);
                                                    else endVerification(error);
                                                }).start();
                                            } else if (!task.isSuccessful()) {
                                                endVerification("Google hesabı doğrulanamadı. VOXLİVE'de açık olan hesabı seç.");
                                            } else {
                                                finishGoogleVerification(user);
                                            }
                                        });
                            } catch (Exception error) {
                                endVerification("Google kimlik bilgisi okunamadı. Tekrar dene.");
                            }
                        }

                        @Override public void onError(GetCredentialException error) {
                            if (!verificationAlive()) return;
                            endVerification(error instanceof GetCredentialCancellationException
                                    ? "Google doğrulaması iptal edildi. Buradan tekrar başlatabilirsin."
                                    : "Google doğrulaması açılamadı. Google Play Hizmetlerini kontrol edip tekrar dene.");
                        }
                    });
        } catch (RuntimeException error) {
            endVerification("Google doğrulaması başlatılamadı. Tekrar dene.");
        }
    }

    private void finishGoogleVerification(FirebaseUser user) {
        if (recentLoginRequired) {
            recentLoginRequired = false;
            refreshNextToken = true;
            verifying = false;
            if (verificationAlive()) web.evaluateJavascript("window.ownerRecentLoginReady?.()", null);
        } else {
            enrollmentAvailable = user.getMultiFactor().getEnrolledFactors().isEmpty();
            refreshOwner();
        }
    }

    private boolean verificationAlive() {
        return currentAccount() != null && web != null && !isFinishing() && !isDestroyed();
    }

    private void endVerification(String message) {
        verifying = false;
        verificationStatus(message, verificationRequired || recentLoginRequired);
    }

    private void verificationStatus(String message, boolean enabled) {
        if (web == null || isFinishing() || isDestroyed()) return;
        web.evaluateJavascript("window.ownerVerificationStatus?.(" + JSONObject.quote(message) + "," + enabled + ")", null);
    }

    private void refreshOwner() {
        verifying = false;
        if (verificationAlive()) web.evaluateJavascript("window.ownerRefresh?.()", null);
    }

    private void enrollAuthenticator(FirebaseUser user) {
        user.getMultiFactor().getSession().onSuccessTask(TotpMultiFactorGenerator::generateSecret)
                .addOnCompleteListener(this::runOnUiThread, task -> {
                    if (!verificationAlive()) return;
                    if (!task.isSuccessful()) {
                        Exception failure = task.getException();
                        String error = failure instanceof FirebaseAuthException
                                ? ((FirebaseAuthException) failure).getErrorCode() : "";
                        if ("ERROR_OPERATION_NOT_ALLOWED".equals(error) || "ERROR_UNSUPPORTED_FIRST_FACTOR".equals(error)) {
                            endVerification("Firebase bu hesap için doğrulama uygulamasını etkinleştiremiyor (" + error + ").");
                        } else {
                            endVerification("Doğrulama anahtarı alınamadı. Bağlantıyı kontrol edip tekrar dene."
                                    + (error.isEmpty() ? "" : " (" + error + ")"));
                        }
                        return;
                    }
                    var secret = task.getResult();
                    EditText code = MultiFactorSignIn.codeField(this);
                    TextView key = new TextView(this);
                    key.setText(secret.getSharedSecretKey());
                    key.setTextIsSelectable(true);
                    LinearLayout fields = new LinearLayout(this);
                    fields.setOrientation(LinearLayout.VERTICAL);
                    fields.setPadding(40, 16, 40, 8);
                    fields.addView(key);
                    fields.addView(code);
                    AlertDialog dialog = new AlertDialog.Builder(this, AlertDialog.THEME_DEVICE_DEFAULT_LIGHT)
                            .setTitle("Doğrulama uygulaması")
                            .setMessage("Aşağıdaki anahtarı doğrulama uygulamana ekle. Ardından üretilen kodu yaz.")
                            .setView(fields)
                            .setNeutralButton("Uygulamayı aç", null)
                            .setNegativeButton("İptal", (ignored, which) -> endVerification("Kurulum iptal edildi. Tekrar başlatabilirsin."))
                            .setOnCancelListener(ignored -> endVerification("Kurulum iptal edildi. Tekrar başlatabilirsin."))
                            .setPositiveButton("Etkinleştir", null).create();
                    dialog.setOnShowListener(ignored -> {
                        dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener(view -> {
                            try {
                                secret.openInOtpApp(secret.generateQrCodeUrl(user.getEmail() == null ? "VOXLİVE" : user.getEmail(), "VOXLİVE"));
                            } catch (RuntimeException error) {
                                toast("Telefonuna bir doğrulama uygulaması yükle ve yeniden dene.");
                            }
                        });
                        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
                            String value = code.getText().toString();
                            if (!value.matches("[0-9]{6}")) {
                                code.setError("6 haneli kodu gir.");
                                return;
                            }
                            view.setEnabled(false);
                            user.getMultiFactor().enroll(
                                    TotpMultiFactorGenerator.getAssertionForEnrollment(secret, value), "VOXLİVE")
                                    .addOnCompleteListener(this::runOnUiThread, result -> {
                                        if (!verificationAlive()) return;
                                        if (result.isSuccessful()) {
                                            dialog.dismiss();
                                            endVerification("Doğrulama eklendi. Google ile doğrula düğmesine tekrar bas ve yeni kodunu gir.");
                                        } else {
                                            view.setEnabled(true);
                                            code.setError("Kod doğrulanamadı. Süresi dolmadıysa yeniden dene.");
                                        }
                                    });
                        });
                    });
                    dialog.show();
                    if (dialog.getWindow() != null) {
                        dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                    }
                });
    }

    private void reply(int id, boolean ok, JSONObject data) {
        if (web == null || isFinishing() || !PAGE.equals(web.getUrl()) || (ok && currentAccount() == null)) return;
        web.evaluateJavascript("window.ownerReply(" + id + "," + ok + ","
                + "JSON.parse(" + JSONObject.quote(data.toString()) + "))", null);
    }

    private static JSONObject message(String text) {
        JSONObject message = new JSONObject();
        try {
            message.put("error", text);
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
        return message;
    }

    private void toast(String message) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
    }

    @Override protected void onDestroy() {
        credentialCancellation.cancel();
        if (auth != null) auth.removeAuthStateListener(accountListener);
        network.shutdownNow();
        if (web != null) {
            web.removeJavascriptInterface("OwnerAndroid");
            ((FrameLayout) web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
