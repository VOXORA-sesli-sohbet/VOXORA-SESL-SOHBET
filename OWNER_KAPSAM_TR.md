# VOXLİVE Uygulama Sahibi paneli

Panel yetkileri sunucuda doğrulanır. Ekip girişi MFA gerektirir. Hassas değişikliklerde yakın zamanda yeniden doğrulanmış bir oturum ve uygun rol gerekir.

| No | İstenen işlev | Durum |
|---:|---|---|
| 1 | Üye ve çevrim içi sayısı | Firestore'daki kayıtlı profil sayısı ve anlık LiveKit üye sayısı. Uygulama genelinde çevrim içi durum henüz ölçülmüyor. |
| 2 | Gerçek oda ve yayın verisi | Aktif medya odaları, bağlantılar, yayınlar ve izleyiciler LiveKit üzerinden ölçülür. Ölçüm alınamazsa panel boş değer gösterir. |
| 3 | Büyüme | İstanbul saatine göre bugün, son 7 gün ve son 30 gündeki tamamlanan kayıt sayıları. |
| 4 | Bekleyen işler | Ajans ve yayıncı başvurusu sayısı ile şikâyet listesi var. Birleşik iş kuyruğu eksik. |
| 5 | Kullanıcı arama ve geçmiş | Kimlik veya tam kullanıcı adı araması ve ban durumu var. Hesap bazında tam geçmiş eksik. |
| 6 | Süreli ve kalıcı ban | 24 saat, 7 gün, özel tarih veya kalıcı ban ve kaldırma. Süreyi backend ve Firestore doğrular. |
| 7 | Hesaba özel işlev kısıtları | Mesaj, yayın ve oda yetkilerinin ayrı kısıtlanması eksik. |
| 8 | İtiraz | Kullanıcının itiraz göndermesi ve takip etmesi eksik. |
| 9 | Oda moderasyonu | Panelden oda inceleme, anlık katılımcı ve rol listesi ile kapatma var. Katılımcıyı panelden susturma veya çıkarma eksik. |
| 10 | Yayın moderasyonu | Yayın oturumunu panelden kapatma var. Uyarı, ihlal ve yayın yasağı eksik. |
| 11 | Şikâyet ve hesap doğrulama | Şikâyet inceleme ve karar kaydı var. Doğrulama başvurusu ve belge inceleme eksik. |
| 12 | Rol ve yetki | Uygulama Sahibi, Süper Admin, Admin, Menajer, BD ve Coin Bayisi rolleri var. Roller ve bayi kaydı sunucuda doğrulanır. Kişiye özel izin düzenleyici eksik. |
| 13 | Denetim geçmişi | Son 30 işlemde metin filtresi var. Tüm geçmişte tarih aralığı ve dışa aktarma eksik. |
| 14 | Ajans yönetimi | Ajans/yayıncı başvurusu, onay, yayıncıyı ajansa eşleme ve menajer takibi var. Ajans yayıncı üyeliği ve performans/komisyon raporları eksik. |
| 15 | Ajans devri | Ajans sahipliğinin devri eksik. |
| 16 | BD iş akışı | Başvuru ekleme, kendi adaylarını takip etme ve incelemeye iletme var. |
| 17 | Menajer yönetimi | Atanan kayıtlar, takip durumu ve sonraki görüşme var. Performans raporları eksik. |
| 18 | Coin paketleri | Panelde taslak kaydı var. Ürün eşlemesi ve mağaza ödeme doğrulaması eksik. |
| 19 | Hediye kataloğu | Düzenleme, arşivleme ve Android sesli odada önizleme var. Hediye gönderme ve bakiye hareketi eksik. |
| 20 | Cüzdan ve hareketler | Üye coin/elmas bakiyesi ile son hareketler; bayi stoğu ve bayi satış defteri sunucu işlemleriyle tutulur. Ödeme makbuzu/gerçek para defteri yok. |
| 21 | İki yönetici onayı | 100.000 coin ve üzeri yönetici yüklemesi ikinci yetkili onayı bekler. Banka/ödeme onayı bu sisteme bağlı değildir. |
| 22 | Gelir paylaşımı | Uygulamada bağımsız hesaplayıcı var. Doğrulanmış satışlarla beslenen finansal rapor eksik. |
| 23 | Ödeme talepleri | Yayıncı ödemeleri ve mutabakat eksik. |
| 24 | İade | Ödeme sağlayıcısına bağlı iade ve ters bakiye işlemleri eksik. |
| 25 | VIP, SVIP ve soyluluk | Katalog taslağı ve toplam bayi yüklemesi eşiğinden hesaplanan seviye var. Süreli satın alma, ayrıcalık teslimi ve profil/oda rozetlerinin canlı uygulanması eksik. |
| 26 | Mağaza | Giriş efekti ve profil çerçevesi ayrı kataloglarda düzenlenebilir, önizlenebilir ve arşivlenebilir. Görseller HTTPS adresinden alınır. Mağaza satın alma, profil kullanım hakkı ve odada otomatik efekt gösterimi eksik. |
| 27 | Görev ve etkinlik | Taslak yönetimi var. Takip, katılım ve ödül dağıtımı eksik. |
| 28 | Duyuru ve öne çıkarma | Duyuru taslağı var. Mobil iletim ve öne çıkarma eksik. |
| 29 | Sistem ayarları | Bakım modu, bakım mesajı, minimum Android sürüm kodu ve ses/yayın açma kapama kaydedilir. Etkin medya oturumlarını anında durdurmak için panelde oda kapatmayı kullan. |
| 30 | Gizlilik ve güvenlik | MFA, rol denetimi ve denetim kaydı var. Mesaj incelemesi bildirilen içerikle sınırlı. Uygulamadan hesap silme ve saklama süreci eksik. |

## Dağıtım sırası

1. Firebase `voxlive-9be45` için güncel `firestore.rules` dosyasını yayımla. Yeni Android sürümünün giriş kontrolü `publicSettings/app` belgesini okuyabilmelidir.
2. Render backend ile admin panelini aynı commit'ten dağıt. Firebase proje kimliğini ve admin web yapılandırmasını koru. Uygulama Sahibi UID'si için `VOXLIVE_OWNER_UID` kullan. LiveKit ortam değişkenleri sunucuda kalır.
3. `/readyz` üzerinde Firestore ve LiveKit'in hazır olduğunu doğrula. MFA ile paneli açıp sunucu ve erişim testi yap.
4. Yeni Android sürümünü dağıtıp giriş ve iki telefonla ses testi yap. Minimum sürüm kodunu ancak yeni APK kullanıcılarca indirilebilir olduktan sonra artır.

Varsayılan sistem ayarları bakım kapalı, minimum sürüm kontrolü kapalı, sesli odalar ve yayınlar açık şeklindedir. Android derleme, emülatör ve tarayıcı kontrolleri üretimde gerçek ödeme veya iki telefon arasında medya aktarımını doğrulamaz.


## Özel hediye, giriş efekti ve profil çerçevesi

Sahip hesabıyla **Katalog** bölümünde ilgili türü seç. Ad, açıklama, HTTPS görsel adresi ve coin miktarını gir. Hediye için kategori, kozmetik ürün için kullanım süresi ayarlanabilir. **Görseli önizle** ile tasarımı kontrol et. Profil çerçevesi örnek avatar üzerinde, giriş efekti kısa bir geçişle gösterilir. Yayımlanan hediye Android oda kataloğuna seçilen kategoriyle yansır. Arşiv işlemi kaydı yayımlanan katalogdan kaldırır ve yönetici denetim kaydına yazılır.

Görseller kullanıcı tarafından sağlanan HTTPS adreslerinden yüklenir. Dosya yükleme, özel animasyon dosyası işleme, gerçek bakiye harcama ve kozmetik ürünleri mobil cihazda kuşanma ya da otomatik gösterme bu akışta henüz yoktur.

## Coin yükleme, bayi ve ajans

Uygulama Sahibi **Coin işlemleri** ekranından mevcut üye ID’sini sorgulayıp pozitif tam sayı coin yükler. 100.000 coin ve üzerindeki kayıtları başka bir yetkili onaylar. Her yükleme bir işlem kimliği taşır; aynı kimlikle tekrar gönderme ikinci kez bakiye eklemez. Android cüzdanı gerçek bakiyeyi okur. Üyelik seviyesi 1’den başlar ve tamamlanan her 30 üyelik gününde bir artar.

**Sistem ayarları** bölümündeki anahtarlar bayi ile ajans/yayıncı kayıtlarını sunucu tarafında açar veya kapatır. Kayıtlar ve geçmiş saklanır. Onaylı bir yayıncıyı onaylı bir ajansın ID’siyle eşleştirebilirsin. Bayi satış ve ödeme altyapısı, yayıncı kazancı ve otomatik komisyon hesapları bu işlemlere bağlı değildir.

Android dağıtımı için GitHub Actions’ta `phone-release.yml` iş akışının `signed-apk` seçeneği APK ve Play Console için AAB imzalar. Firebase Android yapılandırması ve sahibin mevcut imzalama anahtarı gerekir. Render `/readyz` yanıtında hem Firestore hem LiveKit hazır olmalıdır.
