# VOXLİVE · Yönetim rolleri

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

Bu sürüm coin, iade, ödeme, banka talimatı, finansal onay, ajans üye ilişkileri, yayın ölçümü ve hesap yasaklama işlemlerini gerçekleştirmez. Şikâyet erişimi bildirilmiş oda içeriğiyle sınırlıdır. Yönetim koleksiyonları mobil Firestore istemcisine kapalıdır.
