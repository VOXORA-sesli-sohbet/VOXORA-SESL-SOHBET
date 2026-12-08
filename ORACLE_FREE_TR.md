# VOXLİVE · Oracle Cloud Always Free kurulumu

Oracle ana bölgesinde **VM.Standard.A1.Flex, 2 OCPU, 12 GB RAM ve yaklaşık 50 GB başlangıç diski** seç. A1 kapasitesi hesap ve bölgeye göre tükenebilir. Oracle'ın güncel belgesindeki ücretsiz A1 havuzu 1.500 OCPU-saat ve 9.000 GB-saat/ay, toplam blok depolama havuzu 200 GB'tır. Diğer makinelerin ve disklerin de bu havuzu kullandığını hesaba kat. Oluşturma ekranında **Always Free eligible** ve 0 maliyeti kontrol et. Kapasite yoksa daha sonra tekrar dene. Oracle uzun süre düşük kullanımlı ücretsiz makineleri geri alabilir. [Oracle ücretsiz kaynaklar](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)

## Telefondan makineyi oluştur

1. Android tarayıcısında [Oracle Console](https://cloud.oracle.com/) hesabını aç, Free Tier ve ana bölgeyi seç. Hesap doğrulamasındaki sağlayıcı yönlendirmelerini izle. Ücretli hesap yükseltmesi, ücretli imaj ve yedekleme eklentisi seçme.
2. Telefonundaki SSH istemcisinde ED25519 anahtarı oluştur. Açık anahtarı Oracle’a ver, özel anahtarı parola korumalı olarak telefonda sakla.
3. Mevcut DNS alanında kontrol ettiğin iki ad belirle, örneğin **rtc.alanadın**, **turn.alanadın**. İki ad için de doğrudan A kaydı oluşturabilmen ve HTTP proxy'sini kapatabilmen gerekir. Ücretsiz DNS alt alanı bu şartları sağlıyorsa kullanılabilir.
4. GitHub’da **Actions → VOXLIVE phone deployment files → Run workflow** bölümüne git. **cloud-init** ve **oracle** seç. İki DNS adını ve sertifika iletişim e-postasını gir. **VOXLIVE-VPS-User-Data** ZIP dosyasındaki YAML ve backend arşivini indir. İş akışı görünmüyorsa kaynakların özel depoya aktarılmış olması gerekir.
5. Oracle’da **Compute → Instances → Create instance** ekranını aç. **Canonical Ubuntu 24.04 Minimal aarch64** veya sunulan **Canonical Ubuntu 24.04 ARM64** imajını seç. Shape ve diski yukarıdaki gibi ayarla. İnternet geçidi olan public subnet, internet geçidine 0.0.0.0/0 rotası ve bir genel IPv4 seç. SSH açık anahtarını yapıştır. **Advanced options → Initialization script** bölümüne YAML içeriğini ekle. Oluşturmadan önce Always Free etiketini yeniden kontrol et.
6. Oracle NSG veya subnet güvenlik listesinde aşağıdaki stateful giriş kurallarını ayarla. Aynı VNIC’e uygulanan kuralların birleşimini kontrol et. Çıkışta DNS/HTTPS dahil standart internet erişimi kalsın.

| Protokol | Hedef port | Kaynak |
| --- | --- | --- |
| TCP | 22 | Telefonunun güvenilir genel IPv4 adresi /32 |
| TCP | 80, 443, 7881, 5349 | 0.0.0.0/0 |
| UDP | 7882, 3478, 35000–35127 | 0.0.0.0/0 |

7880 ve 8090 yalnızca konteyner ağı içindir. Sunucunun kendi güvenlik duvarı trafiği ayrıca engelliyorsa aynı port politikasını orada uygula. IPv4’ü her iki DNS adına A kaydı olarak gir. Bu kurulumda AAAA kaydı ekleme. İlk başlatma DNS’i bekler ve 15 dakikada bir tekrar dener. Oracle IPv4 değişirse DNS ve /opt/voxlive/.env içindeki VOXLIVE_PUBLIC_IPV4 değerini güncelle.

## Firebase, token servisi ve panel

Android SSH/SFTP istemcisiyle **ubuntu@GENEL_IP** kullan. İlk bağlantıda SSH sunucu parmak izini Oracle konsolu üzerinden doğrula. İki dosyayı Ubuntu ev dizinine gönder. Firebase servis hesabı dosyasını sadece yetkili Firebase/Google Cloud konsolundan al, mevcut projede Authentication ve Firestore için gereken yetkilere sahip ayrı bir hesap kullan. Anahtarı mesajla paylaşma veya depoya ekleme.

    sudo cloud-init status --wait
    sudo tar -xzf ~/voxlive-oracle-backend.tar.gz -C /opt/voxlive
    sudo mv /opt/voxlive/infra/livekit/ops/compose.oracle.yaml /opt/voxlive/ops/
    sudo install -m 600 -o 1000 ~/firebase-admin.json /opt/voxlive/runtime/firebase-service-account.json
    rm -f ~/firebase-admin.json
    sudo install -m 600 /dev/null /opt/voxlive/runtime/backend.env
    sudoedit /opt/voxlive/runtime/backend.env

Son iki komut ilk kurulum içindir. backend.env içine aşağıdaki ortam değişkenlerini yaz. LiveKit anahtar çiftini sunucudaki runtime/signing-keys.json dosyasından al. Sağlık jetonunu /opt/voxlive/.env dosyasından al. Bu değerleri yalnızca SSH oturumunda işle.

    LIVEKIT_URL=wss://rtc.ornek.net
    LIVEKIT_API_KEY=SUNUCUDA_URETILEN_ANAHTAR
    LIVEKIT_API_SECRET=SUNUCUDA_URETILEN_GIZLI_DEGER
    ADMIN_WEB_API_KEY=MEVCUT_FIREBASE_WEB_API_KEY
    ADMIN_WEB_AUTH_DOMAIN=MEVCUT_FIREBASE_AUTH_DOMAIN
    ADMIN_HEALTH_HOST=rtc.ornek.net
    ADMIN_HEALTH_TOKEN=SUNUCUDA_URETILEN_SAGLIK_JETONU

Dosyayı kaydettikten sonra servisleri başlat.


    sudo systemctl restart voxlive
    sudo /opt/voxlive/ops/run backend
    sudo /opt/voxlive/ops/run probe

Firebase projesinin mevcut kurallarını önce yerel sürümle karşılaştır. Yetkili Firebase CLI oturumundan, gerekliyse doğrulanan değişiklikleri **firebase deploy --only firestore:rules,firestore:indexes --project voxlive-e224f** ile uygula. CLI telefonu kullanarak açtığın mevcut yetkili terminal oturumundan çalışabilir. Oracle üzerinde zaten çalışan token ve admin yolu için Cloud Functions dağıtımı gerekmiyor. Mevcut Firestore/Auth kotaları geçerlidir. Firebase telefon SMS’i ve bazı MFA yapılandırmaları proje planına bağlıdır. Ücret gerektiren ayarları açma. Mevcut MFA kontrolünü kaldırma.

Panel **https://rtc.ornek.net/admin/** adresindedir. Bu alanı Firebase Authentication yetkili alanlarına ekle. [Mevcut yönetici yetkileri ve MFA](README.md) bölümünü uygula. Sertifika veya servis için SSH üzerinden **sudo journalctl -u voxlive -n 50** ve **sudo systemctl list-timers 'voxlive-*'** komutlarını kullan.

## APK, doğrulama ve yedekleme

- GitHub **VOXLIVE_VOICE_TOKEN_URL** secret değerini **https://rtc.ornek.net/voiceToken** yap. Mevcut Firebase Android yapılandırmasını ve kalıcı imzalama anahtarını koru. **signed-apk** iş akışını çalıştır ve çıktıyı Android telefona indir. Keystore'un şifreli iki kopyasını sunucudan ayrı sakla. [İmzalama ayrıntıları](PHONE_DEPLOY_TR.md)
- Farklı şehirlerde, farklı mobil ağlardaki iki telefonda iki ayrı mevcut hesapla oturum aç. Birinci telefondan oda aç, ikinciden katıl. Dinleyici el kaldırsın, oda sahibi konuşma izni versin. İki yönde ses, mikrofon kapatma, iznin geri alınması ve çıkışı kontrol et. Wi-Fi ile mobil veri arasında geçip yeniden bağlanmayı dene. Ardından mevcut görüşme ve yayın akışlarında mikrofon, kamera ve rolleri test et. TURN doğrulaması için UDP erişimi olmayan bir ağda TCP/TLS yolunu ayrıca dene. Panelde normal hesabın yetkili verilere erişemediğini ve yönetici MFA şartının korunduğunu kontrol et.
- Yerel restic yedeği her gece çalışır. Sunucu kaybına karşı şifreli restic deposunu bağımsız ücretsiz depolamaya kopyala veya mevcut ayrı bir S3 uyumlu depoyu root erişimli runtime/offsite.env ile yapılandır. Ücretli depolama açma. Restic şifresini ayrıca sakla ve ayrı konuma geri yükleme denemesi yap. Bu VPS yedeği Firestore veritabanını içermez. Firebase yönetilen yedeklemeyi ücret onayı olmadan etkinleştirme.
