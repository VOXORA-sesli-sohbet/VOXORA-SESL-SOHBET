package com.voxlive.app;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.net.ssl.HttpsURLConnection;

/**
 * Updates only APK-installed preview builds.
 * Google Play builds MUST use Play-managed updates, not REQUEST_INSTALL_PACKAGES.
 * No Firebase/LiveKit credentials are read here and no installation is silent.
 */
final class AppUpdateManager {
    interface Listener { void onStatus(JSONObject data); }
    private static final String METADATA =
        "https://raw.githubusercontent.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/main/updates/latest.json";
    private static final String RELEASE_ROOT =
        "https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/releases/download/";
    private static final long MAX_APK_BYTES = 200L * 1024L * 1024L;
    private final Activity activity;
    private final Listener listener;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private volatile boolean stopped;
    private Update available;

    AppUpdateManager(Activity activity, Listener listener) {
        this.activity = activity;
        this.listener = listener;
    }

    private static final class Update {
        final int versionCode;
        final String version, url, digest, notes;
        Update(int code, String version, String url, String digest, String notes) {
            this.versionCode = code;
            this.version = version;
            this.url = url;
            this.digest = digest;
            this.notes = notes;
        }
    }

    private void notifyUi(String state, String message, Update update, int percent, boolean silent) {
        try {
            JSONObject event = new JSONObject();
            event.put("state", state);
            event.put("message", message);
            event.put("installedVersion", BuildConfig.VERSION_NAME);
            event.put("installedCode", BuildConfig.VERSION_CODE);
            event.put("silent", silent);
            if (update != null) {
                event.put("version", update.version);
                event.put("versionCode", update.versionCode);
                event.put("notes", update.notes);
            }
            if (percent >= 0) event.put("percent", percent);
            activity.runOnUiThread(() -> { if (!stopped) listener.onStatus(event); });
        } catch (Exception ignored) {}
    }

    void check(boolean silent) {
        if (stopped) return;
        if (!BuildConfig.DEBUG) {
            notifyUi("store", "Mağaza sürümü Google Play üzerinden güncellenir.", null, -1, silent);
            return;
        }
        notifyUi("checking", "Yeni sürüm kontrol ediliyor…", null, -1, silent);
        worker.execute(() -> {
            HttpsURLConnection connection = null;
            try {
                connection = (HttpsURLConnection) new URL(METADATA).openConnection();
                connection.setConnectTimeout(12000);
                connection.setReadTimeout(12000);
                connection.setInstanceFollowRedirects(false);
                connection.setRequestProperty("Accept", "application/json");
                int status = connection.getResponseCode();
                if (status == 404) {
                    available = null;
                    notifyUi("unavailable", "Henüz güncelleme yayını hazırlanmadı.", null, -1, silent);
                    return;
                }
                if (status != 200) throw new IllegalStateException("Metadata response unavailable");
                byte[] content = readSmall(connection.getInputStream(), 8192);
                JSONObject data = new JSONObject(new String(content, StandardCharsets.UTF_8));
                if (!data.optBoolean("enabled", false)) {
                    available = null;
                    notifyUi("none", "Şu anda yayımlanmış yeni sürüm yok.", null, -1, silent);
                    return;
                }
                String packageName = data.optString("packageName", "");
                int versionCode = data.optInt("versionCode", -1);
                String version = data.optString("versionName", "");
                String url = data.optString("apkUrl", "");
                String checksum = data.optString("sha256", "").toLowerCase(Locale.ROOT);
                String notes = data.optString("notes", "");
                if (!activity.getPackageName().equals(packageName) ||
                        versionCode <= 0 || versionCode > 100000000 ||
                        version.length() < 1 || version.length() > 35 ||
                        !checksum.matches("^[0-9a-f]{64}$") ||
                        notes.length() > 1000 ||
                        !trustedReleaseUrl(url)) {
                    throw new IllegalArgumentException("Invalid update metadata");
                }
                if (versionCode <= BuildConfig.VERSION_CODE) {
                    available = null;
                    notifyUi("none", "VOXLİVE güncel.", null, -1, silent);
                    return;
                }
                available = new Update(versionCode, version, url, checksum, notes);
                notifyUi("available", "VOXLİVE " + version + " güncellemesi hazır.", available, -1, silent);
            } catch (Exception error) {
                available = null;
                notifyUi("error", "Güncelleme kontrol edilemedi. İnternet bağlantını kontrol et.", null, -1, silent);
            } finally {
                if (connection != null) connection.disconnect();
            }
        });
    }

    void installOrDownload() {
        if (stopped) return;
        if (!BuildConfig.DEBUG) {
            activity.runOnUiThread(() -> {
                try {
                    activity.startActivity(new Intent(Intent.ACTION_VIEW,
                        Uri.parse("https://play.google.com/store/apps/details?id=" + activity.getPackageName())));
                } catch (Exception error) {
                    notifyUi("error", "Google Play açılamadı.", null, -1, false);
                }
            });
            return;
        }
        worker.execute(() -> {
            Update update = available;
            if (update == null) {
                notifyUi("error", "Önce güncellemeleri kontrol et.", null, -1, false);
                return;
            }
            File directory = new File(activity.getCacheDir(), "updates");
            if (!directory.exists() && !directory.mkdirs()) {
                notifyUi("error", "Güncelleme için depolama alanı hazırlanamadı.", update, -1, false);
                return;
            }
            File apk = new File(directory, "VOXLIVE-" + update.versionCode + ".apk");
            File partial = new File(directory, "VOXLIVE-" + update.versionCode + ".part");
            try {
                if (!validApk(apk, update)) {
                    if (apk.exists()) apk.delete();
                    download(update, partial, apk);
                }
                notifyUi("ready", "APK doğrulandı. Kurulumu Android onaylayacak.", update, 100, false);
                activity.runOnUiThread(() -> {
                    if (!stopped) startInstaller(apk, update);
                });
            } catch (Exception error) {
                if (partial.exists()) partial.delete();
                notifyUi("error", "Güncelleme güvenli biçimde indirilemedi veya doğrulanamadı.", update, -1, false);
            }
        });
    }

    private void startInstaller(File apk, Update update) {
        if (Build.VERSION.SDK_INT >= 26 &&
                !activity.getPackageManager().canRequestPackageInstalls()) {
            notifyUi("permission", "Android'de bu uygulamaya kurulum izni ver, sonra Güncelle'ye tekrar dokun.", update, -1, false);
            try {
                Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + activity.getPackageName()));
                activity.startActivity(settings);
            } catch (Exception error) {
                notifyUi("error", "Kurulum izni ayarları açılamadı.", update, -1, false);
            }
            return;
        }
        try {
            Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".updates", apk);
            Intent install = new Intent(Intent.ACTION_VIEW);
            install.setDataAndType(uri, "application/vnd.android.package-archive");
            install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            activity.startActivity(install);
            notifyUi("installer", "Android kurulum onayı açıldı. Verilerin korunması için uygulamayı silme.", update, -1, false);
        } catch (Exception error) {
            notifyUi("error", "Android APK yükleyicisi açılamadı.", update, -1, false);
        }
    }

    private void download(Update update, File partial, File target) throws Exception {
        URL url = new URL(update.url);
        HttpsURLConnection connection = null;
        try {
            for (int redirect = 0; redirect < 6; redirect++) {
                if (!trustedDownloadHost(url)) throw new SecurityException("Untrusted download host");
                connection = (HttpsURLConnection) url.openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(15000);
                connection.setReadTimeout(45000);
                connection.setRequestProperty("Accept", "application/octet-stream");
                int status = connection.getResponseCode();
                if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
                    String location = connection.getHeaderField("Location");
                    if (location == null) throw new SecurityException("Invalid redirect");
                    url = new URL(url, location);
                    connection.disconnect();
                    connection = null;
                    continue;
                }
                if (status != 200) throw new IllegalStateException("APK download failed");
                long expected = connection.getContentLengthLong();
                if (expected > MAX_APK_BYTES) throw new SecurityException("Oversized APK");
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                long downloaded = 0;
                int lastProgress = -1;
                notifyUi("downloading", "APK indiriliyor…", update, 0, false);
                try (InputStream stream = connection.getInputStream();
                     FileOutputStream output = new FileOutputStream(partial, false)) {
                    byte[] buffer = new byte[32768];
                    int count;
                    while ((count = stream.read(buffer)) >= 0) {
                        if (Thread.currentThread().isInterrupted()) throw new InterruptedException();
                        if (count == 0) continue;
                        downloaded += count;
                        if (downloaded > MAX_APK_BYTES) throw new SecurityException("APK size exceeds limit");
                        output.write(buffer, 0, count);
                        digest.update(buffer, 0, count);
                        if (expected > 0) {
                            int progress = (int) Math.min(99, downloaded * 100L / expected);
                            if (progress / 10 > lastProgress / 10) {
                                lastProgress = progress;
                                notifyUi("downloading", "APK indiriliyor…", update, progress, false);
                            }
                        }
                    }
                    output.getFD().sync();
                }
                if (!hex(digest.digest()).equals(update.digest)) throw new SecurityException("APK checksum mismatch");
                if (!partial.renameTo(target)) throw new IllegalStateException("Cannot move downloaded APK");
                if (!validApk(target, update)) throw new SecurityException("APK signature/package mismatch");
                return;
            }
            throw new SecurityException("Too many redirects");
        } finally {
            if (connection != null) connection.disconnect();
            if (partial.exists()) partial.delete();
        }
    }

    private boolean validApk(File apk, Update update) {
        if (!apk.isFile() || apk.length() < 1024 || apk.length() > MAX_APK_BYTES) return false;
        try (FileInputStream stream = new FileInputStream(apk)) {
            MessageDigest hash = MessageDigest.getInstance("SHA-256");
            byte[] bytes = new byte[32768];
            int len;
            while ((len = stream.read(bytes)) >= 0) if (len > 0) hash.update(bytes, 0, len);
            if (!hex(hash.digest()).equals(update.digest)) return false;

            PackageManager pm = activity.getPackageManager();
            int flags = PackageManager.GET_SIGNATURES;
            if (Build.VERSION.SDK_INT >= 28) flags |= PackageManager.GET_SIGNING_CERTIFICATES;
            PackageInfo current = pm.getPackageInfo(activity.getPackageName(), flags);
            PackageInfo candidate = pm.getPackageArchiveInfo(apk.getAbsolutePath(), flags);
            if (candidate == null || !activity.getPackageName().equals(candidate.packageName)) return false;
            long code = Build.VERSION.SDK_INT >= 28 ? candidate.getLongVersionCode() : candidate.versionCode;
            if (code != update.versionCode || code <= BuildConfig.VERSION_CODE) return false;
            Signature[] existing = signers(current);
            Signature[] next = signers(candidate);
            return existing != null && next != null && existing.length == next.length &&
                existing.length > 0 && Arrays.asList(existing).containsAll(Arrays.asList(next));
        } catch (Exception error) { return false; }
    }

    private static Signature[] signers(PackageInfo info) {
        if (Build.VERSION.SDK_INT >= 28 && info.signingInfo != null) {
            return info.signingInfo.getApkContentsSigners();
        }
        return info.signatures;
    }

    private static String hex(byte[] bytes) {
        final char[] chars = "0123456789abcdef".toCharArray();
        char[] result = new char[bytes.length * 2];
        for (int i = 0; i < bytes.length; i++) {
            int b = bytes[i] & 0xff;
            result[i * 2] = chars[b >>> 4];
            result[i * 2 + 1] = chars[b & 15];
        }
        return new String(result);
    }

    private static byte[] readSmall(InputStream stream, int max) throws Exception {
        try (InputStream input = stream) {
            byte[] content = new byte[max + 1];
            int offset = 0, count;
            while (offset < content.length && (count = input.read(content, offset, content.length - offset)) != -1) {
                offset += count;
            }
            if (offset > max) throw new SecurityException("Oversized update metadata");
            return Arrays.copyOf(content, offset);
        }
    }

    private static boolean trustedReleaseUrl(String value) {
        if (!value.startsWith(RELEASE_ROOT) || !value.matches("^[a-zA-Z0-9:/._%+-]+$") ||
                !value.endsWith(".apk")) return false;
        try {
            URL url = new URL(value);
            return url.getProtocol().equals("https") && url.getHost().equals("github.com") &&
                url.getQuery() == null && url.getRef() == null;
        } catch (Exception error) { return false; }
    }

    private static boolean trustedDownloadHost(URL url) {
        if (!"https".equals(url.getProtocol())) return false;
        String host = url.getHost().toLowerCase(Locale.ROOT);
        return host.equals("github.com") || host.equals("release-assets.githubusercontent.com") ||
            host.equals("objects.githubusercontent.com");
    }

    void close() {
        stopped = true;
        worker.shutdownNow();
    }
}
