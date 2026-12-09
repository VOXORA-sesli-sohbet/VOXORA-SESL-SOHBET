# VOXLİVE · Yönetim rolleri

Canlı panelin Web ayarları, owner/MFA erişim kontrolü ve telefondan devam için
[güncel bağlantı rehberini](BUSINESS_DEVAM_TR.md) kullan.

Panel girişi mevcut Google oturumu ve ikinci faktörle yapılır. Sunucu izinleri her istekte kontrol eder. Ekip erişimleri kaldırıldığında sonraki API isteği reddedilir. Mobil uygulamaya giriş ekip erişimi vermez.

| Rol | Bu sürümde kullanılabilen işlemler |
| --- | --- |
| Uygulama Sahibi | Süper Admin, Menajer ve BD rolü atama, ekip erişimi kaldırma, işlem geçmişi, genel göstergeler, şikâyet kararları, ajans ve yayıncı onayları ve menajer atama |
| Süper Admin | Genel göstergeler ve medya kotası, bildirilen içerik inceleme ve şikâyet kararı, ajans ve yayıncı kaydı oluşturma, onaylama veya reddetme, menajer atama |
| Menajer | Yalnız kendisine atanmış ajans ve yayıncı kayıtlarını açma, menajer notu ekleme ve güncelleme |
| BD Ekibi | Ajans ve yayıncı adayı kaydı, görüşme notu, Yeni, Görüşüldü ve Değerlendirmede aşamaları |

İlk Uygulama Sahibi için Firebase **Authentication → Users** bölümünden kendi Google hesabının UID’sini doğrula. Render **Environment** bölümünde **VOXLIVE_OWNER_UID** değişkenine bu UID’yi yaz ve dağıtımı yeniden başlat. Bu değer yalnızca backend’de kullanılır. Mevcut güvenilir Firebase Admin SDK kurulumunda `voxliveAdmin.owner = true` custom claim’i de kullanılabilir. Panelden yeni sahip atanamaz. Sahip ve ekip üyeleri Firebase’e kendi Google hesabıyla kaydolmuş ve ikinci doğrulamayı yapılandırmış olmalı. Firebase planı gerekli MFA yöntemini sunmuyorsa yükseltme için kullanıcı onayı gerekir.

Sahip diğer rolleri **Ekip yetkileri** ekranında UID ve gerekçeyle atar. Mevcut paneldeki eski Süper Admin claim’leri geçerlidir. Panelde atanmış yeni rol varsa eski panel izinlerinin yerine geçer. Önce mevcut ekip yetkilerini kontrol et, ardından her üyeye görevine uygun rol ver.

Başvuru akışı **BD kaydı → Süper Admin veya Sahip kararı → onaylanmış kayda Menajer atama** şeklindedir. Geçici iletişim notlarını yazarken parola, kimlik belgesi veya ödeme bilgisi kaydetme. Menajer BD görüşme notunu, BD menajerin dahili notlarını görmez. Kritik değişikliklerde son 15 dakika içinde giriş ve işlem kaydı gerekir.

Güncel sürümde hesap banı, LiveKit yayın ölçümü, owner'ın manuel coin yüklemesi ve 100.000 coin ve üzerindeki yüklemelerde farklı yetkili onayı vardır. Mağaza ödemesi, iade, banka talimatı, yayıncı kazancı ve kapsamlı ajans üyeliği henüz tamamlanmamıştır. Şikâyet erişimi bildirilmiş oda içeriğiyle sınırlıdır. Yönetim işlemleri mobil istemciye kapalıdır; kullanıcı kendi ban durumunu okuyabilir. Güncel finans kapsamı için [owner paneli](OWNER_KAPSAM_TR.md) belgesini kullan.

## Hesap banı ve menajer takibi

Sahip ve Süper Admin, **Hesaplar ve banlar** sekmesinde VOXLİVE UID ile hesabı bulur. Ban verme ve kaldırma için son 15 dakika içinde giriş ve 8–500 karakter gerekçe gerekir. Kalıcı ban geri alınana kadar, süreli ban seçilen bitiş zamanına kadar sürer. Etkin ekip ve sahip hesapları korunur. Hesap bilgileri listesinde telefon ve e-posta yer almaz.

Ban kaydı VOXLİVE istemcisinin Firestore erişimini ve sunucu token isteklerini engeller. Bu işlem Firebase hesabını silmez. Canlı medya sunucusuna katılımcıyı çıkarma isteği gönderilir. Kaldırma doğrulanamazsa panel bunu bildirir ve Render backend’i aktif oturumları sonraki kontrolünde yeniden inceler. Sahip panelindeki işlem geçmişi kimin, kimi hangi gerekçeyle banladığını veya banı kaldırdığını gösterir.

Menajer, atanmış kayıtların takip durumunu Başlangıç, Aktif takip veya Beklemede olarak ayarlar. Sonraki görüşme tarihini ve ekip içi notu ekleyebilir. Sahip ve Süper Admin, atanmış kayıtların takip durumunu görebilir.

Canlıya geçerken önce Firestore kurallarını dağıt, sonra backend’i güncelle. Telefonun ban durumunu girişte gösterebilmesi için güncel APK gerekir.

## Uygulama sahibinin operasyon ekranı

**Sahip özeti** bölümünde banlı hesap sayısı, panelden yetkilendirilen ekip sayısı, karar bekleyen başvurular ve açık yayın kayıtları Firestore’dan alınır. Yayın kayıt sayısı, o anda video yayınlandığının doğrulaması değildir.

**Odalar ve yayınlar** ekranı Sahip ve Süper Admin içindir. Açık ve kapalı kayıtlar listelenir, tam oda ID’siyle aranabilir. Kayıt kartı oda türünü, sahibinin UID’sini ve şifre durumunu gösterir. Şifreli odanın gizli verisi panelde gösterilmez. Kapatma son 15 dakika içinde giriş ve gerekçe ister. Firestore kaydı kapatılır, medya sunucusundan oturumun kapatılması istenir ve işlem geçmişine yazılır. Yeni Android sürümü oda kapanınca kullanıcıyı oda listesine döndürüp bilgilendirir.
