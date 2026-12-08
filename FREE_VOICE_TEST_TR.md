# SES DENEME · İki telefonla kendi LiveKit sunucun

Debug APK’nın **SES DENEME** ekranı doğrudan senin LiveKit sunucuna bağlanır. Firebase Blaze, LiveKit Cloud veya bulut geliştirme token sunucusu gerekmez. WSS adresinde iki telefonun da güvendiği TLS sertifikası kullan.

1. [LiveKit Self-Hosted kurulumunu](VOICE_SETUP_TR.md) tamamla.
2. Sunucudaki yetkili terminalde, depo kökünden `npm install --prefix functions` çalıştır. İki farklı katılımcı için aynı test odasına 5 dakikalık ayrı tokenler oluştur:

   ```sh
   node functions/mint-media-test-token.js infra/livekit/runtime/signing-keys.json test-voxlive telefon-a
   node functions/mint-media-test-token.js infra/livekit/runtime/signing-keys.json test-voxlive telefon-b
   ```

3. İki Android telefonda **SES DENEME** ekranını aç. Aynı WSS adresini ve her telefona ait farklı tokeni gir. Gizli imzalama anahtarını telefona girme. Önce mikrofonları sırayla açıp sesi, sonra kameraları açıp görüntüyü iki yönde doğrula.
4. İki cihazda **Odadan ayrıl** ile oturumu kapat. Test tokenlerini yeniden kullanma.

Bu yol Firebase oda izinlerini atlayarak yalnızca farklı, kısa ömürlü test kimlikleriyle taşıma katmanını sınar. Test istemcisi üretim sürümünde kapalıdır. Üretim oda ve konuk yetkilerini ayrı olarak yapılandırılmış APK ile doğrula.
