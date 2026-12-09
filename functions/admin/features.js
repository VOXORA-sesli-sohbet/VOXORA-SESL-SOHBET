'use strict';

// Fine-grained owner capabilities. The existing role permissions (reports,
// rooms, staff, partners, etc.) remain the gates for live API operations. These
// 300 keys give the owner one stable permission namespace for the additional
// product modules that are rolled out over time.
const categories = [
  ['auth','Hesap ve güvenlik'], ['profile','Profil'], ['discovery','Keşfet'],
  ['rooms','Odalar'], ['voice','Sesli sohbet'], ['video','Görüntülü görüşme'],
  ['live','Canlı yayın'], ['messages','Mesajlar'], ['social','Sosyal'],
  ['moments','Anlar'], ['gifts','Hediyeler'], ['wallet','Cüzdan'],
  ['coins','Coin'], ['vip','VIP'], ['svip','SVIP'], ['nobility','Soyluluk'],
  ['agencies','Ajans'], ['creators','Yayıncı'], ['tasks','Görevler'],
  ['events','Etkinlikler'], ['families','Aile'], ['referrals','Davet'],
  ['moderation','Moderasyon'], ['safety','Güvenlik'], ['notifications','Bildirimler'],
  ['settings','Ayarlar'], ['admin','Yönetim'], ['analytics','Analitik'],
  ['compliance','Uyumluluk'], ['localization','Dil ve bölge']
];
const operations = [
  ['view','Görüntüle'], ['create','Oluştur'], ['edit','Düzenle'],
  ['delete','Sil'], ['approve','Onayla'], ['manage','Yönet'],
  ['publish','Yayınla'], ['export','Dışa aktar'], ['configure','Yapılandır'],
  ['audit','Denetle']
];

const catalog = categories.flatMap(([group, groupLabel]) => operations.map(([operation, operationLabel]) => ({
  key: group + operation[0].toUpperCase() + operation.slice(1),
  group,
  groupLabel,
  label: groupLabel + ' · ' + operationLabel
})));

const permissionKeys = catalog.map(feature => feature.key);
const featureGroups = categories.map(([group, label]) => ({
  group,
  label,
  features: catalog.filter(feature => feature.group === group)
}));

module.exports = {categories, operations, catalog, permissionKeys, featureGroups};
