# VOXLİVE · Kendi LiveKit sunucunu çalıştır

VOXLİVE, ses ve görüntüyü açık kaynak LiveKit Server ve WebRTC ile taşır. Google/SMS oturumu, yaş kaydı, oda erişimi ve yazışmalar mevcut Firebase/Firestore altyapısında kalır. APK, medya sunucusu adresini ve kısa ömürlü oda tokenini HTTPS üzerinden alır. LiveKit Cloud veya dakika başına ücretli medya API’si gerekmez. Sunucu, trafik, DNS ve mevcut Firebase planının maliyetleri işletmeciye aittir. Bu çalışma bir ücretli servis, plan yükseltmesi veya harici dağıtım başlatmaz.

## 1. DNS, Docker ve güvenlik duvarı

Tek düğümlü Linux sunucuda Docker Engine ve Compose v2 kullan. Sunucunun sabit, istemcilerden erişilebilir bir genel IPv4 adresi olmalı. NAT kullanıyorsan aşağıdaki portları aynı numaralara yönlendir. `rtc.example.com` ve `turn.example.com` için bu adrese A kaydı oluştur. WebRTC ve TURN DNS kayıtlarının doğrudan sunucuyu göstermesi gerekir.

| Açılacak port | Kullanım |
| --- | --- |
| 80/TCP, 443/TCP | Caddy sertifika doğrulaması ve HTTPS/WSS sinyalleşme |
| 7881/TCP | WebRTC ICE/TCP |
| 7882/UDP | WebRTC ICE/UDP, tek port |
| 3478/UDP | Gömülü STUN/TURN |
| 5349/TCP | TLS üzerinden TURN |
| 35000–35127/UDP | TURN relay tahsis portları |

LiveKit’in 7880 portu Compose ağı içinde kalır. TURN relay aralığı Compose ile aynı numaralara yayımlanır. Eşzamanlı tahsis kapasitesini büyütürken LiveKit yapılandırması, Compose eşlemesi ve güvenlik duvarı aralığını birlikte değiştir. Kurumsal ağlar 5349’u engelliyorsa TURN/TLS’yi 443’te ayrı bir genel IP/L4 dinleyiciyle yayınla. Varsayılan Compose kurulumu sinyalleşme ve TURN’u aynı IP’de farklı portlarla sunar.

## 2. Yapılandırma ve TLS

Depo kökünden:

```sh
cd infra/livekit
cp .env.example .env
# .env içine kendi WSS alan adını, TURN alan adını ve genel IPv4 adresini gir.
python3 configure.py
```

Bu komut `runtime/livekit.yaml` ve `runtime/signing-keys.json` üretir. Tekrar çalıştırmak mevcut imzalama anahtarlarını korur. `runtime/` ve `.env` Git dışında tutulur. `runtime/signing-keys.json` ve TLS özel anahtarının erişimini sunucu operatörüyle sınırla.

Caddy, sinyalleşme alanının sertifikasını otomatik alır. TURN alanı için güvenilir bir sertifika ve zinciri `runtime/tls/fullchain.pem`, özel anahtarı `runtime/tls/privkey.pem` olarak yerleştir. Örneğin ilk sertifikayı `certbot certonly --manual --preferred-challenges dns -d turn.example.com` ile DNS-01 üzerinden alabilirsin. Üretimde DNS sağlayıcına uygun otomatik yenileme veya sertifika dağıtım mekanizması yapılandır. Yenilenen TURN dosyalarını aynı yerlere yerleştirip LiveKit’i planlı şekilde yeniden başlat. Bu yeniden başlatma aktif oturumları keser.

```sh
docker compose config --quiet
docker compose up -d
docker compose ps
docker compose logs --tail 50 livekit proxy
curl -fsS https://rtc.example.com/
openssl s_client -connect turn.example.com:5349 -servername turn.example.com \
  -verify_hostname turn.example.com -verify_return_error -brief </dev/null
```

Konteyner başlatılamazsa alan adına uygun TURN sertifikasını, dosya izinlerini ve port çakışmalarını kontrol et. ICE bağlantısı kurulamazsa genel IP, port yönlendirmesi ve istemci ağının UDP/TCP erişimini doğrula. Bu Compose tek düğümdür. Çok düğümlü kurulum Redis, yük dengeleme ve düğüm başına RTC yönlendirmesi gerektirir.

## 3. Firebase token servisi

- Firebase Functions parametresi `LIVEKIT_URL` değerini `wss://rtc.example.com` olarak ayarla. Örneğin `functions/.env.voxlive-e224f` içine yalnızca bu genel adresi ekle. Manuel GitHub Actions akışı aynı değeri `VOXLIVE_LIVEKIT_URL` depo değişkeninden alır.
- `runtime/signing-keys.json` dosyasındaki `apiKey` ve `secret` değerlerini yalnızca Firebase Secret Manager’daki `LIVEKIT_API_KEY` ve `LIVEKIT_API_SECRET` değerlerine aktar. Manuel GitHub Actions dağıtımı bu değerleri korumalı depo sırlarından alır. APK’ya, sohbete veya Git’e ekleme.
- Mevcut `voiceToken`, `syncRoomMicMode`, `syncMicRequest`, `syncDirectory` ve Firestore kurallarını birlikte sürümle. Mevcut Firebase Functions dağıtımı Blaze gerektirebilir. Sırf yerel medya testi için plan yükseltmesi gerekmez. Plan veya dağıtım değişikliği yalnızca proje sahibi tarafından yapılır.
- Varsayılan Android token servisi mevcut Firebase HTTPS işlevidir. Farklı bir yetkili HTTPS token adresi için derlemede `VOXLIVE_VOICE_TOKEN_URL` değişkenini kullan. Uygulama TLS doğrulamasını açık tutar.

Sunucu Firebase jetonunun iptal durumunu, kayıt uygunluğunu, oda durumunu, şifreli oda üyeliğini ve yayın rolünü doğrular. Sesli odalar yalnızca mikrofon kaynağına izin verir. Görüntülü görüşme iki katılımcıyla sınırlıdır. Yayında yalnızca oda sahibi ve onaylı konuklar mikrofon/kamera yayımlayabilir. İzleyici tokeni yalnızca aboneliğe izin verir. Ekran paylaşımı ve yönetici yetkileri katılımcı tokenine verilmez.

## 4. Android kullanımı ve kabul testi

- Sesli oda için 4, 8, 12 veya 16 toplam ses katılımcısı seç. Birebir görüntülü görüşme oluştururken şifre zorunludur. Oda kodu ve şifreyi karşı cihazla paylaş, ikinci cihazda **Odalar → Oda koduyla katıl** alanını kullan.
- **Canlı Yayın → Yayın oluştur** yoluyla görüntülü yayın odası aç. Odaya bağlan, mikrofon ve kamerayı ayrı ayrı aç. İzleyiciler yayını görür ve konuşma isteği gönderebilir. Oda sahibi veya yetkili yönetici isteği onayladığında konuk da mikrofon ve kamera açabilir.
- WebRTC mikrofon zincirinde gürültü azaltma, yankı engelleme ve otomatik kazanç etkin. Sonuç cihaz ve Bluetooth/kablolu ses yoluna göre değişir.
- **Arka plan sesini aç** düğmesi Android foreground service ve kalıcı bildirim kullanır. Android 13+ bildirim izni ister. Uygulama arka plana geçtiğinde kamera kapanır. Bildirimden ses bağlantısı sonlandırılabilir. Android’in süreç sonlandırması, uygulamayı zorla durdurma ve cihaz yeniden başlatma durumlarında oturum sürmez.
- SDK geçici ağ kesintilerinde otomatik yeniden bağlanmayı yürütür. Kullanıcı arayüzü kesinti ve geri dönüş durumunu gösterir. SDK denemeleri tükenirse tekrar katılmak gerekir.

Fiziksel kabul için biri Wi‑Fi’de, biri mobil veride iki cihaz kullan. Karşılıklı ses ve görüntüyü, izleyici yayın kısıtını, üçüncü cihazla konuk onayı/geri alma işlemini, Wi‑Fi → mobil ağ geçişini, Bluetooth ve hoparlörde yankıyı ve ekran kilidi sırasında bildirimden ayrılmayı doğrula. TURN için test istemcisini relay-only çalıştır veya ICE istatistiklerinde seçilen candidate tipinin `relay` olduğunu doğrula. TLS el sıkışması tek başına medyanın TURN üzerinden geçtiğini göstermez.

Firebase’siz telefon testi için [SES DENEME](FREE_VOICE_TEST_TR.md) yolunu kullan.
