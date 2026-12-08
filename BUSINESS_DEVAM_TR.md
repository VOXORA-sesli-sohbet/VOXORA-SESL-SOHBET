# VOXLİVE · 0.14.7’den devam ve telefon testi

Kontrol tarihi: **9 Aralık 2026 (UTC+3)**. Bu belge mevcut kaynak kodu, indirilen APK ve bu turda alınan canlı yanıtları ayırır. İki gerçek telefonla görüntü aktarımı ve Android üzerinde güncelleme kurulumu henüz doğrulanmadı.

## 1. Korunan devam noktası

| Alan | Doğrulanan değer |
| --- | --- |
| GitHub | [VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET) |
| İncelenen `main` | `0b9dace39798b5c63be786f905f38df39bb71da7` |
| Son commit | `Restore the room layout and add in-app Android update checks` |
| Commit zamanı | 9 Aralık 2026, 01:09:10 (UTC+3) |
| Dağıtılan Android sürümü | **0.14.7**, `versionCode 25` |
| Android paketi | `com.voxlive.app.preview` |
| Firebase | `voxlive-9be45` |
| Backend | `https://voxlive-backend-bplr.onrender.com` |
| Android token yolu | `https://voxlive-backend-bplr.onrender.com/voiceToken` |
| Kullanıcının LiveKit adresi | `wss://voxlive-8v5448w4.livekit.cloud` |
| APK dalı | `apk-download`, kontrol edilen uç `30501dbcbf708304c43cefcb415fc044231e200c` |
| APK dosyasını içeren commit | `72e8bca77f0da6d036de6238a67e0a6c958aaad0` |
| Devam taslağı | [PR #3](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/pull/3), `codex/voxlive-continuity-review-20261209` |
| Yeni kaynak adayı | **0.14.8**, `versionCode 26`; henüz dağıtılmış APK değildir |

Mevcut devam taslağı, önceki `04955b9` çalışması korunarak güncel `main` ile üç yönlü birleştirildi. Geri getirilen oda düzeni, **Ben → Ayarlar → Güncellemeyi denetle** ve `AppUpdate.java` korunur. Eski taslak dosyalar güncel uygulamanın üzerine topluca kopyalanmadı. PR #1, #2 ve #4 bu işlemle birleştirilmedi veya kapatılmadı.

Çalışan Google/SMS giriş kodu, LiveKit ses/video çekirdeği, arka plan ses servisi, Firebase projesi, backend ve mevcut imzalama anahtarı korunur. Bu turda `main`, `apk-download`, üretim verileri, Firebase kuralları veya Render ayarları değiştirilmez. Ücretli hizmet, yeni VPS, plan yükseltmesi, gerçek SMS gönderimi ve Play Store yayımı başlatılmaz.

## 2. İndirilen 0.14.7 APK’sının doğrulaması

[Mevcut imzalı VOXLIVE.apk](https://raw.githubusercontent.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/72e8bca77f0da6d036de6238a67e0a6c958aaad0/VOXLIVE.apk) dosyasının kendisi indirilip Android Build Tools ile incelendi.

| Kontrol | Sonuç |
| --- | --- |
| Dosya boyutu | 63.055.064 bayt |
| Android paketi | `com.voxlive.app.preview` |
| APK sürümü | `0.14.7` / `25` |
| Android minimum sürüm / hedef SDK | `minSdk 24`, `targetSdk 35` |
| APK imzası | `apksigner verify`: başarılı; v2 ve v3 imzaları geçerli; tek imzacı |
| Sertifika | `CN=VOXLIVE`, mevcut release sertifikasıyla eşleşiyor |
| Git blob SHA-1 | `20855923642a6b1e39ef83f61a67fa1a1bcdbf7d` |
| Kaynak/arayüz eşleşmesi | APK içindeki `index.html`, `live-rooms.js`, `community.js`, `app-style.css`, `room-stage.css` ve `mic-mode.js` incelenen `main` ile bayt düzeyinde aynı |

APK SHA-256:

```text
310685e7d8c382c69024bb90f5ddf5c76ab9dcec571cc99e66542d7452166f87
```

Mevcut imza sertifikasının SHA-256’sı:

```text
a17b82a2b0b8f821d6d97b65c5a5e2d4c7dedfa5e81497d703a41ac40408faa4
```

Sertifikanın SHA-1’i `835739c5b9438760af965560d0e26234b2d2a43d`. Bunlar açık sertifika parmak izleridir; özel anahtar veya parola değildir.

[İmzalı derleme 48173207363](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/actions/runs/48173207363) güncel `main` commit’inden başarıyla tamamlandı: `assembleRelease`, `bundleRelease`, `lintRelease`, imzalama ve artifact yükleme başarılı. [VOXLIVE-Signed-APK artifact’i](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/actions/runs/48173207363/artifacts/16223582278) kontrol sırasında erişilebilirdi. APK dalındaki doğrudan indirme ayrı bir dağıtım yoludur; GitHub Actions artifact süre sınırına bağlı değildir.

İmzanın geçerli olması, kullanıcının telefonunda kurulu dosyanın imzasını veya cihaz üzerindeki veri korunmasını tek başına doğrulamaz. Uygulamayı silmeden güncelleme testi ayrıca yapılmalıdır.

## 3. Güncelleme düğmesinin şu anki davranışı

[Dağıtılan update.json](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/blob/apk-download/update.json):

```json
{"packageName":"com.voxlive.app.preview","versionCode":25,"versionName":"0.14.7","revision":"72e8bca77f0da6d036de6238a67e0a6c958aaad0"}
```

`revision` Android kaynak commit’i değil, APK dosyasını içeren değişmez commit’tir. Farklı olması hata değildir. `AppUpdate.java` paket/sürüm/revizyon biçimini doğrular ve APK bağlantısını bu commit üzerinden kurar.

- Telefonda **0.14.7 / 25** varsa **Ben → Ayarlar → Güncellemeyi denetle** sonucunda **“VOXLİVE güncel.”** beklenir.
- Daha yüksek sürüm kodu yayımlandığında uygulama sürüm onayı gösterir. **İndir** tarayıcıyı açar; APK indikten sonra Android kurulum ekranındaki **Güncelle** işlemi kullanıcı tarafından tamamlanır.
- Bu akış mağaza üzerinden veya sessizce kurulum yapmaz. Bu ilk sürümde APK indirmesini tarayıcı yönetir.
- Taslak kaynak **0.14.8 / 26** yapılmıştır. Henüz bu sürüme ait yeni imzalı APK veya değiştirilmiş `update.json` yoktur.
- `update.json` içindeki sürümü artırıp eski APK’ya işaret etmek geçerli güncelleme testi değildir. Yeni sürüm adı/kodu, dosyanın gerçek Android manifest’iyle eşleşmelidir.

## 4. Canlı bağlantılar ve admin engeli

Bu turda **9 Aralık 2026, yaklaşık 01:37–01:40 (UTC+3)** aralığında yeniden kontrol edildi:

| Kontrol | Yanıt | Kanıtladığı kapsam |
| --- | --- | --- |
| [GET /healthz](https://voxlive-backend-bplr.onrender.com/healthz) | HTTP 200, `{"ok":true}` | Render süreci yanıtlıyor. |
| [GET /readyz](https://voxlive-backend-bplr.onrender.com/readyz) | HTTP 200, `{"ready":true,"livekit":true,"firestore":true}` | Backend yapılandırılmış LiveKit yönetim API’sine ve Firestore’a erişebiliyor. |
| Hazırlık revizyonu | `311191a26d6cfa74cc4d60b72c288b1e6c8cf33a` | `main` daha yeni, ancak backend/Firebase kaynak dosyaları aynı. |
| [GET /admin/](https://voxlive-backend-bplr.onrender.com/admin/) | HTTP 200 | Panel sayfası sunuluyor. |
| [GET /admin/config](https://voxlive-backend-bplr.onrender.com/admin/config) | `projectId=voxlive-9be45`; `apiKey` ve `authDomain` boş | **Admin girişinin Firebase Web ayarları eksik.** |
| Kimliksiz POST /voiceToken, boş JSON | HTTP 401 | Girişsiz ses jetonu isteği reddediliyor. |
| Kimliksiz POST /admin/api, boş JSON | HTTP 401 | Girişsiz yönetim isteği reddediliyor. |

`/readyz` en fazla 60 saniyelik iç önbellek kullanır. Bu sonuç, Google hesabıyla gerçek cihaz girişini, mikrofon/kamera taşınmasını veya hesabın faturalandırma planını kanıtlamaz. Backend’in kullandığı tam LiveKit URL’si bu yanıtta açıklanmaz.

Admin sayfası açılıyor olsa da `functions/admin/app.js`, boş `apiKey` veya `authDomain` görünce Firebase girişini başlatmaz. Bu engel Android Google girişinden ayrıdır. Düzeltme, mevcut Firebase Web uygulamasının config değerlerini mevcut Render servisindeki `ADMIN_WEB_API_KEY` ve `ADMIN_WEB_AUTH_DOMAIN` alanlarına bağlamaktır. Ardından yetkili alan, sahip UID/claim ve ikinci faktör ayrıca doğrulanır. Bu turda canlı ayarlar değiştirilmedi.

Telefondaki yapılandırma kaynağı: [mevcut Firebase proje ayarları](https://console.firebase.google.com/project/voxlive-9be45/settings/general) ve [Render Dashboard](https://dashboard.render.com/). Mevcut kaydı kontrol etmeden yeni proje/servis açma. Ayrıntılar [Firebase rehberinde](FIREBASE_VOXLIVE_TR.md) ve [yönetim rolleri belgesinde](ADMIN_ROLLER_TR.md).

### Önceki incelemeden kalan bilgiler

Önceki `04955b9` raporu; Firebase Android kayıtları, release parmak izleri, Google sağlayıcısı ve dağıtılmış Firestore kural metni için hesap düzeyinde kontroller içerir. Aynı raporda Web uygulaması/izinli admin alanı bulunmadığı ve MFA’nın kapalı olduğu yazılmıştır. **Bu hesap düzeyi bilgiler bu turda tekrar okunmadı; güncel sonuç olarak sunulmaz.** Ayrıntılar [önceki raporun sabit kopyasında](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/blob/04955b9c7f48ce6be5d6cf8186c97a8dd60956bf/BUSINESS_DEVAM_TR.md) korunur.

## 5. Devam taslağındaki düzeltmeler

Bu değişiklikler PR #3’te hazırlanır; dağıtılan 0.14.7 APK’sının içinde değildir.

1. **Geciken sunucu yanıtı:** Community köprüsü 25 saniye yerine 95 saniyeye kadar yanıt bekler. Böylece Android tarafındaki 10 saniyelik bağlantı ve 75 saniyelik okuma zaman aşımıyla çakışan erken hata azaltılır. İşlem gerçekten zaman aşımına uğrarsa sonucunun belirsiz olduğu söylenir; otomatik tekrar gönderilmez. Token yenilemesi ve bütün ağ gecikmeleri için mutlak tamamlanma garantisi değildir.
2. **Çift oda oluşturma:** Açık oda oluşturma düğmesi sonuç gelene kadar kilitlenir. İlgisiz dinleyici hataları bu kilidi açmaz. Eski oturumdan kalan başarı/hata bildirimleri yeni oturumu etkilemez.
3. **Doğru sürümün seçilmesi:** `direct-apk` işindeki eski `0.14.5 / 1cdb078 / 48090908587` sabitleri yerine açıkça seçilen başarılı imzalı derleme denetlenir. Sürüm kaynaktan, paket/sürüm ve imza APK’nın kendisinden okunur. Farklı commit’e bağlı mevcut etiketin üzerine yazılmaz.
4. **Aynı imza anahtarının korunması:** İmzalı derlemenin sertifikası hem Firebase Android OAuth kaydıyla hem mevcut release sertifikasının SHA-256’sıyla karşılaştırılır. Uyumlu görünen farklı bir Firebase JSON ve yeni bir anahtar birlikte girilse de eski uygulamaya kurulamayan dosya üretilmesi engellenir.
5. **0.14.7’nin üzerine kurulabilir aday:** Kaynak sürüm `0.14.8 / 26`. Giriş, ses/video çekirdeği ve geri getirilen oda görünümü güncel main ile korunur.

`direct-apk` halen **GitHub Releases** yoludur. `apk-download/VOXLIVE.apk` ve `update.json` dosyalarını otomatik güncellemez. Yeni derleme, doğru imzalı APK’nın dağıtım dalına eklenmesi ve sonra doğru revizyonu gösteren manifest’in yayımlanması ayrı aşamalardır. Bu aşamalar henüz çalıştırılmadı.

Önceki direct-apk çalışmasında görülmüş GitHub HTTP 403 izin hatası bu kod değişikliğiyle giderilmiş sayılmaz. Mevcut dağıtım bağlantısı yukarıdaki APK dalıdır.

## 6. Derleme ve testlerin kapsamı

İncelenen `main` üzerinde mevcut testler çalıştırıldı: **37 test; 33 geçti, 0 hata, 4 atlandı.** Atlanan dört test localhost Firestore emülatörü gerektirir. Bu turda yeniden çalıştırılmadılar; üretime test verisi yazılmadı.

Birleştirilmiş devam dalında **41 Node testi: 37 geçti, 0 hata, 4 emülatör testi atlandı**. Release doğrulama yardımcısının **22 Python testi geçti**. Gecikmiş yanıt, çift oda gönderimi, eski callback temizliği ve farklı imzalama sertifikasının reddi bu kontroller arasındadır. `git diff --check` ve workflow YAML ayrıştırması başarılıdır. Yerel Node sürümü 24.22.3; backend ve CI hedefi Node 22’dir.

[Main preview işi 48173207775](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/actions/runs/48173207775), **“Preview signing SHA-1 is missing from Firebase”** nedeniyle durdu. Bu, ayrı debug sertifikası içindir. Aynı commit’in mevcut owner anahtarıyla üretilen imzalı release derlemesi başarılıdır. Çalışan release girişini değiştirmek veya debug sertifikası için yeni anahtar üretmek gerekmez.

PR derlemesi testleri ve Android kaynak derlemesini çalıştırır; üretim Firebase ayarlarını enjekte etmez ve telefona dağıtılacak debug dosyası yüklemez. Bu kontrolün geçmesi gerçek Google girişi, imzalı güncelleme kurulumu veya iki telefon arasında görüntü testi anlamına gelmez. Yeni adayın gerçek imzalı APK’sı ayrıca derlenip doğrulanmalıdır.

## 7. Yalnız telefonla kabul testi

Birincil test cihazı mevcut Android telefon; ikincisi güvendiğin bir testçinin Android telefonu olabilir. Bilgisayar veya Termux gerekmez. **İki telefonda farklı hesap kullan.** Aynı Firebase hesabı LiveKit’te aynı katılımcı kimliğini kullanır.

### A. Mevcut sürüm ve güncelleme denetimi

1. Telefonun **Ayarlar → Uygulamalar → VOXLİVE → Uygulama bilgileri** ekranından sürümün **0.14.7** olduğunu doğrula; menü adı telefona göre değişebilir. Ardından VOXLİVE'yi aç.
2. **Ben → Ayarlar → Güncellemeyi denetle** yoluna dokun.
3. Manifest hâlâ 0.14.7 olduğu için **“VOXLİVE güncel.”** beklenir. Bu sonuç indirme ve kurulum aşamasını henüz test etmez.
4. Hata olursa mesajın ekran görüntüsünü, Android sürümünü ve Wi-Fi/mobil bağlantı türünü kaydet.

### B. İki telefonda birebir görüntü ve ses

1. A ve B telefonlarında **farklı Google hesaplarıyla** giriş yap; mevcut çalışan giriş yöntemini kullan.
2. A’da **Odalar → Oda oluştur → Oda türü → Birebir görüntülü görüşme** seç. Oda adı ve en az 8 karakterlik test şifresi gir; formun altındaki **Oda oluştur** düğmesine dokun.
3. Odanın paylaşım simgesinden **Oda bilgileri** ekranını aç. B’ye **20 karakterlik tam oda kodunu** ve test şifresini aktar. Başlıktaki kısa `#ABCDEF` etiketi katılma kodu değildir.
4. B’de **Odalar → Oda koduyla katıl** alanlarına tam kodu/şifreyi yaz ve **Odayı aç** seç.
5. İki telefonda da **Odaya katıl**; bağlantıdan sonra **Kamerayı aç** ve Android kamera iznini ver.
6. A’nın el hareketi B’nin ekranında, B’ninki A’nın ekranında görünmeli. Yerel kamera önizlemesi veya **“Görüntü bağlantısı açık.”** yazısı tek başına karşıya görüntü aktarıldığını kanıtlamaz.
7. **Mikrofonu aç** ve gerekiyorsa mikrofon iznini ver. Ayrı odalarda veya kulaklıkla sırayla konuşarak iki yönlü sesi kontrol et.
8. A’da kamerayı kapat: B’de A’nın görüntüsü kaybolmalı, ses sürmeli. Yeniden açınca görüntü geri gelmeli.
9. Bir cihazda **Odadan çık**: kamera/mikrofon kapanmalı, diğer cihaz katılımcının ayrıldığını görmeli.

### C. Canlı yayın ve arka plan

A’da **Yayın → Yayın oluştur** oda formunu açar ve canlı yayın türünü seçer. Oda adını girip formun altındaki **Oda oluştur** düğmesine dokun; ardından **Odaya katıl → Kamerayı aç → Mikrofonu aç**. B aynı yayına katılıp A’nın hareketli görüntüsünü ve sesini doğrular. İzleyicide kamera düğmesinin gizli olması mevcut izin modeline uygundur.

**Ses ve kamera seçenekleri → Oda menüsü → Küçült** kamera yayınını kapatır; uygulama içindeki ses devam edebilir. Telefonun ana ekranında sesin sürmesi için **Arka plan sesini aç** seçilir. Arka plana geçince kamera kapalı olmalıdır. Wi-Fi/mobil ağ geçişinde yeniden bağlantı ayrıca gözlenir.

### D. Gerçek güncelleme kurulumu

Bu aşama ancak **0.14.8 / 26** veya daha yüksek kodlu, aynı sertifikayla imzalanmış gerçek APK dağıtım dalına eklenip **update.json yeni sürümü ve doğru APK commit’ini gösterecek şekilde yayımlandığında** yapılır:

1. Telefon üzerinde mevcut **0.14.7** kurulu kalsın. Önce görünen kullanıcı ID’sini ve birkaç ayarı not et.
2. **Güncellemeyi denetle → İndir**; tarayıcıdan dosyayı indir.
3. Android Dosyalar/İndirilenler’den APK’yı aç. Gerekirse yalnız dosyayı açtığın uygulama için kurulum izni ver ve **Güncelle** seç.
4. Uygulamayı aç; yeni sürüm, aynı hesap/kullanıcı ID’si ve korunmuş ayarlar doğrulansın. Yeniden giriş istenirse bunu sonuç olarak kaydet.
5. Ses odasına yeniden katıl; iki yönlü ses ve kamera testini tekrarla.
6. **“Uygulama yüklenmedi”** veya imza uyuşmazlığında mevcut uygulamayı silerek devam etme; hatayı kaydet. Silme, güncelleme sürekliliği testini geçersiz kılar ve yerel veriyi kaybettirebilir.

| Test kaydı | Sonuç |
| --- | --- |
| 0.14.7 güncelleme denetimi | Cihaz sonucu bekleniyor |
| A → B hareketli görüntü | Cihaz sonucu bekleniyor |
| B → A hareketli görüntü | Cihaz sonucu bekleniyor |
| İki yönlü ses; kamera kapalıyken ses | Cihaz sonucu bekleniyor |
| İzleyiciye canlı yayın | Cihaz sonucu bekleniyor |
| Aynı anahtarla uygulamayı silmeden güncelleme | Yeni gerçek APK ve cihaz testi bekleniyor |
| Güncelleme sonrası hesap/ayarlar | Cihaz sonucu bekleniyor |

## 8. Sonraki çalışma sınırı ve önceki kaynaklar

Öncelik iki fiziksel telefondaki görüntü, mevcut ses akışı ve gerçek güncelleme kurulumu. Admin Web config/owner/MFA tamamlanması ayrı kalan iştir. Hediyelerin gerçek transfer defteri, VIP hakları, tam arkadaşlık sistemi, bildirimler, iOS ve diğer ürün modülleri bu kontrolle tamamlanmış sayılmaz. Mevcut kod ve geçmiş kayıtlar korunur.

Önceki inceleme React Native/Expo + Supabase arşivlerini ve Kotlin 0.1.1 / tasarım 0.2 kaynaklarını ayrı tutmuştu. Bu eski mimariler güncel Firebase/LiveKit uygulamasının üstüne taşınmadı. Ayrıntılı envanter ve önceki hesap denetimi [04955b9 raporunda](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/blob/04955b9c7f48ce6be5d6cf8186c97a8dd60956bf/BUSINESS_DEVAM_TR.md) bulunur. Eski Codex görev referansı: `6b16fd19-e9ac-83ed-8711-cabcf2a11053`; bu kimlik eski sohbetin tamamının bu oturumda okunduğu anlamına gelmez.

## Kaynaklar

- [İncelenen main commit’i](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/commit/0b9dace39798b5c63be786f905f38df39bb71da7)
- [Dağıtılan APK commit’i](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/commit/72e8bca77f0da6d036de6238a67e0a6c958aaad0)
- [İmzalı 0.14.7 derlemesi](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/actions/runs/48173207363)
- [Mevcut devam taslağı](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/pull/3)
- [Android APK imzasını doğrulama](https://developer.android.com/tools/apksigner)
- [Firebase/Render kurulum rehberi](FIREBASE_VOXLIVE_TR.md)
- [Yönetim rolleri](ADMIN_ROLLER_TR.md)
