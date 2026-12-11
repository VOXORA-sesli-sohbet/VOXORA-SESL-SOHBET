# VOXLİVE

VOXLIVE icin Android test uygulamasi.

## VOXLIVE oda ve ekip güncellemesi

- Oda listesindeki **Ben / Tümü / Takip** akışı; kendi odaların, takip ettiğin odalar ve son girdiğin oda kısayolları eklendi. Takip ve oda geçmişi şu an bu cihazda, hesap bazında saklanır.
- Oda içindeki mikrofon koltukları numaralandırıldı. Kullanıcının seçtiği koltuk Firestore’daki sunucu işlemiyle geçici olarak ayrılır, diğer bağlı cihazlarda görünür, mikrofon onayından sonra kullanılabilir ve kalkınca serbest bırakılır. Uygulama kapanırsa ayırma 150 saniye içinde zaman aşımına uğrar.
- Profilde Firebase UID yerine kalıcı **8 haneli VOXLİVE ID** gösterilir ve kopyalanır. Yönetim ekibi atama ve menajer atamada bu ID’yi veya Firebase UID’sini kullanabilir.
- Yönetim rolleri: Uygulama Sahibi, Süper Admin, Admin, Menajer ve BD Ekibi. Admin rolü şikâyet, hesap ve oda moderasyonuyla sınırlıdır; ekip yetkilerini yalnızca sahip yönetir. Menajer yalnızca kendisine atanmış ajans/yayıncı kayıtlarını takip eder.
- Bu değişiklikler kaynakta hazırlandı. Koltuk eşitlemenin çalışması için `functions` güncellemesi ve `firestore.rules` dağıtımı da APK’dan önce yapılmalıdır. Bu kaynak dalı için APK henüz üretilmedi; ücretsiz test altyapısı ve ödeme sağlayıcısı durumu değişmedi.

## 0.15.2 Play Store adayı

- Uygulama sahibi rolü 30 başlık altında 300 ayrı ince yetkiyle tanımlıdır (hesap, profil, keşfet, oda, ses, video, canlı yayın, mesaj, sosyal, hediye, cüzdan, coin, VIP/SVIP, soyluluk, ajans, yayıncı, görev, etkinlik, aile, davet, moderasyon, güvenlik, bildirim, ayar, yönetim, analitik, uyumluluk ve yerelleştirme). Yönetim panelinde **300 OWNER yetkisi** sekmesi bu listeyi gösterir.
- Mevcut panel modülleri: hesap arama ve ban, oda/yayın kapatma, katılımcı görüntüleme, ekip rolleri, ajans-yayıncı-bayi başvuruları, coin talepleri ve çift onay, hediye/VIP/SVIP/soyluluk katalogları, sistem ayarları, sağlık ve işlem geçmişi.
- `.github/workflows/play-store-bundle.yml` tüm Node testlerini çalıştırır, `voxlive-9be45` Firebase dosyasını doğrular, `0.15.2` release APK/AAB üretir ve owner upload anahtarıyla imzalar. Keystore ve Firebase secrets depoya yazılmaz.
- Gerçek ödeme sağlayıcısı, Play Billing makbuz doğrulaması, SMS kota/ücretleri ve yaş doğrulaması yapılandırılmadan finans modülleri güvenli bekleme durumunda kalır; demo coin gerçek para değildir.

Bu depodaki APK **önizleme** sürümüdür. Keşfet, oda oluşturma, oda içi ekran ve profil mevcut Android uygulamasında çalışır. Gerçek hesap ve yazışma için Firebase Authentication ve Firestore yapılandırması gerekir. Ses için üretim ve geliştirme bağlantıları ayrıdır.

- **SES DENEME** debug APK'nın üst çubuğundan, Google girişi ve Firebase Blaze yükseltmesi olmadan açılır. İki Android telefonla adımlar için [Ücretsiz ses testi](FREE_VOICE_TEST_TR.md).
- **Oda sesi** için Android istemcisi Firebase oturumunu native tarafta kullanır. Sunucu açık odayı ve konuşma yetkisini doğrular, LiveKit tokenini imzalar. Bu akışın kurulumu için [Üretim ses akışı](VOICE_SETUP_TR.md).
- Oda sahibi serbest veya onaylı mikrofon modunu seçebilir. Onaylı modda dinleyiciler el kaldırabilir. Oda sahibi isteği kabul edebilir, reddedebilir veya konuşma koltuğundaki üyenin iznini kaldırabilir. Mikrofonu kapatmak koltuğu korur. Katılımcılar menüsünden **Koltuktan kalk** seçeneği dinleyici rolüne döndürür.
- **Engelle** aynı hesap ve cihazda üyenin sesini susturur, mesajlarını gizler. Profilde engel kaldırılabilir. Üye şikâyetleri yalnızca sunucu yetkisiyle okunabilen Firestore kayıtlarına yazılır. Yönetici inceleme ekranı bulunmaz.
- **Gece Sohbeti** Keşfet'te örnek oda olarak gösterilir. Bu kart çevrimdışıdır ve canlı katılım göstermez.

GitHub Actions, `VOXLIVE preview APK` isimli derlemeyi calistirir. Basarili derlemenin `VOXLIVE-preview-APK` adli artifact'i icinde `app-debug.apk` bulunur.

Test APK'si `com.voxlive.app.preview` kimligini kullanir; bu sayede daha once kurulan hatali `com.voxlive.app` uygulamasina zarar vermez.

**Uyari:** Her GitHub Actions debug APK'sinin imzasi ayni kalmayabilir. Silmeden guncelleme icin ayri, kalici ve gizli tutulan release imza anahtari gereklidir. Kullaniciya dagitilacak uretim APK'si bu degildir.

## v0.12.0-preview: Google hesaplı canlı yazışma odaları

- Android Google oturum açılması zorunludur. ID/şifre ekranı kaldırılmıştır.
- `rooms` koleksiyonunda herkese açık (Google ile oturum açmış kullanıcılara) yazışma odası oluşturma ve en güncel 50 odayı anlık izleme.
- `rooms/{roomId}/messages` altında son 100 yazılı mesajın anlık görüntülenmesi ve en fazla 240 karakterlik mesaj gönderme.
- Mesajlar WebView'a kimlik doğrulama anahtarı veya Google ID tokeni aktarılmadan native Android Firebase SDK aracılığıyla gönderilir.
- Mesaj şikâyetleri, istemcinin okuyamadığı `reports` kuyruğuna yalnızca bir kez kaydedilebilir. Yönetici inceleme paneli ve engelleme / uzaklaştırma henüz yapılmadı.
- `firestore.rules` dosyasına Google oturumuyla sınırlı, alanları ve değişiklikleri kısıtlı oda / mesaj kuralları eklendi. **Kurallar Firebase projesine otomatik yayımlanmaz.**
- Eski demo odaları ayrı gösterilir; mikrofon koltukları, hediye ve coinler halen yalnızca cihazda simülasyondur.

### Gerçek oda yazışmalarını etkinleştirme

1. Firebase Console'da `voxlive-9be45` projesi → Firestore Database bölümünde varsayılan Firestore veritabanının oluşturulduğunu doğrulayın.
2. Firebase Console → Firestore Database → Rules sekmesinde bu depodaki `firestore.rules` içeriğini gözden geçirin ve **Publish** ile yayımlayın. Böylece mevcut kurallar değişir; önce projenizdeki diğer uygulamalara etkisini kontrol edin.
3. Alternatif olarak Firebase CLI ile yetkili hesabınızdan `firebase deploy --only firestore:rules --project voxlive-9be45` çalıştırın. `firebase.json` bu kuralları işaret eder.
4. Google girişli iki farklı Android hesap / cihazla bir oda oluşturup yazışmaları test edin. Aynı kullanıcının başka kişilerin `users/{uid}` profillerini okuyamadığını ve `reports` verilerini istemciden okuyamadığını ayrıca doğrulayın.
5. Firestore `PERMISSION_DENIED` hatası alırsanız önce dağıtılan kuralları ve varsayılan veritabanının varlığını kontrol edin. GitHub Actions yalnızca SDK dosyasını APK'ya ekler; Firebase kurallarını yayımlamaz.

**Üretim öncesi zorunlu:** gerçek ses (WebRTC / uzmanlaşmış ses sunucusu), yaş kontrolü, aktif moderasyon ve rapor inceleme, spam / oran sınırlaması, App Check, engelleme, hesap ve içerik silme, gizlilik ve veri saklama politikaları, yasal denetim, kalıcı release imzalama, otomasyon ve cihaz bazlı testler. Bu sürüm mikrofon yayını veya ödeme sistemi içermez.

## v0.3.0-test

Odalar, mesajlar, profil ve demo oda/chat ekranlari ile Google giris ve ID+sifre giris arayuzleri eklendi. Kimlik dogrulama **aktif degil**, cunku VOXLIVE bulut sunucusu ve Google OAuth yapilandirmasi henuz yapilmadi. Bu test surumunde kullanici sifresi toplanmaz.

## v0.4.0-test

- Ana sayfada gunluk deneme odulu ve deneyim puani
- Oda arama, oda icinde sabit fiyatli ve yalnizca cihazdaki demo coin ile hediye simülasyonu
- Seviye ve rozet, profil deneme cüzdanı
- Sosyal sekmesi, ornek arkadaslari demo takip, yerel etkinlik gecmisi
- Rahatsiz etmeyin, yerel demo veri silme

**Bu uygulama hala internet baglantisi olmayan bir arayuz testidir.** Gercek Google/ID girisi, gercek arkadaslik, ses aktarimi, para ve hediye transferi yoktur. Demo bilgileri yalnizca cihazda tutulur ve uygulamanin veri silme islemiyle kaybolur.

## v0.5.0-test Istanbul altin temasi

Kullanicinin sectigi ekrana uygun beyaz-altin oda lobisi, Istanbul silueti, uc renkli kategori karti (sohbet/muzik/oyun), demo oda siralamasi, bolge secimi, kirmizi-altin alt menu eklendi. Bu ekranlar gercek aktif kullanici sayisi gostermez. Oda kartlari, sosyal ve hediyeler hala cevrimdisi onizlemedir.


## v0.6.0-test: Haftanın Ses Yıldızı ve Banner Stüdyosu

- Sosyal/Etkinlik bölümünde haftalık Ses Yıldızı etkinliğine **yerel demo katılımı**, etkinlik türü seçimi (şarkı, şiir, sohbet), geri çekme ve konuşma isteği simülasyonu.
- Profil > Yönetim Araçları (Önizleme) > **Banner Stüdyosu**: İstanbul Altın, Mor Neon, Kırmızı VIP şablonları; başlık, açıklama, düğme metni ve bölge etiketi.
- 960x320 banner tasarımını PNG olarak kaydetme. Android'de kullanıcı sistemin dosya kayıt konumunu seçer.
- Oluşturulan bannerı yalnızca cihazdaki ana sayfada gösterme ve kaldırma. Gerçek admin yetkisi verilmez, gerçek kullanıcıya yayın yapılmaz.
- JavaScript ekran ve etkileşim kontrolleri otomatik derlemede çalışır.

Canlı yayın için OWNER ve admin rollerinin sunucuda doğrulanması, içerik onayı, yayın takvimi, hedef kitle seçimi ve denetim kaydı halen gereklidir. Bu özellik henüz internete bağlı veya gerçek admin paneli değildir.

## v0.7.0-test: Ajans & Yayinici Gelir Yonetimi

- Profil > Yonetim Araclari > Ajans, Yayinci ve OWNER Kazanc Paneli (yerel demo)
- Varsayilan kazanc paylasimi: Yayinici %30, Ajans sahibi %30, OWNER %40.
- Ornek: 1.000 TL **dagitilabilir net gelir** icin Yayinici 300 TL, Ajans 300 TL, OWNER 400 TL.
- Ajans baglantisi olmayan yayinici icin ajans payi OWNER'a eklenir: %30 yayinici, %70 OWNER.
- Ornek coin fiyatlari, KDV, odeme komisyonu, iadeler, giderler, harcanan coin yuzdesi ve satis miktari icin tahmini kazanc hesaplayicisi.
- Ajans ve yayinici basvuru taslaklari ile onay gorunumu. Gercek kullanici yetkisi verilmez.

**Uyari:** Bu panel gercek OWNER oturumuyla korunmaz, gercek para hareketi, satis, komisyon, odeme veya sirket kazanci olusturmaz. Gercek sistem icin rol kontrolu, muhasebe ve odeme altyapisi kurulmalidir. Coin paket fiyatlari yalnizca ornektir, ticari teklif degildir.

## v0.8.0-test: 100.000 coin = 1.600 TL

OWNER tarafindan belirlenen **kullaniciya satilacak perakende 100.000 coin paketi 1.600 TL** olarak eklenmistir. Bayi toptan alis bedeli ayri belirlenecek; burada degistirilmemistir. Daha onceki deneme paketleri henüz fiyat uyumuna gore yenilenmedi (25.000 coin deneme fiyati bu paketten yuksek). Canli satis/odeme yoktur.

## v0.9.0-test: Bayiler uzerinden satis

- OWNER son kullanicidan dogrudan coin odemesi almayacak; coini bayiler musterilere satacak, musteri odemesini bayiye yapacak.
- Stok satisi varsayimi: VOXLIVE, bayiye onaylanan/tahsil edilen stok kadar coin saglayacak. Gercek stok/para aktarimi henüz yok.
- 100.000 coin musteri satis fiyati 1.600 TL; ornek %15 bayi indirimi ile bayi stok alisi 1.360 TL, bayinin brut satis farki 240 TL.
- OWNER finans hesaplayicisinda bayi perakende ciro, VOXLIVE bayi stok satis tutari ve dagitilabilir havuz ayridir; %30 yayinici, %30 ajans, %40 OWNER paylari havuzdan hesaplaniyor.
- Diger coin paketlerinin eski demo fiyatlari hala uyumsuz olabilir; gercek satis oncesi onaylanmalidir.
- Vergi, bayi sozlesmeleri, odeme sistemi ve yetki kontrolleri hazir degildir. Bayiye/OWNER'a gercek para transferi yapilmaz.

## v0.10.0-test: Turk dunyasi ulke secimi

- Turkiye, Azerbaycan, Kazakistan, Kirgizistan, Ozbekistan ve Turkmenistan icin ornek oda filtreleri.
- KKTC ayri bir bolge filtresi olarak eklendi; bu, hukuki statu veya taninma hakkinda bir beyanda bulunmaz.
- Global secim tum ornek odalari yeniden gosterir. Ulke secimi bu cihazda saklanir.
- Banner Studyosu'nda ayni bolge secenekleriyle hedef bolge onizlemesi.
- Ornek sohbet odalari gercek kullanici veya canli sesli gorusme saglamaz.
- Ilgili dillerde yerellestirme, ulkeler arasi canli ses sunuculari, veri koruma ve ucretli islemlerde her ulkenin hukukuna uygunluk henuz gelistirilmemistir.

## v0.10.2-preview: yerel profil sayfasi

- Profil duzenleme: gorunen ad, profil simgesi, biyografi ve Turk devletleri / KKTC bolge secimi.
- Onizleme profili bu cihazin WebView yerel depolamasindadir, gercek sunucu hesabi degildir.
- Google ile giris arayuzu bulunur ancak heniz kimlik dogrulama yapmaz: Google OAuth istemcisi, uygulama imza kimligi, guvenli sunucu ve kullanici verisi politikasi gereklidir. Uygulama Google sifresi istemez ve sahte oturum acmaz.
- Profil kaydi, bolge onizlemesi ve Google giris bilgilendirmesi smoke testlerinde denetlenir.

## v0.11.0-preview: Google Sign-In + Firebase Auth (yapilandirma bekliyor)

- Native Android Credential Manager ile Google hesabi secimi ve Google ID tokeninin Firebase Authentication ile dogrulanmasi kodlandi.
- Firebase Authentication ile UID bazli gercek hesaplar ve oturumun uygulama tekrar acilinca kontrol edilmesi destegi.
- Firestore `users/{uid}` profil kayitlari: gorunen ad, emoji, biyografi, ulke. Kayitlar dogrulanmis hesaba ozel. Firebase kurulumunun tamamlanmasi gerekir.
- Google oturumundan cikis, kimlik saglayici oturum durumunun temizlenmesi ve yerel demo profile donus.
- `firestore.rules` ile kullanicinin yalnizca kendi profilini duzenlemesine izin verilir. OWNER rolleri ve coin alanlari client tarafindan yazilamaz.
- Google/Firebase yapilandirmasi olmadan Android APK demo olarak derlenmeye devam eder; sahte login olusturulmaz.
- Firebase dosyasi GitHub'a konulmaz, `FIREBASE_GOOGLE_SERVICES_JSON_B64` repository Actions secret'indan derlemede opsiyonel eklenir.
- Detayli kurulum: **[FIREBASE_SETUP_TR.md](FIREBASE_SETUP_TR.md)**.
- Guvenlik: Google sifresi ve tokenleri WebView JavaScript'e veya localStorage'a gonderilmez. Gercek Firestore kural dagitimi Firebase Console'dan tamamlanmalidir.

Bu surumde Google kimlik dogrulamasi **cihazda gercek kimlikle test edilmedi**; Firebase projesi, Google OAuth SHA sertifikalari, Firestore kurallari ve kullanici onayi gereklidir. Tum kritik OWNER ve coin/odeme islemleri halen demo. Android APK build sonucu ayrica kontrol edilmelidir.

## Keşfet ve oda arayüzü

- Keşfet, oda kartlarıyla başlar. Konu filtreleri üstte, eski bölge ve örnek oda araçları açılır bölümde durur.
- Android, giriş yapmış kullanıcının Firebase jetonuyla mevcut `voiceToken` adresine en fazla beş odalık bir `presence` isteği gönderir. Sunucu açık Firestore odalarını ve LiveKit'teki etkin katılımcıları doğrular. Kartlarda gerçek dinleyici sayısı ve konuşmacıların baş harfleri gösterilir. Sunucu yanıt vermezse sayı gizlenir. Üye adları ve kimlikleri liste yanıtına eklenmez.
- Oda oluştururken 4, 8, 12 veya 16 kişi seçilebilir. Bu, ilk aşamada **dinleyici ve konuşmacıları birlikte** kapsayan LiveKit oda sınırıdır. Eski odaların varsayılanı sekizdir. Yeni kapasite alanı için Firestore kurallarının, canlı sayaç için de güncel `voiceToken` kodunun mevcut test ortamına kurulması gerekir.
- **SES DENEME** ayrı durur ve Firebase Blaze gerektirmez. Yayın, yeni ödeme veya dış servis kurulumu yapılmadı.

Yerel doğrulama:

```sh
node --test tests/*.test.js functions/tests/*.test.js
gradle --offline :app:assembleDebug :app:lintDebug
```

İlk derlemede Gradle bağımlılıkları indirilecekse `--offline` seçeneğini kaldır. Android derlemesi JDK 17 ve Android SDK 35 ile doğrulandı.

### Sonraki aşamalar

| Aşama | Uygulama ve doğrulama |
| --- | --- |
| Hesap ve iOS | Google ve telefon hesapları için güvenli hesap bağlama akışını tamamla. Doğum tarihi ve yaş politikasını sunucuda uygula. Şart ve gizlilik onaylarının sürümünü kaydet. Oturum iptali, hesap silme ve müşteri desteği akışını iki platformda test et. Mevcut Android WebView arayüzü paylaşılabilir, iOS için ayrı LiveKit ve Firebase köprüleri, Xcode ve Apple imzası gerekir. |
| Sosyal ve mesajlar | Kullanıcı arama, takip, arkadaşlık, öneriler, galeriler, ziyaretler, bildirimler ve Anlar için yetkili belge yollarını tanımla. Yakınlık aramasında izinli ve yaklaşık konum kullan. Özel sohbeti üye bazında yetkilendir. Okundu, yazıyor, medya, silme, bildirim, engelleme ve şikâyet akışlarını iki ayrı hesapla doğrula. |
| Odalar, yayın ve görüşmeler | Ayrı dinleyici/koltuk sınırı, şifreli oda girişi, moderatör rolü, uzaklaştırma, yayın keşfi ve geçmişi, çoklu konuk, PK, yorumlar, video görüşme ve rastgele eşleşme. Oda şifrelerini ve yetkileri sunucuda doğrula. Yaş, engel, şikâyet ve ayrılma akışları doğrulanmadan rastgele görüşmeyi açma. |
| Ekonomi ve topluluk | Mağaza ödemelerinde makbuzu sunucuda doğrula. Tekilleştirilmiş işlem kimliğiyle bakiyeyi ve defteri atomik tut. Hediye, VIP/SVIP, soyluluk, aile, görev, ödül ve davet akışlarını bu yetkilere bağla. Ücretsiz mini oyunları parasal işlemlerden ayır. |
| Yönetim | Mobil uygulamadan bağımsız web panelinde rol tabanlı erişim, hesap ve oda yönetimi, yayın, şikâyet ve doğrulama kuyrukları, duyurular, etkinlik, işlem kayıtları ve istatistikleri sun. Değişiklikleri yönetici kimliğiyle kaydet. API, içerik yükleme ve arama için hız sınırı, saklama ve silme kurallarını test et. |
| Son tasarım ve diller | Türkçe ve İngilizce yerelleştirme, açık/koyu tema ve özgün varlıklar. Ana ekranlarda sade görsel dil korunur. İşlevsel animasyonlar sistemin azaltılmış hareket ayarını izler. |

Telefon doğrulaması, medya depolama, FCM/APNs kurulumu, Apple/Google mağaza doğrulaması ve iOS sertifikaları daha sonraki aşamalarda ayrı yapılandırma gerektirir. Üretim anahtarları uygulama deposuna eklenmez.

## Bağımsız web yönetim paneli

Panel `functions/admin/` altında ve mevcut Firebase projesine bağlı bir HTTPS Function olarak sunulur. İlk modül, Firestore’daki açık oda ve kayıtlı profil sayılarını, mevcut oda mesajı ve üye şikâyetlerini ve gerekçeli inceleme kararlarını kapsar. Genel mesaj arşivi, telefon numarası veya e-posta görüntüleme uç noktası bulunmaz. Bir mesajın metni yalnızca o mesaja bağlı şikâyet tekil olarak açıldığında döner. Açma ve karar işlemleri `adminAudit` koleksiyonuna yazılır.

### Kurulum

1. `cd functions && npm install` ile Node.js 22 bağımlılıklarını yükle.
2. Firebase Authentication’da Google sağlayıcısını ve desteklenen ikinci faktörü yapılandır. Yönetim hesabını Firebase’de önceden ikinci faktöre kaydet. Panel girişte Google ve kayıtlı SMS veya TOTP faktörünü kullanır. MFA sağlayıcı koşullarını ve proje planını operatör doğrular.
3. Firebase Web uygulamasının herkese açık yapılandırmasından `ADMIN_WEB_API_KEY` ve `ADMIN_WEB_AUTH_DOMAIN` değerlerini Functions parametrelerine gir. `authDomain` için Firebase’in `*.firebaseapp.com` alanını kullan. Panelin sunulacağı alanı Firebase Auth yetkili alanlarına ekle. Servis hesabı anahtarları ve gizli kimlik bilgileri istemciye verilmez.
4. Yetkili bir operatör mevcut Admin SDK erişimiyle yönetici hesabına Firebase custom claim ekler. Örneğin, yalnızca inceleme izni için `{"voxliveAdmin":{"reviewReports":true}}` kullanılır. `voxliveAdmin` altında `viewDashboard`, `reviewReports` ve `resolveReports` ayrı boolean yetkilerdir. Karar için hem inceleme hem sonuçlandırma yetkisi ve son 15 dakikada yapılmış giriş gerekir. `superAdmin: true` tüm panel izinlerini verir. Diğer custom claim’leri koru ve erişimi kaldırırken hesabın yenileme jetonlarını iptal et. Personel yetkileri mobil Firestore istemcisine yazılamaz.
5. Proje sahibi test ortamında dağıtım kararı verdiğinde, [VPS sağlık kimlik bilgilerini](PHONE_DEPLOY_TR.md#firebase-ve-web-paneli) ayarladıktan sonra kök dizinden `firebase deploy --only functions:admin,firestore:indexes --project voxlive-9be45` komutuyla paneli ve üye şikâyeti dizinini yükleyebilir. Firebase’in döndürdüğü admin işlev adresini sonuna `/` ekleyerek aç. Bu çalışma kapsamında dağıtım veya plan değişikliği yapılmadı.

Yönetim API’si her istekte iptal kontrolüyle Firebase jetonunu doğrular ve ikinci faktör iddiasını denetler. Yönetim kayıtları istemci Firestore kurallarının varsayılan erişim reddi kapsamındadır. İnceleme sonucu ve denetim kaydı tek işlemde oluşturulur. Yerel entegrasyon testi için boş bir deneme projesiyle şu komutu çalıştır:

```sh
firebase emulators:exec --only firestore --project demo-voxlive 'node --test functions/tests/admin-firestore.test.js'
```

Bu yönetim diliminde kullanıcı yaptırımları, yayın ve finans yönetimi, özel mesajlaşma, belge ve medya yükleme, yaş doğrulama, iOS istemcisi ve mağaza ödeme doğrulaması açık işlerdir. Ana ürün, bu modüller tamamlanıp gerçek sağlayıcılar ve cihazlar doğrulanana kadar üretim sürümü sayılmaz.

### Android SMS girişi

Firebase Authentication projesinde **Phone** sağlayıcısını ve izin verilen SMS bölgelerini yapılandır. Android uygulamasının SHA-1 ve SHA-256 imza parmak izlerini Firebase’e ekle, Play Integrity/reCAPTCHA doğrulamasını ve güncel `app/google-services.json` dosyasını kontrol et. Telefon kimliklerinin oda ve profil erişimi için bu depodaki Firestore kuralları ve güncel `voiceToken` işlevi gerekir. Testte Firebase’in tanımlı test numaralarını ve kodlarını kullanabilirsin. Gerçek SMS teslimatı, proje kotası ve sağlayıcı koşulları cihazda ayrıca doğrulanmalıdır.

SMS kodu ve doğrulama kimliği kaydedilmez. Google ve telefonla ayrı ayrı oluşturulan Firebase hesapları otomatik birleştirilmez. Önceden Google ile kayıtlı hesapların telefonla bağlanması, güvenli hesap bağlama akışıyla ayrıca geliştirilmelidir.

## Kayıt, keşif, şifreli odalar ve özel sohbet

- Google ya da Firebase SMS oturumundan sonra, eski hesaplar dahil bir kez görünen ad, bölge ve doğum tarihi beyanı alınır. Sunucu 18 yaş sınırını UTC takvim günüyle hesaplar ve yalnızca uygunluk sonucunu saklar. Bu, beyana dayalı kontroldür. Kimlik belgesiyle veya bağımsız yaş sağlayıcısıyla doğrulama yapılmaz. Eski profil verileri ve kullanıcı kimlikleri korunur.
- Keşfet görünürlüğü isteğe bağlıdır. Üye dizininde görünen ad, simge, bölge, biyografi ve VOXLİVE ID yer alır. Doğum tarihi, telefon ve e-posta dizine verilmez. Opt-in profil değişiklikleri `syncDirectory` tarafından yansıtılır.
- Şifreli oda erişimi, sunucuda salt’lı scrypt özeti ve deneme sınırıyla kontrol edilir. Oda üyeliği Firestore yazışma kurallarında ve LiveKit jetonu düzenlenirken ayrı ayrı doğrulanır. Şifreler oda belgelerine veya istemciye geri yazılmaz. Mevcut 4/8/12/16 seçimi toplam ses katılımcısı sınırıdır. Oda sahibi, kullanıcı ID’siyle mikrofon ayarları ve konuşma istekleri için oda yöneticisi atayabilir ya da yetkisini alabilir.
- Opt-in üyelerin kartından gerçek zamanlı birebir metin sohbeti açılabilir. Sohbeti yalnızca iki katılımcı okur. Engelleme yeni mesaj yazılmasını durdurur. Web yönetim paneli özel sohbet içeriğine erişemez.
- Anlar’da metin gönderisi yayımlanabilir ve yazar kendi gönderisini silebilir. Fotoğraf ve video paylaşımı bu modülde henüz açık değildir.

Yerel doğrulama:

```sh
node --test tests/*.test.js functions/tests/*.test.js
firebase emulators:exec --only firestore --project demo-voxlive \
  'node --test --test-concurrency=1 functions/tests/admin-firestore.test.js functions/tests/community-firestore.test.js functions/tests/community-rules.test.js'
```

Dağıtım kararı alındığında **Android APK, Firestore kuralları, `voiceToken`, mevcut mikrofon eşitleme işlevleri ve `syncDirectory` birlikte sürümlenmelidir**. Yeni kurallar eski APK’da kayıt akışı olmadığı için oda erişimini engeller. Mevcut hesaplar ilk yeni oturumda kaydı tamamlar. Bu çalışma kapsamında dağıtım yapılmadı. Yerel ses denemesi ayrı çalışır.

Kalan ürün modülleri canlı yayın ve birebir arama, medya yükleme, animasyonlu hediyeler, ödeme/cüzdan ve yayıncı kazançları, VIP/SVIP/soyluluk, aile, ajans, mağaza, ödül/görev/etkinlik, diğer admin ekranları, push ve iOS’tur. Bunlar için sırasıyla LiveKit medya yapılandırması, özel dosya depolama ve içerik denetimi, mağaza doğrulama ve ödeme sağlayıcıları, FCM/APNs ile Xcode ve Apple imzası gerekir. Gerçek finans işlemleri için sunucu defteri, idempotent makbuz doğrulaması ve ikinci onay akışı ayrıca geliştirilmelidir.

## Kendi sunucunda ses ve görüntü

Medya altyapısı LiveKit Self-Hosted ve açık kaynak WebRTC ile çalışır. Docker Compose, TLS/WSS ters vekili, TURN sertifika yolları, anahtar üretimi ve fiziksel cihaz adımları [kurulum rehberinde](VOICE_SETUP_TR.md). Debug APK’da Firebase’siz [SES DENEME](FREE_VOICE_TEST_TR.md) için kendi sunucunun kısa ömürlü test tokenlerini kullan. Firebase/Firestore hesap, oda ve yazışma altyapısı kullanılmaya devam eder.

Telefon üzerinden VPS kurulumu ve imzalı APK üretimi için [telefondan dağıtım rehberi](PHONE_DEPLOY_TR.md).

Oracle Cloud Always Free ARM64 kurulumu için [telefon rehberi](ORACLE_FREE_TR.md).

VPS olmadan LiveKit Cloud Build için [Android telefon kurulum rehberi](LIVEKIT_CLOUD_TR.md).

VOXLIVE Firebase proje geçişi ve telefondan kurulum için [Firebase kurulum rehberi](FIREBASE_VOXLIVE_TR.md).
