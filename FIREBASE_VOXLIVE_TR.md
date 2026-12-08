# VOXLIVE · Firebase ve Android kurulumu

Hedef proje **VOXLIVE**, kimliği **voxlive-9be45**, proje numarası **594257974469**. Android uygulama kimliği **com.voxlive.app.preview**. Firebase’e kaydedilecek değer uygulama kimliğidir. Render ve LiveKit ayarlarını koru.

## 1. Android kaydı ve sertifika

1. Telefonda [Firebase proje ayarlarını](https://console.firebase.google.com/project/voxlive-9be45/settings/general) aç. **Uygulama ekle → Android** seç ve paket adı olarak **com.voxlive.app.preview** gir. Kayıt ilk aşamada SHA girilmeden tamamlanabilir.
2. Yayın APK’sını daha önce imzaladıysan aynı keystore, takma ad ve parolaları kullan. [GitHub Actions secrets](https://github.com/VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET/settings/secrets/actions) bölümüne **VOXLIVE_KEYSTORE_B64**, **VOXLIVE_KS_PASS**, **VOXLIVE_KEY_PASS**, **VOXLIVE_KEY_ALIAS** ekle. İlk kez imzalayacaksan Android’de terminal/JDK ile kendi kalıcı keystore’unu oluşturup yedekle. Daha önce dağıtılmış APK’nın imzası farklıysa Android yerinde güncellemeye izin vermez.
3. GitHub **Actions → VOXLIVE phone deployment files → Run workflow → signing-fingerprints** çalıştır. **Show SHA-1 and SHA-256** adımındaki iki değeri Firebase’de Android uygulamasının **SHA sertifika parmak izleri** bölümüne ekle. Bu işlem APK üretmez ve yalnızca sertifika parmak izlerini gösterir. Debug APK kullanacaksan o APK’nın kendi imzasını ayrıca kaydet.
4. Firebase **Authentication → Sign-in method → Google** sağlayıcısını aç ve destek e-postasını seç. Telefon girişini yalnızca mevcut plan izin veriyorsa yapılandır. Test numaraları kullanacaksan onları Authentication ekranındaki test ayarlarından ekle. Plan yükseltme onayı verme.
5. SHA değerlerini ekledikten ve Google girişini etkinleştirdikten sonra güncel **google-services.json** dosyasını tekrar indir. Base64 içeriğini GitHub Actions secret **FIREBASE_GOOGLE_SERVICES_JSON_B64** olarak kaydet. Android terminalinde Termux depolama izni verildiyse **base64 -w0 ~/storage/downloads/google-services.json** komutu kullanılabilir. Base64 yalnızca kodlamadır. Keystore ve servis hesabı dosyalarını çevrimiçi dönüştürücülere yükleme.

## 2. Firestore kuralları ve dizinleri

1. [Firestore Console](https://console.firebase.google.com/project/voxlive-9be45/firestore) içinden varsayılan **(default)** veritabanını mevcut ücretsiz kotada oluştur. Production mode ile başla.
2. Mevcut kuralları depodaki **firestore.rules** ile karşılaştır. Yeni veritabanında depodaki kuralları uygula. Dosya oda, mesaj, profil ve rapor yetkilerini kapsar. Depodaki **firestore.indexes.json** yönetici şikâyet sorgusunun koleksiyon grubu dizinini içerir.
3. Telefondan GitHub **VOXLIVE phone deployment files → firestore** işini manuel çalıştırabilirsin. Bunun için GitHub secret **FIREBASE_SERVICE_ACCOUNT_JSON**, bu projede kuralları ve dizinleri dağıtma yetkisi olan hesabın JSON içeriğini alır. Render çalışma zamanı hesabından ayrı tut. Bu iş yalnızca Firestore kuralları ve dizinlerini dağıtır. Alternatif olarak Console’da **Rules → Publish** ile kuralları, dizin ayarından **targets** koleksiyon grubunda **createdAt** alanı için **descending** kapsamını ayarla.

## 3. Render ve web yönetim paneli

1. Render **voxlive-backend-bplr → Environment → Secret Files** bölümünde **firebase-service-account.json** içeriğini **voxlive-9be45** için oluşturulmuş yetkili çalışma zamanı hesabıyla değiştir. Hesap Firestore okuma/yazma ve mevcut Firebase Auth işlemlerine yetkili olmalı. **GOOGLE_APPLICATION_CREDENTIALS** değeri **/etc/secrets/firebase-service-account.json** olarak kalır.
2. Firebase’de bir Web uygulaması ekle. Yeni Web yapılandırmasındaki **apiKey** ve **authDomain** değerlerini Render’da **ADMIN_WEB_API_KEY** ve **ADMIN_WEB_AUTH_DOMAIN** olarak gir. Varsayılan authDomain **voxlive-9be45.firebaseapp.com**. Authentication → Settings → Authorized domains listesine **voxlive-backend-bplr.onrender.com** ekle. Mevcut yönetici rolü ve MFA denetimi geçerlidir. Yeni projede yönetici yetkilerini [panel kurallarına](README.md) göre yeniden tanımla. Mevcut ücretsiz plan gerekli MFA özelliğini sunmuyorsa yönetici girişini etkinleştirmek için plan yükseltme yapma.
3. **LIVEKIT_URL**, **LIVEKIT_API_KEY**, **LIVEKIT_API_SECRET** ve **LIVEKIT_PROVIDER** değerlerini koru. Render’da son commit’i dağıt. [Bağlantı kontrolünde](https://voxlive-backend-bplr.onrender.com/readyz) **ready**, **livekit** ve **firestore** alanlarının üçü de true olmalı.

## 4. İmzalı APK ve iki telefon

GitHub **VOXLIVE phone deployment files → signed-apk** çalıştır. Başarılı çalışmanın **Artifacts** bölümünden **VOXLIVE-Signed-APK** indir. Android uygulaması varsayılan olarak mevcut Render jeton adresini kullanır. GitHub’da **VOXLIVE_VOICE_TOKEN_URL** ayarı varsa Render adresini gösterdiğini doğrula.

İki farklı hesapla giriş yap. İlk telefonda oda aç, ikinci telefondan katıl, konuşma izni ver ve sesi iki yönde doğrula. Firebase proje değişimi eski projedeki kullanıcıları veya belgeleri taşımaz.
