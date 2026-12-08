package com.voxlive.app;

import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import javax.net.ssl.HttpsURLConnection;

/** Checks the existing published APK channel; never modifies Firestore user data.
 * Installs only a newer APK with the same package and signing certificate.
 * Android always requests the user's confirmation before installation.
 */
final class AppUpdate {
    private static final String ROOT =
        "https://raw.githubusercontent.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/";
    private static final String MANIFEST = ROOT + "apk-download/update.json";
    private static final long MAX_APK_BYTES = 180L * 1024L * 1024L;
    private final MainActivity activity;
    private volatile boolean busy;
    private File verifiedFile;

    AppUpdate(MainActivity activity) { this.activity = activity; }

    void check() {
        if (busy) { notice("İşlem devam ediyor…"); return; }
        busy = true;
        notice("Güncellemeler denetleniyor…");
        new Thread(() -> {
            HttpsURLConnection connection = null;
            try {
                connection = (HttpsURLConnection) new URL(MANIFEST).openConnection();
                connection.setConnectTimeout(12000);
                connection.setReadTimeout(12000);
                connection.setUseCaches(false);
                if (connection.getResponseCode() != 200) throw new IllegalStateException("Manifest");
                JSONObject data = new JSONObject(new String(readSmall(connection.getInputStream(),4096),StandardCharsets.UTF_8));
                final int code = data.getInt("versionCode");
                final String version = data.getString("versionName");
                final String revision = data.getString("revision");
                final String pkg = data.getString("packageName");
                if (!pkg.equals(BuildConfig.APPLICATION_ID) || code <= 0 ||
                        !version.matches("[0-9]+\\.[0-9]+\\.[0-9]+") ||
                        !revision.matches("[a-f0-9]{40}")) throw new SecurityException("Metadata");
                activity.runOnUiThread(() -> {
                    if (activity.isFinishing() || activity.isDestroyed()) { busy = false; return; }
                    if (code <= BuildConfig.VERSION_CODE) {
                        busy = false;
                        notice("VOXLİVE güncel.");
                        return;
                    }
                    new AlertDialog.Builder(activity)
                        .setTitle("VOXLİVE " + version + " güncellemesi")
                        .setMessage("Yeni APK uygulama içinde indirilecek. Sürüm ve imza doğrulandıktan sonra Android kurulum için onay isteyecek. Hesapların ve profillerin silinmez.")
                        .setNegativeButton("Vazgeç", (d, b) -> busy = false)
                        .setOnCancelListener(d -> busy = false)
                        .setPositiveButton("İndir ve güncelle", (d,b) -> {
                            notice("Güvenli APK indiriliyor…");
                            new Thread(() -> downloadAndInstall(revision,code), "voxlive-apk-download").start();
                        }).show();
                });
            } catch (Exception error) {
                busy = false;
                notice("Güncelleme bilgisi alınamadı. İnterneti kontrol et.");
            } finally {
                if (connection != null) connection.disconnect();
            }
        }, "voxlive-update-check").start();
    }

    private void downloadAndInstall(String revision,int expectedCode) {
        File temp = null;
        try {
            File directory = new File(activity.getCacheDir(),"updates");
            if (!directory.isDirectory() && !directory.mkdirs()) throw new IllegalStateException("Cache");
            temp = new File(directory,"voxlive-" + expectedCode + ".part");
            File ready = new File(directory,"VOXLIVE-" + expectedCode + ".apk");
            if (temp.exists() && !temp.delete()) throw new IllegalStateException("Old download");
            URL url = new URL(ROOT + revision + "/VOXLIVE.apk");
            long size = 0;
            for (int redirect = 0; redirect <= 5; redirect++) {
                if (!"https".equals(url.getProtocol()) ||
                    !("raw.githubusercontent.com".equals(url.getHost()) ||
                      "github.com".equals(url.getHost()) ||
                      "objects.githubusercontent.com".equals(url.getHost())))
                    throw new SecurityException("Untrusted download host");
                HttpsURLConnection conn = (HttpsURLConnection) url.openConnection();
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(45000);
                conn.setInstanceFollowRedirects(false);
                try {
                    int response = conn.getResponseCode();
                    if (response==301 || response==302 || response==303 || response==307 || response==308) {
                        String next = conn.getHeaderField("Location");
                        if (next == null) throw new SecurityException("Redirect");
                        url = new URL(url,next);
                        continue;
                    }
                    if (response != 200 || conn.getContentLengthLong()>MAX_APK_BYTES)
                        throw new IllegalStateException("Download");
                    try (InputStream input = conn.getInputStream();
                         FileOutputStream output = new FileOutputStream(temp,false)) {
                        byte[] buffer=new byte[32768];
                        int n;
                        while ((n=input.read(buffer))!=-1) {
                            size+=n;
                            if (size>MAX_APK_BYTES) throw new SecurityException("APK too big");
                            output.write(buffer,0,n);
                        }
                        output.getFD().sync();
                    }
                    break;
                } finally { conn.disconnect(); }
            }
            if (size<1024 || !verifyApk(temp,expectedCode)) throw new SecurityException("APK signature or version");
            if (ready.exists() && !ready.delete()) throw new IllegalStateException("Old APK");
            if (!temp.renameTo(ready)) throw new IllegalStateException("Move APK");
            verifiedFile=ready;
            activity.runOnUiThread(() -> {
                busy=false;
                if (!activity.isFinishing() && !activity.isDestroyed()) openInstaller(ready);
            });
        } catch (Exception error) {
            if (temp != null) temp.delete();
            busy=false;
            notice("APK indirilemedi veya imzası doğrulanamadı. Eski sürümü silme.");
        }
    }

    private boolean verifyApk(File apk,int expectedCode) {
        try {
            PackageManager pm=activity.getPackageManager();
            int flags=Build.VERSION.SDK_INT>=28 ?
                PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
            PackageInfo current=pm.getPackageInfo(BuildConfig.APPLICATION_ID,flags);
            PackageInfo candidate=pm.getPackageArchiveInfo(apk.getAbsolutePath(),flags);
            if (candidate==null || !BuildConfig.APPLICATION_ID.equals(candidate.packageName))
                return false;
            long code=Build.VERSION.SDK_INT>=28 ? candidate.getLongVersionCode() : candidate.versionCode;
            if (code!=expectedCode || code<=BuildConfig.VERSION_CODE) return false;
            Signature[] a=signers(current),b=signers(candidate);
            return a!=null && b!=null && a.length>0 && a.length==b.length &&
                Arrays.asList(a).containsAll(Arrays.asList(b));
        } catch (Exception e) { return false; }
    }
    private static Signature[] signers(PackageInfo data) {
        if (Build.VERSION.SDK_INT>=28 && data.signingInfo!=null)
            return data.signingInfo.getApkContentsSigners();
        return data.signatures;
    }

    private void openInstaller(File file) {
        if (Build.VERSION.SDK_INT>=26 && !activity.getPackageManager().canRequestPackageInstalls()) {
            notice("Kurulum izni ver, ardından Güncellemeyi denetle'ye tekrar bas.");
            try {
                activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:"+activity.getPackageName())));
            } catch (Exception e) { notice("Android kurulum izni açılamadı."); }
            return;
        }
        try {
            Uri uri=FileProvider.getUriForFile(activity,
                activity.getPackageName()+".updates",file);
            Intent intent=new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri,"application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            activity.startActivity(intent);
            notice("Kurulumu Android ekranından onayla. Uygulamayı silme.");
        } catch (Exception e) { notice("Android APK yükleyicisi açılamadı."); }
    }

    private static byte[] readSmall(InputStream input,int max) throws Exception {
        try(InputStream data=input; ByteArrayOutputStream out=new ByteArrayOutputStream()) {
            byte[] buf=new byte[1024]; int count;
            while ((count=data.read(buf))!=-1) {
                if (out.size()+count>max) throw new SecurityException("Metadata too large");
                out.write(buf,0,count);
            }
            return out.toByteArray();
        }
    }
    private void notice(String msg) {
        activity.runOnUiThread(() -> {
            if (!activity.isFinishing() && !activity.isDestroyed())
                Toast.makeText(activity,msg,Toast.LENGTH_LONG).show();
        });
    }
}
