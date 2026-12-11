# VOXLİVE · Yönetim rolleri

Panel girişi mevcut Google oturumu ve ikinci faktörle yapılır. Sunucu izinleri her istekte kontrol eder. Ekip erişimleri kaldırıldığında sonraki API isteği reddedilir. Mobil uygulamaya giriş ekip erişimi vermez.

| Rol | Bu sürümde kullanılabilen işlemler |
| --- | --- |
| Uygulama Sahibi | Süper Admin, Menajer ve BD rolü atama, ekip erişimi kaldırma, işlem geçmişi, genel göstergeler, şikâyet kararları, ajans ve yayıncı onayları ve menajer atama |
| Süper Admin | Genel göstergeler, bildirilen içerik inceleme, hesap/oda moderasyonu, ajans ve yayıncı kaydı inceleme ve menajer atama. Ekip yetkisi, katalog ve sistem ayarı veremez. |
| Normal Admin | Genel göstergeler, şikâyet kararı, hesap ve oda moderasyonu. Ekip, ajans, coin, VIP/SVIP kataloğu ve sistem ayarlarına erişemez. |
| Menajer | Yalnız kendisine atanmış ajans ve yayıncı kayıtlarını açma, takip durumu ve menajer notu güncelleme |
| BD Ekibi | Ajans ve yayıncı adayı kaydı, görüşme notu ve başvuru aşamalarını takip etme; son onay kararı veremez. |
| Coin Bayisi | Yalnız kendisine bağlanan onaylı bayi stoğunu görme, mevcut stoktan üye coin hesabına yükleme ve kendi işlem geçmişini görme. |

İlk Uygulama Sahibi için Firebase **Authentication → Users** bölümünden kendi Google hesabının UID’sini doğrula. Render **Environment** bölümünde **VOXLIVE_OWNER_UID** değişkenine bu UID’yi yaz ve dağıtımı yeniden başlat. Bu değer yalnızca backend’de kullanılır. Mevcut güvenilir Firebase Admin SDK kurulumunda `voxliveAdmin.owner = true` custom claim’i de kullanılabilir. Panelden yeni sahip atanamaz. Sahip ve ekip üyeleri Firebase’e kendi Google hesabıyla kaydolmuş ve ikinci doğrulamayı yapılandırmış olmalı. Firebase planı gerekli MFA yöntemini sunmuyorsa yükseltme için kullanıcı onayı gerekir.

Sahip diğer rolleri **Ekip yetkileri** ekranında UID ve gerekçeyle atar. Mevcut paneldeki eski Süper Admin claim’leri geçerlidir. Panelde atanmış yeni rol varsa eski panel izinlerinin yerine geçer. Önce mevcut ekip yetkilerini kontrol et, ardından her üyeye görevine uygun rol ver.

Başvuru akışı **BD kaydı → Süper Admin veya Sahip kararı → onaylanmış kayda Menajer atama** şeklindedir. Geçici iletişim notlarını yazarken parola, kimlik belgesi veya ödeme bilgisi kaydetme. Menajer BD görüşme notunu, BD menajerin dahili notlarını görmez. Kritik değişikliklerde son 15 dakika içinde giriş ve işlem kaydı gerekir.

Bayi coin yüklemesi mevcut bayi stoğundan atomik olarak düşer ve üyenin coin hareket defterine yazılır. Bu, dış ödeme veya banka ödemesini doğrulamaz; ödeme mutabakatı, iade, nakit çekim ve gerçek para transferi bu sürümde yoktur. VIP/SVIP katalog ayarı üyelik satışı veya ödeme onayı anlamına gelmez. Şikâyet erişimi bildirilmiş oda içeriğiyle sınırlıdır. Yönetim koleksiyonları mobil Firestore istemcisine kapalıdır.

## Bayi paneli

Sahip, **Ekip yetkileri** bölümünde **Coin Bayisi** rolünü verirken kullanıcının onaylı bayi başvurusunun ID’sini bağlar. Backend bayi ID’sini her istekte ekip kaydıyla eşleştirir; bayi diğer bayi kayıtlarını, ekip yetkilerini veya üye cüzdan geçmişini göremez. Coin yüklemesi güncel stoktan düşer, üyenin coin bakiyesini ve bayi işlem defterini aynı Firestore işlemi içinde günceller. Yetersiz stok, uygun olmayan üye, tekrar kullanılan işlem kimliği ve yakın zamanda doğrulanmamış oturum reddedilir.

## Hesap banı ve menajer takibi

Sahip ve Süper Admin, **Hesaplar ve banlar** sekmesinde VOXLİVE UID ile hesabı bulur. Ban verme ve kaldırma için son 15 dakika içinde giriş ve 8–500 karakter gerekçe gerekir. Ban geri alınana kadar sürer. Etkin ekip ve sahip hesapları korunur. Hesap bilgileri listesinde telefon ve e-posta yer almaz.

Ban kaydı VOXLİVE istemcisinin Firestore erişimini ve sunucu token isteklerini engeller. Bu işlem Firebase hesabını silmez. Canlı medya sunucusuna katılımcıyı çıkarma isteği gönderilir. Kaldırma doğrulanamazsa panel bunu bildirir ve Render backend’i aktif oturumları sonraki kontrolünde yeniden inceler. Sahip panelindeki işlem geçmişi kimin, kimi hangi gerekçeyle banladığını veya banı kaldırdığını gösterir.

Menajer, atanmış kayıtların takip durumunu Başlangıç, Aktif takip veya Beklemede olarak ayarlar. Sonraki görüşme tarihini ve ekip içi notu ekleyebilir. Sahip ve Süper Admin, atanmış kayıtların takip durumunu görebilir.

Canlıya geçerken önce Firestore kurallarını dağıt, sonra backend’i güncelle. Telefonun ban durumunu girişte gösterebilmesi için güncel APK gerekir.

## Uygulama sahibinin operasyon ekranı

**Sahip özeti** bölümünde banlı hesap sayısı, panelden yetkilendirilen ekip sayısı, karar bekleyen başvurular ve açık yayın kayıtları Firestore’dan alınır. Yayın kayıt sayısı, o anda video yayınlandığının doğrulaması değildir.

**Odalar ve yayınlar** ekranı Sahip ve Süper Admin içindir. Açık ve kapalı kayıtlar listelenir, tam oda ID’siyle aranabilir. Kayıt kartı oda türünü, sahibinin UID’sini ve şifre durumunu gösterir. Şifreli odanın gizli verisi panelde gösterilmez. Kapatma son 15 dakika içinde giriş ve gerekçe ister. Firestore kaydı kapatılır, medya sunucusundan oturumun kapatılması istenir ve işlem geçmişine yazılır. Yeni Android sürümü oda kapanınca kullanıcıyı oda listesine döndürüp bilgilendirir.
