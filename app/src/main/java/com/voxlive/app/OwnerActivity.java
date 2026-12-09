package com.voxlive.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.net.Uri;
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
            case "/owner/style.css": return "text/css";
            case "/owner/app.js":
            case "/owner/workspace.js": return "text/javascript";
            default: return null;
        }
    }

    private final ExecutorService network = Executors.newFixedThreadPool(3);
    private final FirebaseAuth.AuthStateListener accountListener = ignored -> {
        if (currentAccount() == null) finish();
    };
    private FirebaseAuth auth;
    private String uid;
    private boolean ownerVerified;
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
        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new Bridge(), "OwnerAndroid");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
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

        @JavascriptInterface public void request(int id, String raw) {
            runOnUiThread(() -> send(id, raw));
        }
    }

    private void send(int id, String raw) {
        FirebaseUser user = currentAccount();
        if (user == null || web == null || isFinishing() || !PAGE.equals(web.getUrl())) return;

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
        user.getIdToken("session".equals(action)).addOnCompleteListener(this, task -> {
            if (currentAccount() == null || isFinishing() || web == null) return;
            String token = task.isSuccessful() ? task.getResult().getToken() : null;
            if (token == null) {
                reply(id, false, message("Oturum doğrulanamadı. Tekrar giriş yap."));
                return;
            }
            network.execute(() -> post(id, action, raw, token));
        });
    }

    private void post(int id, String action, String raw, String token) {
        HttpsURLConnection connection = null;
        try {
            connection = (HttpsURLConnection) new URL(API).openConnection();
            connection.setRequestMethod("POST");
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(20000);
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
        } catch (IOException | JSONException error) {
            runOnUiThread(() -> reply(id, false, message("Yönetim sunucusuna ulaşılamadı. Tekrar dene.")));
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private void handleResult(int id, String action, boolean ok, JSONObject data) {
        if (currentAccount() == null || isFinishing()) return;
        if ("session".equals(action)) {
            ownerVerified = ok && "owner".equals(data.optString("role"));
            if (!ownerVerified) {
                if (!ok && data.optString("error").contains("iki aşamalı giriş gerekiyor")) {
                    showVerificationOptions();
                }
                reply(id, false, ok ? message("Bu hesap uygulama sahibi olarak yetkilendirilmemiş.") : data);
                return;
            }
            try {
                data.put("uid", uid);
            } catch (JSONException error) {
                reply(id, false, message("Hesap bilgisi okunamadı."));
                return;
            }
        }
        reply(id, ok, data);
    }

    private void showVerificationOptions() {
        FirebaseUser user = currentAccount();
        if (user == null) return;
        AlertDialog.Builder dialog = new AlertDialog.Builder(this)
                .setTitle("İki aşamalı doğrulama")
                .setMessage("Uygulama Sahibi ekranını açmak için doğrulama koduyla giriş yap.")
                .setPositiveButton("Tamam", null);
        if (user.getMultiFactor().getEnrolledFactors().isEmpty()) {
            dialog.setMessage("Uygulama Sahibi ekranı için bir doğrulama uygulamasıyla iki aşamalı giriş kur.")
                    .setNeutralButton("Kurulumu başlat", (ignored, which) -> enrollAuthenticator(user));
        }
        dialog.show();
    }

    private void enrollAuthenticator(FirebaseUser user) {
        user.getMultiFactor().getSession().onSuccessTask(TotpMultiFactorGenerator::generateSecret)
                .addOnCompleteListener(this, task -> {
                    if (currentAccount() == null || isFinishing()) return;
                    if (!task.isSuccessful()) {
                        toast("Kurulum başlatılamadı. Google hesabından çıkıp yeniden giriş yap.");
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
                    AlertDialog dialog = new AlertDialog.Builder(this)
                            .setTitle("Doğrulama uygulaması")
                            .setMessage("Aşağıdaki anahtarı doğrulama uygulamana ekle. Ardından üretilen kodu yaz.")
                            .setView(fields)
                            .setNeutralButton("Uygulamayı aç", null)
                            .setNegativeButton("İptal", null)
                            .setPositiveButton("Etkinleştir", null).create();
                    dialog.setOnShowListener(ignored -> {
                        dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener(view -> {
                            try {
                                secret.openInOtpApp(secret.generateQrCodeUrl());
                            } catch (android.content.ActivityNotFoundException error) {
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
                                    .addOnCompleteListener(this, result -> {
                                        if (isFinishing()) return;
                                        if (result.isSuccessful()) {
                                            dialog.dismiss();
                                            toast("Doğrulama eklendi. Çıkış yapıp Google hesabınla tekrar giriş yap.");
                                            finish();
                                        } else {
                                            view.setEnabled(true);
                                            code.setError("Kod doğrulanamadı. Süresi dolmadıysa yeniden dene.");
                                        }
                                    });
                        });
                    });
                    dialog.show();
                });
    }

    private void reply(int id, boolean ok, JSONObject data) {
        if (web == null || isFinishing() || currentAccount() == null || !PAGE.equals(web.getUrl())) return;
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
