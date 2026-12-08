# VOXLİVE · 8 koltuk geliştirme notu (taslak)

Bu çalışma **ana dala birleştirilmiş değildir** ve **canlıya dağıtılmamalıdır**.

## Tamamlanan kod değişiklikleri
- Yeni sesli odalar `free` mikrofon moduyla oluşturulur; mevcut odaların moduna dokunulmaz.
- Açık mor-beyaz oda arayüzü CSS'i eklendi.
- Dinleyici olarak ses kanalına bağlanılırken mikrofon otomatik açılmaz.
- `functions/room-seats.js`: Firestore transaction ile atomik koltuk tahsisi, koltuk değiştirme, bırakma ve 120 saniyelik rezervasyon süresi.
- `functions/tests/room-seats.test.js`: çift rezervasyon, koltuk değiştirme, bırakma, süresi dolan rezervasyon ve doğrulama testleri.

## Yayına çıkmadan önce ZORUNLU
1. Yalnızca Google oturumu doğrulanan ve odada erişim hakkı olan kullanıcıların koltuk işlemi yapmasına izin veren sunucu endpoint'ini oluştur.
2. Koltuk rezervasyonunu LiveKit yayın iznine bağla: dinleyiciler `canPublish=false`; yalnızca sunucuda aktif koltuğu doğrulanan kullanıcı konuşabilsin.
3. Odaya katılan dinleyicilerin sekiz mikrofon koltuğu kotasından ayrı sayılmasını sağla. Mevcut `maxParticipants` ayarı tüm bağlantıları sınırlıyor.
4. Android istemcisi ve WebView, **seçilen numaralı koltuğu** sunucuya iletsin ve Firestore üzerinden gerçek koltuk yerleşimini izlesin. Eski istemci konuşmacıları sırayla gösteriyor; koltuk numarası korunmuyor.
5. Koltuk kilitleri, oda sahibi/moderatör yetkileri, süre yenileme ve kopmuş oturum temizleme işlemlerini ekle. Süresi dolan koltukların yayın iznini derhal kaldır.
6. Firebase emülatörüyle eşzamanlı iki istemci testi; LiveKit test sunucusu ve fiziksel Android mikrofon testi yap.
7. Tüm testler geçmeden Firestore rules, Render, Firebase Functions ve Play Store ortamlarını değiştirme.

## Güvenlik notu
`room-seats.js` bir **altyapı yardımcısıdır**. Tek başına erişim kontrolü ve ses izni sağlamaz. Rezervasyon süresi kendiliğinden LiveKit yetkisini iptal etmez. Doğrudan istemciye Firestore yazma izni vermek yerine doğrulanmış sunucu işlemi gereklidir.

## Kullanıcı kararı
- SUGO benzeri boş koltuğa dokunma; ayrı mikrofon isteği yok
- Önce dinleyici; mikrofon varsayılan kapalı
- Mor-beyaz oda tasarımı
- Mevcut `main` korunacak; ücretli hizmet açılmayacak
