# VOXLIVE: Gerçek Google ile Giriş Kurulumu

Bu sürümde Android'e **Google Credential Manager → Firebase Authentication → Cloud Firestore** bağlantısının kodu eklenmiştir. Ancak Firebase projesi henüz VOXLIVE'a bağlanmadıysa gerçek Gmail girişi çalışmaz. Gerçek kullanıcı hesapları, kurulum tamamlandıktan sonra ilk girişte Firebase Authentication üzerinde oluşur.

## 1. Kendi Firebase projenizi oluşturun

1. https://console.firebase.google.com/ adresine gidin ve kendi hesabınızla yeni proje açın.
2. Projeye Android uygulaması ekleyin. **Paket adı** mutlaka \`com.voxlive.app.preview\` olmalı. Başka paket adıyla indirilen dosya bu önizleme APK'sında çalışmaz.
3. Authentication → Sign-in method → **Google** sağlayıcısını etkinleştirin. Google'ın talep ettiği proje iletişim e-postasını belirleyin.
4. Cloud Firestore → Veritabanı oluştur bölümünden bir Firestore veritabanı açın. Firestore → Rules bölümünde depodaki \`firestore.rules\` dosyasının içeriğini yayımlayın. **Herkese açık test kurallarını kullanmayın.**

## 2. APK imza parmak izlerini ekleyin

1. GitHub Actions → başarılı VOXLIVE preview APK işinin loglarını açın.
2. \`Show Android debug signing fingerprints for Firebase\` adımındaki **SHA1 ve SHA256** değerlerini bulun.
3. Firebase → Proje Ayarları → Uygulamalarınız → Android uygulaması → **SHA sertifika parmak izleri** bölümüne ekleyin.
4. Daha sonra Play Store sürümü yayınlandığında **Play App Signing** sertifikasının SHA değerlerini ayrıca eklemeniz gerekir.
5. Firebase → Proje Ayarları'ndan Android uygulamasına ait güncel \`google-services.json\` dosyasını yeniden indirin. Google sağlayıcısı açıldıktan ve SHA kaydedildikten sonra dosyayı güncellemek önemlidir.

## 3. Yapılandırmayı Android sürümüne dahil edin

Yerel Android Studio derlemesi: İndirilen dosyayı \`app/google-services.json\` yoluna koyun. \`.gitignore\` bu dosyanın yanlışlıkla GitHub'a eklenmesini engeller.

GitHub Actions APK için:

1. \`google-services.json\` içeriğini **Base64** olarak kodlayın.
2. GitHub deposu → Settings → Secrets and variables → Actions → New repository secret seçin.
3. Secret adı: \`FIREBASE_GOOGLE_SERVICES_JSON_B64\`.
4. Değer: dosyanın Base64 içeriği. Tekrar APK derlemesini çalıştırın.

Not: Bu Android yapılandırma dosyası tek başına bir yönetici şifresi değildir; ancak **hizmet hesabı özel anahtarı, OAuth client secret, Firebase Admin SDK JSON dosyası veya Google şifrenizi** uygulamaya, depoya, bu konuşmaya ya da herkese açık dosyalara koymayın.

## 4. İlk gerçek hesap testi

1. Kurulum tamamlanınca yeni APK'yı yükleyin.
2. VOXLIVE → Profilim → Google ile giriş → **Google ile devam et**.
3. Google'ın hesap seçme ekranından hesabınızı seçin.
4. İlk girişte Firebase Authentication'da kullanıcı kaydı açılır. Firestore'da \`users/{firebaseUid}\` yoluna bu hesabın kişisel profil kaydı oluşturulur.
5. Görünen ad, emoji, biyografi ve bölgeyi kaydedin. Tekrar açınca aynı Google hesabında görünmesini test edin.
6. **Google hesabından çıkış yap** düğmesiyle oturumu kapatın.

Kurulum eksikse uygulama kullanıcıyı gerçek oturum açmış gibi göstermez; hatayı açıkça belirtir. **Google şifresi VOXLIVE'da toplanmaz.**

## 5. Güvenlik sınırları

- \`firestore.rules\` yalnızca giriş yapmış kullanıcının **kendi \`users/{uid}\` belgesindeki** izinli profil alanlarını düzenlemesine izin verir; diğer Firestore belgelerine erişim yasaktır.
- OWNER / ajans / yayıncı rolleri, coin, bayi stoğu ve para hareketleri yalnızca güvenilir sunucu mantığıyla yönetilmelidir. Google ile giriş yapmak kullanıcıya yönetici yetkisi vermez.
- Mevcut Banner Stüdyosu ve OWNER finans ekranı **yalnızca çevrimdışı demo** olmaya devam eder.
- Ülkeler arası yayın, gerçek ses sunucusu, çok dilli arayüz, KVKK/mahremiyet belgeleri, hesap silme akışı, uygun veri saklama ve ödeme mevzuatı çalışmaları gerçek açılıştan önce gereklidir.
- Kurulum tamamlanıncaya kadar debug APK bir önizlemedir ve son kullanıcıya dağıtılacak üretim uygulaması değildir.

Kaynaklar:
- https://firebase.google.com/docs/auth/android/google-signin
- https://firebase.google.com/docs/android/setup
- https://firebase.google.com/docs/firestore/security/get-started
