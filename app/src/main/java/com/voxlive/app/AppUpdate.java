package com.voxlive.app;

import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.widget.Toast;
import androidx.core.content.FileProvider;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

// This code only installs an APK on an explicit user action.
// Android's system installer still requires user confirmation.
final class AppUpdate {
    private static final String REPOSITORY = "https://raw.githubusercontent.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/";
    private static final String MANIFEST = REPOSITORY + "apk-download/update.json";
    private static final long MAX_APK_BYTES = 160L * 1024L * 1024L;
    private final MainActivity activity;
    private boolean checking;

    AppUpdate(MainActivity activity) { this.activity = activity; }

    void check() {
        if (checking) return;
        checking = true;
        notice("Güncelleme denetleniyor…");
        new Thread(() -> {
            try {
                JSONObject update = readManifest();
                int code = update.getInt("versionCode");
                String version = update.getString("versionName");
                String revision = update.getString("revision");
                String sha256 = update.optString("sha256","");
                if (!BuildConfig.APPLICATION_ID.equals(update.getString("packageName"))
                        || code <= 0 || !version.matches("[0-9]+\\.[0-9]+\\.[0-9]+")
                        || !revision.matches("[a-f0-9]{40}")
                        || (!sha256.isEmpty() && !sha256.matches("[a-f0-9]{64}"))) {
                    throw new IllegalArgumentException("Invalid update metadata");
                }
                activity.runOnUiThread(() -> {
                    checking = false;
                    if (activity.isFinishing() || activity.isDestroyed()) return;
                    if (code <= BuildConfig.VERSION_CODE) {
                        notice("VOXLİVE güncel (" + BuildConfig.VERSION_NAME + ").");
                        return;
                    }
                    new AlertDialog.Builder(activity)
                        .setTitle("VOXLİVE " + version + " hazır")
                        .setMessage("Yeni sürüm uygulama içinde indirilecek. Ardından Android kurulum ekranında Güncelle'ye dokun. Mevcut uygulamayı silme.")
                        .setNegativeButton("Vazgeç", null)
                        .setPositiveButton("İndir ve kur", (dialog, button) -> downloadAndInstall(revision, code, sha256))
                        .show();
                });
            } catch (Exception error) {
                activity.runOnUiThread(() -> {
                    checking = false;
                    if (!activity.isFinishing() && !activity.isDestroyed())
                        notice("Güncelleme bilgisi alınamadı. İnternetini kontrol et.");
                });
            }
        }, "voxlive-update-check").start();
    }

    private JSONObject readManifest() throws Exception {
        HttpsURLConnection connection = open(MANIFEST);
        try {
            if (connection.getResponseCode() != 200) throw new IllegalStateException("No update manifest");
            try (InputStream input = connection.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[1024];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (out.size() + count > 4096) throw new IllegalArgumentException("Manifest too large");
                    out.write(buffer, 0, count);
                }
                return new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));
            }
        } finally { connection.disconnect(); }
    }

    private HttpsURLConnection open(String address) throws Exception {
        HttpsURLConnection connection = (HttpsURLConnection) new URL(address).openConnection();
        connection.setUseCaches(false);
        connection.setConnectTimeout(12000);
        connection.setReadTimeout(30000);
        connection.setInstanceFollowRedirects(false);
        return connection;
    }

    private void downloadAndInstall(String revision, int expectedVersion, String expectedDigest) {
        notice("APK indiriliyor…");
        new Thread(() -> {
            File apk = null;
            try {
                File directory = new File(activity.getCacheDir(),"updates");
                if (!directory.exists() && !directory.mkdirs()) throw new IllegalStateException("Update cache");
                apk = new File(directory,"VOXLIVE-update.apk");
                // The revision is an immutable commit containing a verified signed APK.
                HttpsURLConnection connection = open(REPOSITORY + revision + "/VOXLIVE.apk");
                try {
                    if (connection.getResponseCode()!=200) throw new IllegalStateException("APK unavailable");
                    int length=connection.getContentLength();
                    if (length > MAX_APK_BYTES) throw new IllegalArgumentException("APK too large");
                    MessageDigest hash = MessageDigest.getInstance("SHA-256");
                    long total = 0;
                    try (InputStream input = connection.getInputStream(); FileOutputStream output = new FileOutputStream(apk)) {
                        byte[] buffer = new byte[16384];
                        int count;
                        while ((count = input.read(buffer)) != -1) {
                            total += count;
                            if (total > MAX_APK_BYTES) throw new IllegalArgumentException("APK exceeds size limit");
                            output.write(buffer,0,count);
                            hash.update(buffer,0,count);
                        }
                    }
                    if (total < 1024 * 1024 || (length >= 0 && total != length))
                        throw new IllegalStateException("Incomplete APK");
                    if (!expectedDigest.isEmpty() && !expectedDigest.equals(hex(hash.digest())))
                        throw new SecurityException("APK checksum mismatch");
                } finally { connection.disconnect(); }
                if (!matchesInstalledSigningCertificate(apk,expectedVersion))
                    throw new SecurityException("APK signing identity mismatch");
                File verified = apk;
                activity.runOnUiThread(() -> install(verified));
            } catch (Exception error) {
                if (apk != null) apk.delete();
                activity.runOnUiThread(() -> notice("APK güvenle yüklenemedi. Güncellemeyi tekrar dene."));
            }
        },"voxlive-apk-download").start();
    }

    private boolean matchesInstalledSigningCertificate(File apk, int expectedVersion) throws Exception {
        PackageManager pm=activity.getPackageManager();
        int flags = Build.VERSION.SDK_INT >= 28
            ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo candidate=pm.getPackageArchiveInfo(apk.getAbsolutePath(),flags);
        PackageInfo installed=pm.getPackageInfo(BuildConfig.APPLICATION_ID,flags);
        if(candidate==null || !BuildConfig.APPLICATION_ID.equals(candidate.packageName)) return false;
        long version = Build.VERSION.SDK_INT >= 28 ? candidate.getLongVersionCode() : candidate.versionCode;
        if(version != expectedVersion || version <= BuildConfig.VERSION_CODE) return false;
        android.content.pm.Signature[] candidateSigners=Build.VERSION.SDK_INT >= 28
            ? candidate.signingInfo.getApkContentsSigners() : candidate.signatures;
        android.content.pm.Signature[] installedSigners=Build.VERSION.SDK_INT >= 28
            ? installed.signingInfo.getApkContentsSigners() : installed.signatures;
        if(candidateSigners==null || installedSigners==null || candidateSigners.length!=1 || installedSigners.length!=1)
            return false;
        return Arrays.equals(candidateSigners[0].toByteArray(),installedSigners[0].toByteArray());
    }

    private String hex(byte[] bytes) {
        StringBuilder out=new StringBuilder();
        for (byte value:bytes) out.append(String.format(java.util.Locale.US,"%02x",value & 0xff));
        return out.toString();
    }

    private void install(File file) {
        if (activity.isFinishing() || activity.isDestroyed()) return;
        try {
            Uri uri=FileProvider.getUriForFile(activity,BuildConfig.APPLICATION_ID+".updates",file);
            Intent intent=new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri,"application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            activity.startActivity(intent);
        } catch (ActivityNotFoundException | IllegalArgumentException error) {
            notice("APK kurulum ekranı açılamadı. Android yükleme izinlerini kontrol et.");
        }
    }

    private void notice(String message) {
        Toast.makeText(activity,message,Toast.LENGTH_LONG).show();
    }
}
