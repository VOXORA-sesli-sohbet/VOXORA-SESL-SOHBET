package com.voxlive.app;

import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

final class AppUpdate {
    private static final String REPOSITORY = "https://raw.githubusercontent.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/";
    private static final String MANIFEST = REPOSITORY + "apk-download/update.json";
    private final MainActivity activity;
    private boolean checking;

    AppUpdate(MainActivity activity) {
        this.activity = activity;
    }

    void check() {
        if (checking) return;
        checking = true;
        notice("Güncelleme denetleniyor…");
        new Thread(() -> {
            try {
                JSONObject update = readManifest();
                int versionCode = update.getInt("versionCode");
                String versionName = update.getString("versionName");
                String revision = update.getString("revision");
                if (!BuildConfig.APPLICATION_ID.equals(update.getString("packageName"))
                        || versionCode <= 0 || !versionName.matches("[0-9]+\\.[0-9]+\\.[0-9]+")
                        || !revision.matches("[a-f0-9]{40}")) {
                    throw new IllegalArgumentException("Invalid update metadata");
                }
                activity.runOnUiThread(() -> {
                    checking = false;
                    if (activity.isFinishing() || activity.isDestroyed()) return;
                    if (versionCode <= BuildConfig.VERSION_CODE) {
                        notice("VOXLİVE güncel.");
                        return;
                    }
                    new AlertDialog.Builder(activity)
                            .setTitle("VOXLİVE " + versionName + " hazır")
                            .setMessage("APK tarayıcıda indirilecek. İndikten sonra Android kurulum ekranında Güncelle’ye dokun.")
                            .setNegativeButton("Vazgeç", null)
                            .setPositiveButton("İndir", (dialog, button) -> download(revision))
                            .show();
                });
            } catch (Exception error) {
                activity.runOnUiThread(() -> {
                    checking = false;
                    if (!activity.isFinishing() && !activity.isDestroyed()) notice("Güncelleme bilgisi alınamadı. Tekrar dene.");
                });
            }
        }, "voxlive-update").start();
    }

    private JSONObject readManifest() throws Exception {
        HttpsURLConnection connection = (HttpsURLConnection) new URL(MANIFEST).openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setUseCaches(false);
        connection.setConnectTimeout(8000);
        connection.setReadTimeout(8000);
        try {
            if (connection.getResponseCode() != 200) throw new IllegalStateException("Update manifest unavailable");
            try (InputStream input = connection.getInputStream(); ByteArrayOutputStream result = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[1024];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (result.size() + count > 4096) throw new IllegalArgumentException("Update manifest too large");
                    result.write(buffer, 0, count);
                }
                return new JSONObject(new String(result.toByteArray(), StandardCharsets.UTF_8));
            }
        } finally {
            connection.disconnect();
        }
    }

    private void download(String revision) {
        try {
            activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(REPOSITORY + revision + "/VOXLIVE.apk")));
        } catch (ActivityNotFoundException error) {
            notice("İndirme bağlantısını açacak tarayıcı bulunamadı.");
        }
    }

    private void notice(String message) {
        Toast.makeText(activity, message, Toast.LENGTH_SHORT).show();
    }
}
