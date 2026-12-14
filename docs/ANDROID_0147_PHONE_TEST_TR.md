# VOXLİVE 0.14.7 — Yalnızca Android telefonla doğrulama

Bu belge **0.14.7** sürümünü koruyarak eksik kalan iki testi tamamlamak içindir. Koddaki testler donanım testlerinin yerine geçmez. **Yeni APK yayımlamaz; Firebase kurallarını, LiveKit veya Render ayarlarını değiştirmez.**

## Doğrulanan kaynak durum
- Kaynak dalı: `main`, commit `0b9dace39798b5c63be786f905f38df39bb71da7`
- Android: `com.voxlive.app.preview`, `versionCode 25`, `versionName 0.14.7`
- APK: `apk-download/VOXLIVE.apk` — güncelleme işaretçisi `apk-download/update.json`
- Giriş: native Firebase Google, WebView'a kimlik doğrulama tokeni verilmez
- Oda: geri getirilen düzen korunur; menü “Ses ve kamera seçenekleri” altında
- Ses: native LiveKit; mikrofon başlangıçta kapalı; video için kamera izni gerekir

## Kontrol A — Mevcut 0.14.7 sürümü
1. Telefonunda kurulu VOXLİVE'ı **silme**. Profil → Ayarlar ve hesap → **Güncellemeyi denetle** bölümünü aç.
2. `update.json` sürümü 0.14.7 iken ekranda **“VOXLİVE güncel.”** beklenir. Bu, APK indirme ve üzerine kurulum testi **değildir**.
3. Hata çıkarsa hangi ekranda oluştuğunu ve uyarının metnini not et. Kullanıcı şifresi, Firebase ID tokeni veya gizli anahtar paylaşma.
4. Android Ayarlar → Uygulamalar → VOXLİVE içinden sürümün **0.14.7** olduğunu kontrol et.

## Kontrol B — İki Android ile gerçek sesli/görüntülü görüşme
1. İki telefona aynı imzalı **0.14.7** sürümünü kur. Farklı iki Google hesabıyla oturum aç.
2. Telefon A'dan **Birebir görüntülü görüşme** türünde özel oda oluştur; oda kodunu Telefon B'ye ilet. Telefon B aynı odaya katılsın.
3. Her iki cihazda ses kanalına katıl. Mikrofon iznini ver; mikrofon düğmesine dokunarak sırayla konuş. Telefon B, A'yı; Telefon A, B'yi duydu mu not et.
4. Her iki cihazda **Kamerayı aç** düğmesine dokun ve Android kamera iznini onayla. Karşı tarafın **canlı video görüntüsü** göründü mü kontrol et. Kendi görüntüsü ile karşı görüntüyü karıştırma.
5. Kamerayı kapat/aç, Wi-Fi → mobil veri değiştir ve odadan çıkıp tekrar gir. Görüntünün ve sesin durumu için ayrı not al.
6. En azından şu sonuçları kaydet: A→B ses, B→A ses, A→B görüntü, B→A görüntü, yeniden bağlantı, kamera kapama. Test sırasında ekran görüntüsünde kullanıcı kimliklerini gizle.

## Kontrol C — Yeni sürümü silmeden yükleme (gelecekteki sürüm için)
**Bu test bugün yapılamaz:** `update.json` henüz **0.14.7** sürümünü gösterdiğinden 0.14.7'den daha yeni bir sürüm önerilmez.

İleride **0.14.8** aynı imza anahtarıyla üretildiğinde, önce bir test cihazında 0.14.7 kurulu tutulmalı:
1. Yeni imzalı APK, ayrı commit olarak `apk-download` dalına güvenli biçimde eklenmeli.
2. Güncel `update.json` yalnızca **başarılı derleme ve doğrulanmış APK** için değiştirilmelidir.
3. Test cihazında **Güncellemeyi denetle** → **İndir** yolunu izle; tarayıcıdan APK indirme ve Android **Güncelle** kurulum ekranının açıldığını kontrol et.
4. Uygulamayı silmeden kurulum yap; hesabın, profilin ve geçmişin korunduğunu doğrula. İmza uyuşmazlığı çıkarsa APK'yı zorla kurma.
5. Kullanıcıya yeni güncellemeyi sunmadan önce test sonuçlarını kaydet.

## Başarısızlık durumunda
- Kurulum reddedilirse **önce imzayı ve paket adını karşılaştır**; uygulamayı kaldırma.
- Giriş bozulursa Firebase Google OAuth yapılandırmasını ve mevcut imzaya tanımlı SHA-1/SHA-256 sertifika değerlerini doğrula.
- Ses çalışıp görüntü yoksa cihaz kamera izni, oda türü (call/broadcast), yayın yetkisi, karşı cihazın bağlantısı ve `RoomVideoStrip` hata günlüklerini incele.
- Render `/healthz` başarılı olsa bile Firestore/LiveKit hazır demek değildir; `/readyz` ayrıca doğrulanmalıdır.
- Doğrulanmamış yeni APK **yayınlanmaz**. Ücretli hizmet açılmaz ve Play Store'a yükleme yapılmaz.
