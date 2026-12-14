# VOXLİVE · Android telefonla yönetilen dağıtım

> **Mevcut Render + LiveKit Cloud projesiyle devam:** [Güncel telefon rehberini](BUSINESS_DEVAM_TR.md) kullan.
> Aşağıdaki DigitalOcean/VPS bölümü alternatif self-hosted kurulumdur; mevcut VOXLİVE'yi
> sürdürmek için yeni VPS satın almak veya Firebase Blaze açmak gerekmez.

## Satın alma onayı gerektiren bölüm

**Önerilen başlangıç paketi:** DigitalOcean Basic Droplet, Regular Intel SSD, **2 vCPU, 4 GiB RAM, 80 GiB SSD ve 4.000 GiB aylık aktarım**. Bölge olarak Frankfurt mevcutsa seç. İşletim sistemi Ubuntu 24.04 LTS x64. 7/24 açık tutulacak küçük kurulum için bir başlangıç kapasitesidir. Eşzamanlı video izleyicisi arttıkça çıkış trafiğini ve CPU’yu izle.

**Aylık taban: 24,00 ABD doları** (saatlik 0,03571 ABD doları, aylık tavan). KDV/kur, varsa alan adı, aşım, sağlayıcı yedeği ve ayrı Firebase maliyetleri buna dahil değildir. Satın alma ekranındaki toplamı onaylamadan önce kontrol et. Bu repodaki otomasyon sağlayıcının ücretli yedek eklentisini açmaz. [Resmî fiyat tablosu](https://www.digitalocean.com/pricing/droplets) · [Droplet oluşturma](https://cloud.digitalocean.com/droplets/new)

## Telefonda bir defalık kurulum

1. GitHub deposunda bu kaynaklar yer alınca Android tarayıcısından **Actions → VOXLIVE phone deployment files → Run workflow → cloud-init** seç. Kendi iki DNS adını (örneğin `rtc.seninalanin.tld`, `turn.seninalanin.tld`) ve sertifika e-postasını gir. Artifaktı indir, ZIP’i telefonda aç ve `voxlive-user-data.yaml` içeriğini kopyala. Bu aşamada VPS kurulmaz veya ödeme yapılmaz.
2. DigitalOcean’da Droplet oluşturma ekranına doğrulanmış bir **SSH açık anahtarı** ekle. Parola temelli SSH seçme. **Initialization scripts** alanına cloud-init içeriğini yapıştır. Önce fiyatı, bölgeyi ve paketi kontrol et. Hesap sahibi ödeme onayı verdikten sonra Droplet oluşturulur.
3. Oluşan genel IPv4’e iki A kaydı gir. DigitalOcean Cloud Firewall’da SSH’yi güvenli yönetim kaynağına sınırla ve [medya portlarını](VOICE_SETUP_TR.md) aç. Docker’ın port yayımlaması nedeniyle sağlayıcı güvenlik duvarı önemlidir. HTTP/TURN adreslerini araya HTTP CDN koymadan yayınla.
4. Cloud-init, DNS hazır olunca kurulumu otomatik tamamlar. Sistem Docker, LiveKit, Caddy, TURN sertifikası, sağlık ölçümü, yedekleme ve bakım zamanlayıcılarını kurar. DNS hazır değilse sistem servisi 15 dakikada bir tekrar dener. Gerekirse DigitalOcean web konsolundan `systemctl status voxlive` çalıştır. VPS sahibinin izniyle bu adımlar yetkili SSH erişimi üzerinden de yapılabilir.

## Firebase ve web paneli

GitHub depo **Variables** bölümünde:

- `VOXLIVE_LIVEKIT_URL`: `wss://rtc.seninalanin.tld`
- `ADMIN_WEB_API_KEY` ve `ADMIN_WEB_AUTH_DOMAIN`: mevcut Firebase Web uygulamasının ayarları

GitHub depo **Secrets** bölümünde:

- `FIREBASE_SERVICE_ACCOUNT_JSON`: mevcut Firebase projesine dağıtım için yetkilendirilmiş hesap
- `LIVEKIT_API_KEY` ve `LIVEKIT_API_SECRET`: VPS’deki `/opt/voxlive/runtime/signing-keys.json` içindeki sunucu kimlik bilgileri
- `ADMIN_HEALTH_TOKEN`: VPS’deki `/opt/voxlive/.env` içindeki aynı isimli değer

Bu değerleri yalnızca yetkili GitHub/Firebase arayüzlerine gir. Özel SSH anahtarı, Google parolası ve MFA kodları paylaşılmaz. VPS üzerindeki ayrıntıları doğrudan almak için repo dışındaki VPS erişimi gerekir. VPS, Firebase servis hesabı anahtarını saklamaz.

**Actions → Deploy VOXLIVE Firebase voice (manual)** akışını, ödeme planı ve canlı dağıtım onaylandıktan sonra çalıştır. Yönetim paneli için `include_admin` seç. İş akışı Firestore kuralları ve dizinlerini, token işlevini ve seçili admin işlevini aynı Firebase projesine dağıtır. Media dakika ücreti yoktur. Mevcut Cloud Functions dağıtımı Firebase Blaze gerektirebilir ve bunun etkinleştirilmesi ayrı bir ödeme onayıdır.

Web panelini Firebase işlev adresi sonuna `/admin/` yolu gelecek şekilde aç. Firebase Authentication’da bu web alanını yetkili alanlara ekle ve yönetici hesabına uygun özel izinler ve ikinci faktör tanımla. Ayrıntılar için [yönetim paneli kurulumu](README.md). Yalnızca yetkili panelde RAM, disk, yük, servis ve VPS yedekleme bilgisi gösterilir. Panelden SSH veya komut çalıştırma yetkisi verilmez.

## Telefona imzalı APK

Üretim APK’sını oluşturmak için aynı iş akışından **signed-apk** seç. Mevcut Firebase Android uygulamasına ait yapılandırmayı ve kalıcı imzalama anahtarını yetkili depoya ekle:

- `FIREBASE_GOOGLE_SERVICES_JSON_B64` ve `VOXLIVE_VOICE_TOKEN_URL` (Firebase’in HTTPS token işlevi)
- `VOXLIVE_KEYSTORE_B64`, `VOXLIVE_KS_PASS`, `VOXLIVE_KEY_PASS` ve `VOXLIVE_KEY_ALIAS`

Anahtarın SHA‑1/SHA‑256 parmak izlerini Firebase Android uygulamasına kaydet ve güncel Firebase yapılandırmasını tekrar indir. Farklı sertifikayla imzalanmış eski test APK’sını bu APK ile yerinde güncelleyemezsin. Uygulama verilerini korumak için önce mevcut imzayı doğrula. İmzalama anahtarı yoksa kalıcı anahtarın güvenli bir yerde oluşturulup yedeklenmesi gerekir. İş akışı gizli anahtarları artifakta eklemez. Son APK’yı GitHub Actions artifaktından doğrudan telefona indirebilirsin.

## Çalışma, yedek ve güncellemeler

- Docker ve medya kapsayıcıları VPS yeniden başladığında çalışır. Certbot TURN sertifikasını yeniler. Yeni TURN sertifikası yüklenirken LiveKit kısa süreli yeniden başlar.
- `voxlive-backup.timer` her gece şifreli Restic VPS yedeği oluşturur ve günlük yedekleri yedi gün, haftalık yedekleri dört hafta saklar. Varsayılan yerel depo **aynı VPS’nin kaybına karşı koruma sağlamaz**. Restic parolasını güvenli, ayrı bir konumda tut. Offsite için root sahipli, 0600 izinli `runtime/offsite.env` dosyasında `export RESTIC_REPOSITORY=…` ve `export RESTIC_PASSWORD_FILE=…` ile depoyu yapılandır. Kurtarma provasını ayrı dizinde yap: `restic snapshots`, ardından `restic restore latest --target /root/voxlive-restore` (aynı depo ve parola ortam değişkenleriyle). VPS yedeği Firestore verilerini veya imzalama keystore’unu içermez.
- Firestore için ayrı yedek tut. Hesap sahibi, maliyeti onaylarsa Google Cloud Console’da Firestore **Backup schedules** üzerinden günlük veya haftalık yönetilen yedeklemeyi etkinleştirebilir. Saklama süresini seç ve ayrı veritabanına kurtarma provası yap. Bu ücretli özellik kurulum tarafından açılmaz.
- Ubuntu güvenlik güncellemeleri zamanlanır; otomatik VPS yeniden başlatması kapalıdır. Docker güncelleme zamanlayıcısı yalnızca root tarafından `runtime/approved-images.json` dosyasında onaylanan **sürüm ve SHA-256 özeti sabitlenmiş** imajları alır. Örnek biçim: `{"livekit":"livekit/livekit-server:v1.13.11@sha256:<64-hex>"}`. Onay dosyası yoksa imaj değişmez. Bağlı katılımcı varken güncelleme ertelenir. Önce yedek alınır; HTTPS ve TURN TLS kontrolü geçmezse eski yapılandırmaya dönülür. Uygulanmadan önce imaj özetini yayıncının kaynağından doğrula.

## Yayına geçiş kontrolü

Yetkili SSH ile `sudo /opt/voxlive/ops/run probe`, `systemctl list-timers 'voxlive-*'` ve ilk yedek için `sudo /opt/voxlive/ops/run backup` çalıştırılabilir. İki fiziksel Android telefonda Google/SMS, sesli oda, kamera, canlı yayın, konuk onayı, Wi‑Fi/mobil geçişi ve arka plan sesi doğrulanmalı. TURN TLS el sıkışması medya aktarımının tek başına kanıtı değildir. Önceki [ses ve görüntü kabul adımları](VOICE_SETUP_TR.md) da geçerlidir.
