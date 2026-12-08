# VOXLİVE · LiveKit Cloud Build

> VOXLİVE için mevcut Firebase, Render ve LiveKit projeleri korunur. Yeni proje/servis
> oluşturmadan devam etmek için [güncel telefon rehberini](BUSINESS_DEVAM_TR.md) kullan.
> Aşağıdaki yeni kurulum adımları yalnız gerçekten yeni bir ortam hazırlanacaksa geçerlidir.

## LiveKit projesi

1. Android tarayıcısında [LiveKit Cloud](https://cloud.livekit.io/) hesabını aç ve proje oluştur. Plan **Build (Free)** ve fiyat sıfır görünmeli. Ücret isteyen bir adımı onaylama.
2. **Settings → Keys** bölümünden proje WSS adresini ve yeni API anahtar çiftini al. Adres **wss://proje-adi.livekit.cloud** biçimindedir. API Key ve API Secret yalnızca backend’in gizli ayarlarına girilir.
3. VOXLİVE yönetim panelinde **Kontrol paneli → Medya sunucusu** kartları aylık **5.000 katılımcı-dakika**, **50 GB çıkış trafiği** ve **100 eşzamanlı bağlantı** sınırını gösterir. İki kişinin 10 dakikalık görüşmesi 20 katılımcı-dakika kullanır. Kalan kota ve gerçek tüketim için karttaki LiveKit bağlantısını aç. Build planında kota dolunca yeni istekler reddedilebilir. [Kota belgesi](https://docs.livekit.io/deploy/admin/quotas-and-limits/) · [Plan tablosu](https://livekit.io/pricing)

## VPS olmadan VOXLİVE backend’i

Render Free mevcut Express backend’ini çalıştırır. Backend Firebase oturumunu ve oda erişimini doğrular, yayın izinlerini kontrol eder ve 5 dakika geçerli giriş jetonları imzalar. Bu yol için Firebase Cloud Functions veya Blaze gerekmez.

1. Android tarayıcısında [Render Dashboard](https://dashboard.render.com/) hesabını aç. **New → Web Service** ile bu sürümün kaynaklarını içeren yetkili VOXLİVE GitHub deposunu ve dalını bağla.
2. **Root Directory** için **functions**, **Language** için **Node**, **Build Command** için **npm ci --omit=dev**, **Start Command** için **node oracle-server.js** kullan. Türde **Free** ve sıfır fiyatı kontrol et. Sağlık yolu **/healthz**. PORT değerini Render atar.
3. **Environment → Add Environment Variable** ile her adı ayrı satıra ekle. API bilgilerini yalnızca bu ekrandan kaydet. Cloud kullanımında LIVEKIT_INTERNAL_URL değişkenini ekleme.

| Ad | Değer |
| --- | --- |
| NODE_VERSION | 22 |
| LIVEKIT_PROVIDER | cloud-build |
| LIVEKIT_URL | LiveKit proje WSS adresi |
| LIVEKIT_API_KEY | LiveKit API Key |
| LIVEKIT_API_SECRET | LiveKit API Secret |
| GOOGLE_APPLICATION_CREDENTIALS | /etc/secrets/firebase-service-account.json |
| ADMIN_WEB_API_KEY | Mevcut Firebase Web uygulamasının API key değeri |
| ADMIN_WEB_AUTH_DOMAIN | Mevcut Firebase Web uygulamasının authDomain değeri |

4. Mevcut **voxlive-9be45** projesinde Firebase Authentication ve Firestore için gerekli yetkilere sahip ayrı bir servis hesabı kullan. Render **Secret Files** bölümünde **firebase-service-account.json** oluştur ve servis hesabının JSON içeriğini gir. Anahtarı depoya, APK’ya veya mesaja ekleme.
5. Servisi dağıt. **https://SERVIS.onrender.com/healthz** HTTP 200 döndürdüğünde backend açılmıştır. Ardından **https://SERVIS.onrender.com/readyz** adresini aç. HTTP 200 ve üç alanın da true olması LiveKit yönetim bağlantısının ve Firestore okuma yetkisinin doğrulandığını gösterir. HTTP 503 durumunda livekit false ise URL ve anahtar çiftini, firestore false ise Firebase servis hesabı dosyasını ve yetkilerini kontrol et. Sonuç sunucuda 60 saniye önbelleğe alınır. Firebase Authentication → **Authorized domains** listesine servis alan adını ekle. Admin paneli **https://SERVIS.onrender.com/admin/** altında açılır ve mevcut yönetici rolüyle MFA’yı kullanır. Firebase SMS/MFA kullanılabilirliği plan ve hesap ayarlarına bağlıdır. Ücret gerektiren ayarları açma.
6. Firestore kuralları ve dizinleri güncellenecekse önce canlı kurallarla karşılaştır. Yetkili Firebase CLI oturumundan **firebase deploy --only firestore:rules,firestore:indexes --project voxlive-9be45** komutunu kullan. Kullanıcı verileri mevcut projede kalır.

Render Free, 15 dakika HTTP isteği almazsa uykuya geçebilir. İlk işlem yaklaşık bir dakika sürebilir. Medya LiveKit’te akmaya devam edebilir. Mikrofon izni veya modu değiştiğinde güncel Android uygulaması backend’e istek gönderir. Servis uyuyorsa izin değişikliğinin medyaya yansıması ilk açılış kadar gecikebilir. [Render Free koşulları](https://render.com/docs/free)

Firebase projesinde Blaze zaten etkinse ve mevcut faturalandırma altında dağıtıma onay varsa, GitHub **Deploy VOXLIVE Firebase voice (manual)** akışında **cloud-build** seçilebilir. **VOXLIVE_LIVEKIT_URL** değişkenini ve **LIVEKIT_API_KEY**, **LIVEKIT_API_SECRET** gizli değerlerini Cloud projesine ayarla. Panel için **include_admin** seç ve Firebase Web değişkenlerini gir. Bu iş akışı plan yükseltme işlemi yapmaz.

## APK ve cihaz testi

1. GitHub **VOXLIVE_VOICE_TOKEN_URL** secret değerini **https://SERVIS.onrender.com/voiceToken** yap. Mevcut Firebase Android yapılandırmasını ve kalıcı imzalama anahtarını kullan. **Actions → VOXLIVE phone deployment files → signed-apk** ile APK’yı üret ve indir. [İmzalama ayrıntıları](PHONE_DEPLOY_TR.md)
2. İki Android cihazda farklı mevcut hesaplarla giriş yap. Oda açıp katıl. El kaldırmayı, konuşma izninin verilmesini ve geri alınmasını, iki yönlü sesi ve farklı ağdan yeniden bağlanmayı dene.
3. İki cihazda görüntülü görüşme başlat. Kamera ve mikrofonu ayrı ayrı kontrol et. Canlı yayında ilk cihaz yayıncı, ikincisi izleyici olsun. İzleyicinin yayını izlediğini ve kendiliğinden yayın yetkisi almadığını doğrula. Uzun testte moderasyon gecikmesini ölç.
4. Yöneticiyle kota kartlarını aç. Gerçek tüketimi LiveKit proje panelinden doğrula.

## Self-Hosted’a geri dön

Odalar boşaldıktan sonra backend’de **LIVEKIT_PROVIDER=self-hosted**, kendi **LIVEKIT_URL** ve ilgili sunucu anahtar çiftini ayarla. Docker dağıtımında mevcut internal URL yapılandırmasını kullanabilirsin. Firebase workflow kullanıyorsan **self-hosted** seçimiyle yeniden dağıt. Backend HTTPS adresi aynı kaldığı sürece APK değişmez. Adres değişirse yeni token adresiyle APK imzala. Açık medya oturumları sağlayıcılar arasında taşınmaz. Firestore oda kayıtları ve kullanıcı hesapları mevcut projede kalır. [Self-Hosted kurulumu](VOICE_SETUP_TR.md)
