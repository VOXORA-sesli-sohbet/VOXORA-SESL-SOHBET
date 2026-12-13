# VOXLIVE: NEChatroom, 声屿 ve DuokeGroup entegrasyon haritası

Bu belge, üç kaynağın VOXLIVE'a tek uygulama olarak nasıl oturacağını kaydeder. Projeler ayrı ayrı kopyalanıp aynı APK'ya eklenmez; VOXLIVE'ın Android/Kotlin + WebView arayüzü, Firebase/Cloud Functions altyapısı ve LiveKit ses oturumu tek ürün çatısı olarak kalır.

## Kaynakların uygunluğu

| Kaynak | Teknoloji ve lisans durumu | VOXLIVE'a alınabilecek bölüm | Doğrudan eklememe nedeni |
| --- | --- | --- | --- |
| NetEase NEChatroom | Flutter, Android ve iOS örnekleri; MIT lisanslı. README, NetEase IM/Chatroom/RTC 2.0/NERoom yetkilendirmesi ve örnek sunucu kurulumu gerektiğini söylüyor. | Seçilen oda arayüzü ve akışına referans; mevcut VOXLIVE ekranına uyarlama. | VOXLIVE'ın Android/WebView istemcisine ikinci bir Flutter uygulaması gömmek mimariyi böler. NetEase servislerine geçiş mevcut LiveKit akışını değiştirmeyi gerektirir. |
| DCloud 声屿 | uni-app + uniCloud tabanlı sesli oda ürünü. Standart paketle düzenlenemeyen şifreli çekirdek bulunabiliyor; değiştirilebilir kaynak için uygun kaynak yetkisi gerekir. | Oda, hediye/cüzdan, sosyal ve moderasyon gereksinimleri için özellik referansı. | Kaynak paketi ve lisans/çekirdek erişimi bu çalışma alanında yok. Şifreli çekirdeği açma veya lisans kısıtını aşma yapılmayacak. Ayrıca kendi RTC bağlantısı gerekir. |
| DuokeGroup | uni-app + PHP/ThinkPHP topluluk uygulaması; depodaki lisans dosyası Apache-2.0. README ayrıca telif ve yeniden satış koşulları belirtiyor. | Akış, profil ve topluluk özellikleri için referans; VOXLIVE'ın mevcut topluluk modülleriyle işlev eşlemesi. | Ayrı MySQL/Redis arka ucu bekliyor. README sesli oda/uygulama desteği iddia etse de incelediğim istemci kodunda RTC sağlayıcısı veya çalışan sesli koltuk akışı bulamadım; gerçek ses modülünü bu kod tabanından doğrulayamıyorum. |

## VOXLIVE içinde tekleştirme

- **NEChatroom oda görünümü:** `room-stage.css`, paylaşılan NEChatroom ekranındaki turkuaz oda zemini, üst oda çubuğu, mikrofon koltukları, yüzen sohbet ve açık renkli alt araç alanını VOXLIVE'ın HTML/WebView ekranında eşleştirecek şekilde düzenlendi. Mevcut buton kimlikleri ve LiveKit/Firebase bağlantıları aynı kaldı. NEChatroom kodu veya görselleri bu CSS'e kopyalanmadı.
- **Ses odası:** `app/src/main/assets/live-rooms.js`, `room-stage.css`, Android `LiveRooms.java` / `VoiceSession.kt` ve `functions/index.js` mevcut oda ve LiveKit ses akışını yürütür. NEChatroom'dan esinlenen koltuk, dinleyici, mikrofon isteği ve moderasyon akışları bu tek ekranda tutulur.
- **Topluluk:** `app/src/main/assets/community.js` ve Cloud Functions; üye keşfi, anlar, özel mesaj, engelleme, rapor, hediye/cüzdan ve oda ayarları için mevcut VOXLIVE servis katmanını kullanır. Duoke'nin ayrı PHP/MySQL/Redis arka ucu eklenmez.
- **Yönetim ve sosyal özellikler:** VOXLIVE'ın Firebase Cloud Function yönetim paneli oda, hesap, şikâyet, ekip, bayi/coin, katalog, sistem ayarları ve denetim kayıtlarını yönetir. Android OWNER ekranı da artık eski Render `/admin/api` adresi yerine bu panelin Firebase API'sine yönelir. `SONA-Admin` ayrı SONA API'si ve çalışan bir SONA sunucusu beklediğinden VOXLIVE yönetimine bağlanmaz.
- **Medya ve ödeme:** Mevcut LiveKit kendi sunucu kurulumuyla çalışacak biçimde tasarlanmıştır. Bu entegrasyon NetEase hesabı, ücretli medya servisi, gerçek ödeme veya servis planı açmaz. Demo coin ile gerçek bakiye birbirinden ayrıdır.

## Bu çalışma turunda eksik olan girdi

Çalışma alanında DCloud 声屿'nün kaynak ZIP'i veya kaynak yetkisini gösteren lisans dosyası yok; yalnızca ürünün adı konuşmada geçti. Bu nedenle şifreli modül üzerinde işlem yapılmadı. Kullanıcıya ait düzenlenebilir kaynak paketi varsa ZIP'i ve lisansın kaynak kodu düzenleme/uyarlama iznini belirten kısmını eklemek gerekir. Sonra paket, mevcut VOXLIVE modülleriyle dosya ve API seviyesinde karşılaştırılabilir.

Firebase yönetim paneli kodu Android ve web istemcisinde aynı `/admin/api` işlevini kullanacak şekilde hizalandı. Gerçek kullanım için Firebase admin function'ı dağıtılmalı, GitHub Actions'ta `ADMIN_WEB_API_KEY` ve `ADMIN_WEB_AUTH_DOMAIN` repository variable'ları, ayrıca `VOXLIVE_OWNER_UID` değişkeni (veya mevcut owner custom claim) yapılandırılmalı. Self-hosted LiveKit sağlık görünümü için `ADMIN_HEALTH_TOKEN` secret'ı da gerekir. Dağıtım yapılmadı; bu yüzden panelin canlı Firebase projesindeki çalışması ve yeni APK henüz doğrulanmadı.

## Kaynak notları

- NetEase NEChatroom README ve MIT lisansı: https://github.com/netease-kit/NEChatroom
- DuokeGroup kaynak deposu ve lisans: https://github.com/Duokecms/duokegroup
- DCloud 声屿 ürün sayfası ve paket lisans seçenekleri: https://ext.dcloud.net.cn/plugin?id=31360

