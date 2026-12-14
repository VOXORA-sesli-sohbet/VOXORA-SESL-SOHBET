# VOXLİVE · Business üzerinden devam ve telefon rehberi

Kontrol tarihi: **9 Aralık 2026 (UTC+3)**. Bu belge, eski sürüm notlarından farklı olarak mevcut GitHub kodunu ve kontrol anındaki canlı yanıtları esas alır. Anlık sağlık ve Actions artifact durumları daha sonra değişebilir.

## 1. Korunan devam noktası

| Alan | Doğrulanan hedef |
| --- | --- |
| GitHub | [VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET) |
| İncelenen dal / commit | `main` / `d836f0d615cfe59e3365d0fd341f42b2427b04c4` |
| Mevcut Android sürümü | `0.14.6`, `versionCode 24` |
| Android paket | `com.voxlive.app.preview` |
| Firebase | `voxlive-9be45` |
| Backend | `https://voxlive-backend-bplr.onrender.com` |
| Android token yolu | `https://voxlive-backend-bplr.onrender.com/voiceToken` |
| Kullanıcının LiveKit projesi | `wss://voxlive-8v5448w4.livekit.cloud` |
| Admin paneli | [VOXLİVE Yönetim](https://voxlive-backend-bplr.onrender.com/admin/) |
| Önceki Codex görev referansı | `6b16fd19-e9ac-83ed-8711-cabcf2a11053` |

İncelemenin başlangıcında yerel çalışma ağacı temizdi ve GitHub `main` ile aynıydı. Depoda 27 commit var. `d67b10b` uygulama ve Render backend'ini topluca içeri almış; sonraki geliştirmeler mevcut. Bu, kişisel çalışma alanındaki eski görevin tüm sohbetinin veya oradaki daha eski commit geçmişinin Business'a taşındığı anlamına gelmez. Görev kimliği referans olarak korunur; bu devamın doğrulanabilir kaynağı yukarıdaki GitHub commit'idir.

Bu çalışma `codex/voxlive-business-continuation-20261209` dalında hazırlanır. Mevcut commit'ler, uygulama verileri, Firebase projesi ve imzalama anahtarı korunur. Ücretli plan, yeni VPS, SMS hizmeti veya Firebase Blaze bu çalışma kapsamında etkinleştirilmez.

## 2. Canlı bağlantılarda ne doğrulandı?

| Kontrol | Gözlenen yanıt | Kanıtladığı kapsam |
| --- | --- | --- |
| `GET /healthz` | HTTP 200, `{"ok":true}` | Render HTTP süreci yanıtlıyor. |
| `GET /readyz` | HTTP 200, `{"ready":true,"livekit":true,"firestore":true}` | Backend, yapılandırılmış LiveKit yönetim API'sini ve Firestore okumasını başarıyla kullanıyor. |
| `/readyz` revizyon başlığı | `311191a26d6cfa74cc4d60b72c288b1e6c8cf33a` | Canlı backend'in bildirdiği commit. İncelenen `main` ile farkı yalnız `app-style.css` içindeki bir arayüz düzeltmesi; backend dosyaları aynı. |
| `GET /admin/` | HTTP 200, VOXLİVE Yönetim HTML'i | Panel sayfası sunuluyor. |
| `GET /admin/config` | `projectId=voxlive-9be45`; `apiKey` ve `authDomain` boş | **Admin Google girişi yapılandırma eksikliği nedeniyle henüz kullanılamıyor.** |
| Kimliksiz `POST /admin/api`, `action=session` | HTTP 401 | Girişsiz yönetim çağrısı reddediliyor. |
| Kimliksiz `POST /voiceToken` | HTTP 401 | Girişsiz ses jetonu isteği reddediliyor. |

`/readyz` sonucunun 60 saniye önbelleği vardır. Bu sonuç gerçek telefon mikrofonunu, Google hesabıyla girişi, Firebase istemci kurallarını, yönetici MFA kaydını veya LiveKit hesabındaki planı doğrulamaz. Canlı backend'in kullandığı LiveKit adresi bu uç noktada açıklanmaz; kullanıcının verdiği proje adresiyle birebir eşleşme için mevcut Render `LIVEKIT_URL` ayarı ayrıca okunmalıdır.

## 3. Telefona indirilebilen mevcut APK

İncelenen `main` commit'inden **imzalı APK ve AAB üretimi başarılı**:

- [Başarılı derleme: 48135392737](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/actions/runs/48135392737)
- [VOXLIVE-Signed-APK dosyalarını indir](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/actions/runs/48135392737/artifacts/16202910205)
- Artifact boyutu 68.795.950 byte; kontrol sırasında süresi dolmamıştı. GitHub'ın bildirdiği son tarih 8 Mart 2027, 21:52 (UTC+3). Kalıcı Release dosyası değildir.
- Derlemede `assembleRelease`, `bundleRelease` ve `lintRelease` başarılı. APK v2/v3 imzası ve AAB imzası doğrulanmış.
- Bu APK `0.14.6` sürümüdür. Bu devam dalındaki yeni düzeltmeler bu önceden üretilmiş dosyanın içinde değildir.

### Android'de kurulum

1. Bağlantıyı Chrome'da aç ve gerekirse GitHub hesabına giriş yap. Sayfa uygun görünmezse Chrome menüsünden **Masaüstü sitesi** görünümünü kullan.
2. `VOXLIVE-Signed-APK` ZIP'ini indir. Android Dosyalar uygulamasıyla çıkar.
3. **VOXLIVE.apk** dosyasını aç. Android isterse yalnız dosyayı açtığın uygulama için kurulum izni ver. **VOXLIVE.aab** telefona doğrudan kurulmaz; Play Console dağıtımı içindir.
4. Yükleme imza uyuşmazlığı verirse mevcut uygulamayı hemen silme. Mevcut APK ile yeni dosyanın sertifikaları karşılaştırılmalı; yerel taslak ve ayarlar silme işleminde kaybolabilir.

### Mevcut imza

Başarılı release logundaki **açık sertifika parmak izleri**:

```text
SHA-1
83:57:39:C5:B9:43:87:60:AF:96:55:60:D0:E2:62:34:B2:D2:A4:3D

SHA-256
A1:7B:82:A2:B0:B8:F8:21:D6:D9:7B:65:C5:A5:E2:D4:C7:DE:DF:A5:E8:14:97:D7:03:A4:1A:C4:04:08:FA:A4
```

Bu değerler gizli anahtar değildir. Firebase Android uygulamasındaki imza kaydıyla karşılaştırılabilir. Başarılı imzalama, telefondaki eski APK'nin aynı anahtarı kullandığını veya anahtarın harici yedeğinin bulunduğunu tek başına göstermez. Yeni keystore üretmek yerine mevcut anahtarın sürekliliği korunmalıdır.

## 4. Öncelik: admin girişini mevcut hesaplarda tamamlamak

Şu anda Google düğmesini engelleyen somut neden, iki Firebase Web ayarının boş olmasıdır. Kaynak `functions/admin/app.js` içinde boş ayarları görünce **“Yönetim panelinin Firebase Web ayarları eksik.”** hatasını verir. Bu adımlar Android Chrome üzerinden yapılabilir:

1. [Mevcut Firebase proje ayarlarını](https://console.firebase.google.com/project/voxlive-9be45/settings/general) aç.
2. **Uygulamalarınız / Your apps** altında mevcut **Web uygulamasını** seç. **SDK setup and configuration → Config** bölümünü aç. Web uygulaması yoksa aynı projede yalnız Web uygulaması kaydı gerekir; yeni Firebase projesi veya Hosting kurulumu gerekmez.
3. [Render Dashboard](https://dashboard.render.com/) içinde mevcut **voxlive-backend** servisini, URL'si `voxlive-backend-bplr.onrender.com` olacak şekilde doğrula. **Environment** bölümünde aşağıdaki iki değeri mevcut Firebase Web yapılandırmasından al:

| Render değişkeni | Değerin kaynağı |
| --- | --- |
| `ADMIN_WEB_API_KEY` | Firebase Web config içindeki `apiKey` |
| `ADMIN_WEB_AUTH_DOMAIN` | Aynı config içindeki `authDomain`; bu proje için beklenen varsayılan alan `voxlive-9be45.firebaseapp.com` |

4. Firebase **Authentication → Settings → Authorized domains** listesinde `voxlive-backend-bplr.onrender.com` alanını doğrula. Google giriş sağlayıcısının etkin olduğunu kontrol et.
5. Mevcut servis ayarını kaydet ve mevcut plan altında yeniden dağıt. Yeni servis veya ücretli plan oluşturma. [Admin config](https://voxlive-backend-bplr.onrender.com/admin/config) alanlarının dolduğunu, ardından panelde Google düğmesinin etkinleştiğini kontrol et.
6. Sahip hesabının Firebase UID'si, Render'daki mevcut `VOXLIVE_OWNER_UID` veya güvenilir owner claim ile eşleşmeli. Google girişi tek başına admin yetkisi vermez.
7. Panel ikinci faktör ister. Mevcut kod önceden kaydedilmiş SMS/TOTP faktörüyle giriş yapabiliyor; **ilk MFA kaydı arayüzü yok**. Kayıtlı faktör ve mevcut Firebase planı ayrıca kontrol edilmelidir. MFA'yı kaldırarak erişim açılmamalı; ücret isteyen SMS/plan yükseltmesi yapılmamalıdır.

Çalışan Firebase servis hesabını ve LiveKit anahtarlarını bu Web config düzeltmesi için değiştirmek gerekmez. Web ayarlarının doldurulması, sahibi ve MFA'yı doğrulamadan “admin tamamen çalışıyor” sonucunu vermez.

## 5. Google giriş, debug ve release derlemesi

[Son preview/debug işi](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/actions/runs/48135390557) `Preview signing SHA-1 is missing from Firebase` hatasıyla durdu. Bu bir Firebase debug sertifika eşleştirme hatasıdır; başarılı release APK'den farklıdır. Debug anahtarı cache'de tutuluyor ve cache kaybında değişebilir. Cache, kalıcı anahtar yedeği değildir.

Bu başarısız işin logundaki debug sertifikası SHA-1'i `B3:A5:11:77:8B:A4:21:F9:11:7F:74:96:EB:6B:75:AC:FD:39:8D:0B`, SHA-256'sı `60:2B:49:A9:C8:97:9D:58:AA:20:89:1E:19:86:1F:1D:B8:8C:9D:B2:02:FE:FB:E4:DF:96:85:40:D2:72:8F:74` idi. Yeni debug işi farklı sertifika kullanırsa o işin kendi değerleri esas alınır; release parmak izleriyle karıştırılmamalıdır.

Telefonda mevcut `voxlive-9be45` projesinin **com.voxlive.app.preview** Android kaydını aç. Kullanılan release SHA-1/SHA-256 kaydını doğrula. Debug sürümü de gerekiyorsa aynı uygulamaya o debug sertifikasının parmak izini ayrıca ekle. Güncel `google-services.json` dosyasını yeniden indir ve GitHub'daki mevcut `FIREBASE_GOOGLE_SERVICES_JSON_B64` secret'ını güncelle. Yanlış Firebase projesinden alınmış dosya kullanma.

JSON'u base64'e dönüştürmek gerekiyorsa mevcut Termux'ta yerel olarak yapabilirsin. Dosya adını Android indirmelerindeki gerçek adla eşleştir:

```sh
termux-setup-storage
base64 -w 0 ~/storage/downloads/google-services.json > ~/storage/downloads/voxlive-google-services.b64.txt
```

Oluşan metni GitHub **Settings → Secrets and variables → Actions** içindeki mevcut secret'a koy. Bu işlem için servis hesabı anahtarını veya keystore'u dönüştürmüyorsun. Secret değerlerini GitHub'ın yetkili ayar alanında tut.

Release anahtarı için mevcut `VOXLIVE_KEYSTORE_B64`, `VOXLIVE_KS_PASS`, `VOXLIVE_KEY_PASS`, `VOXLIVE_KEY_ALIAS` korunur. Bu devam dalındaki release denetimi, **gerçekte kullanılan** keystore sertifikasını Firebase Android OAuth kaydıyla karşılaştırır; uyumsuzsa imzalı artifact oluşturmayı durdurur. Başarılı build yine de gerçek cihazda Google giriş testinin yerine geçmez.

### Bir sonraki imzalı APK

[Actions → VOXLIVE phone deployment files](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/actions/workflows/phone-release.yml) → **Run workflow** → doğru dal → `artifact=signed-apk`. Yeni denetimleri kullanmak için devam dalındaki değişikliklerin seçilen dalda bulunması gerekir. Başarılı işin `VOXLIVE-Signed-APK` artifact'ini indir.

### Doğrudan Release indirmesinin durumu

[Önceki direct-apk işi](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/actions/runs/48112065495), GitHub Release oluştururken **HTTP 403: Resource not accessible by integration** aldı. Kontrol sırasında GitHub Releases listesi boştu. Mevcut artifact bağlantısı kullanılabilir; yayın gerçekleşmiş gibi bir Release URL'si verilmemelidir.

Eski iş ayrıca `v0.14.5 / 1cdb078 / 48090908587` değerlerine sabitti. Bu devam dalında `direct-apk`, telefondaki formdan **signed_run_id** alır; başarılı `main` derlemesini, imzalama işini, artifact'ı ve o commit'in sürümünü doğrular. Eski sabit dosyaya geri dönmez. Mevcut imzalı derlemenin ID'si `48135392737`'dir; yeni bir build yayımlanacaksa onun ID'si kullanılmalıdır. **Bu kod düzeltmesi GitHub'ın 403 yetki engelini kendiliğinden kaldırmaz.** Token/kurum/depo izinleri yetkili hesapta ayrıca incelenir.

## 6. Mevcut özellikler ve kalan işler

| Alan | Mevcut geliştirme | Kalan iş |
| --- | --- | --- |
| Hesap | Native Google/Firebase giriş, profil, 18+ kayıt ve ayrıca SMS arayüzü | Gerçek Google cihaz testi; önceki Google-only tercih ile yeni kayıt/SMS akışının ürün kararı. Mevcut akışlar bu denetimde silinmedi. |
| Odalar | Firestore canlı oda ve yazışma, kilitli oda, moderatör, mikrofon isteği/kararı, küçültülmüş oda | Gerçek iki hesapla kabul testi. |
| Ses/video | Native LiveKit ses, kamera, arama/yayın, arka plan ses servisi | İki cihazda çift yönlü medya, mobil/Wi-Fi geçişi ve arka plan testi. |
| Mikrofon koltukları | Oda kapasitesi 4/8/12/16, konuşma onayı | Kapasite şu anda dinleyici+konuşmacı toplamı; ayrı sekiz koltuk ve dinleyici modeli tamamlanmamış. Açık oda kapasite değişikliği LiveKit maxParticipants'e eşitlenmiyor. |
| Sosyal / DM | Opt-in keşif, metin Anlar, birebir metin mesajı, engelleme | Tam arkadaşlık/takip, push bildirim, medya eki, okundu/yazıyor. |
| Admin | Owner/Super Admin/Menajer/BD, ban, rapor, oda kapatma, katalog, denetim kayıtları | Web config, owner/MFA doğrulaması, ilk MFA kaydı. |
| Cüzdan | Gerçek sunucu bakiyesi, manuel owner yüklemesi, işlem defteri, yüksek tutarda farklı yetkili onayı | Google Play ödeme/makbuz doğrulama, kullanıcı işlem geçmişi, harcama, iade, gelir ve mutabakat. |
| Hediyeler | Sunucudan katalog, yönetici düzenlemesi ve önizleme | Gerçek gönderim, atomik bakiye düşme/karşı tarafa işleme ve geçmiş. |
| VIP / kozmetik | Üyelik ve kozmetik katalogları | Satın alma, hak verme, süre bitirme, kuşanma ve ayrıcalık uygulama. |
| Veri / yayın hazırlığı | Rol denetimi ve Firestore kuralları kaynakta mevcut | Canlı kurallar/dizinlerin kaynakla eşleşmesi, hesap silme, gizlilik/veri saklama akışı, cihaz testleri. |

Firebase istemci kurallarının yayımlandığı mevcut Actions geçmişinden kanıtlanmadı. Admin SDK ile Firestore okumasının başarılı olması istemci kurallarının doğru yayımlandığını göstermez. Canlı kuralları değiştirmeden önce Console'daki mevcut metinle karşılaştır ve yedeğini al; mevcut veritabanını silme veya yeniden oluşturma.

## 7. Testler ve devam dalının değişiklikleri

İncelenen mevcut başarılı signed APK işinde **37 test: 33 geçti, 0 hata, 4 atlandı**. Atlananlar Firestore emülatörü gerektiren entegrasyon ve kural testleri. Bunlar canlı Firebase'e karşı çalıştırılmadı.

Bu devam dalının kapsamı:

1. Android WebView community isteği 25 saniyede bırakmak yerine 95 saniyeye kadar bekler; native ağ bütçesiyle uyumludur. Gerçek süre aşımında işlem sonucunun belirsizliğini açıklar. Otomatik tekrar gönderimi eklemez. Senkron köprü hatasında zamanlayıcı ve bekleyen kayıt temizlenir.
2. Geciken yanıt, gerçek timeout, geç yanıtın izolasyonu ve hata temizliği davranış testleriyle sınanır.
3. Release sertifikası/Firebase OAuth eşleştirmesi ve açıkça seçilen başarılı APK derlemesi için doğrulama eklenir.
4. Mevcut kurulum belgelerine bu güncel telefon rehberinin bağlantısı eklenir; eski geliştirmeler ve alternatif kurulum bilgileri korunur.

Bu dalda `node --test tests/*.test.js functions/tests/*.test.js` ile **41 test: 37 geçti, 0 hata, 4 emülatör testi atlandı**. `python3 -m unittest discover -s scripts/tests -p 'test_*.py'` ile **10 imzalama/Release doğrulama testi geçti**. Workflow YAML'i ve shell sözdizimi kontrol edildi. Android SDK bu inceleme ortamında bulunmadığından yeni bir APK yerelde derlenmiş sayılmaz. Yukarıdaki indirilebilir APK, önceki başarılı `main` işinin çıktısıdır.

İnceleme devam ederken çalışma ağacında bu görevin yazmadığı oda oluşturma düzenlemeleri de görüldü (`live-rooms.js`, `LiveRooms.java`, `tests/live-rooms.test.js`). Bunlar korunur ve bu devam dalının değişiklik commit'ine dahil edilmez. Yayımlanacak değişiklikler, bu görevin açıkça düzenlediği dosyalarla sınırlandırılır.

Salt okunur güncel `npm audit --omit=dev --json` denetimi **9 moderate, 0 high, 0 critical** bağımlılık kaydı raporladı. Bunlar `uuid` duyurusuna bağlı transitif zinciri kapsıyor; dokuz ayrı kök açık olduğu anlamına gelmez. Geliştirme bağımlılıkları da dahil edildiğinde **9 moderate + 4 high** raporlandı. Firebase major sürüm değişimi/downgrade önerileri otomatik uygulanmadı. Bu, canlı Render container'ındaki yüklü paketlerin birebir dökümü değildir; bağımlılık güncellemesi ayrı uyumluluk işi olarak kalır.

## 8. Ücretsiz devamın sınırları ve kabul testi

Mevcut Render ve LiveKit hesaplarının planları oturumlu yönetim ekranından ayrıca doğrulanmalıdır. `/readyz` faturalandırma bilgisi vermez. Bu çalışma plan değiştirmez veya yeni hizmet başlatmaz.

Render Free için resmî belge, 15 dakika gelen trafik olmazsa uykuya geçilebildiğini ve uyanmanın yaklaşık bir dakika alabildiğini belirtir. Bu nedenle uygulamadaki 25 saniyelik arayüz sınırı düzeltildi. Render'da ödeme yöntemi/harcama sınırı, LiveKit'te mevcut plan ve tüketim ayrı kontrol edilir; “Free” adı her hesabın tüm ek kullanım koşullarını kanıtlamaz.

LiveKit'in Build planında resmî belge WebRTC için 5.000 katılımcı-dakika ve 50 GB aylık çıkış hakkı bildirir; ücretsiz kota aşılınca yeni istekler reddedilir. İki kişinin 10 dakika görüşmesi 20 katılımcı-dakikadır. Uygulamanın gösterdiği paket kartları gerçek hesap tüketim ölçümü yerine geçmez.

Telefondan kurulum ve yönetim mümkündür. **İki kişi arasında gerçek ses aktarımını doğrulamak için iki eşzamanlı uç gerekir**; kendi telefonuna ek olarak güvendiğin bir testçinin Android telefonu yeterlidir, bilgisayar gerekmez.

| Sıra | Test | Beklenen sonuç |
| --- | --- | --- |
| 1 | Google hesabıyla giriş ve profil | Doğru Firebase projesinde kendi kullanıcı kaydı; tekrar giriş aynı UID. |
| 2 | Oda oluşturma ve ikinci hesapla katılma | Aynı canlı oda ve karşılıklı yazılı mesaj. |
| 3 | Onaylı mikrofon, el kaldırma, izin verme/geri alma | Yetkisiz hesap yayın yapamaz; verilen/geri alınan izin medyaya yansır. |
| 4 | İki yönlü ses ve mute | İki hesap sesi duyar; mikrofon kapandığında ses kesilir. |
| 5 | Kamera/arama/yayın | Kamera ayrı kontrol edilir; izleyici kendiliğinden yayıncı olmaz. |
| 6 | Arka plan ve ağ geçişi | Bildirim görünür; çıkış sesi durdurur; Wi-Fi/mobil geçişi gözlenir. |
| 7 | Owner/MFA paneli | Yalnız doğru rol ve ikinci faktörle yönetim açılır. |
| 8 | Güncelleme kurulumu | Mevcut imza korunarak uygulama verileri silinmeden yeni sürüm kurulur. |

## Kaynaklar

- [İncelenen kaynak commit'i](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/tree/d836f0d615cfe59e3365d0fd341f42b2427b04c4)
- [Firebase Android Google girişi ve SHA yapılandırması](https://firebase.google.com/docs/auth/android/google-signin)
- [Firebase Web yapılandırmasını alma](https://support.google.com/firebase/answer/7015592?hl=en)
- [Firebase Web kurulumu](https://firebase.google.com/docs/web/setup)
- [Firebase MFA](https://firebase.google.com/docs/auth/web/multi-factor)
- [Android uygulama imzalama](https://developer.android.com/studio/publish/app-signing)
- [Render Free koşulları](https://render.com/docs/free)
- [LiveKit kota ve sınırları](https://docs.livekit.io/deploy/admin/quotas-and-limits/)

Eski alternatif kurulumlar: [LiveKit Cloud / Render](LIVEKIT_CLOUD_TR.md), [self-hosted telefon kurulumu](PHONE_DEPLOY_TR.md), [owner kapsamı](OWNER_KAPSAM_TR.md), [admin rolleri](ADMIN_ROLLER_TR.md). Güncel mevcut projeyle devam için önce bu belgeyi kullan.
