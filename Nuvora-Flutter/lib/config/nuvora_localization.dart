import 'package:flutter/material.dart';
import 'package:intl/intl.dart' as intl;

enum NuvoraLanguage { tr, en, ar, az }

extension NuvoraLanguageInfo on NuvoraLanguage {
  String get code => name.toUpperCase();
  String get flag => switch (this) { NuvoraLanguage.tr => '🇹🇷', NuvoraLanguage.en => '🇬🇧', NuvoraLanguage.ar => '🇸🇦', NuvoraLanguage.az => '🇦🇿' };
  TextDirection get direction => this == NuvoraLanguage.ar ? TextDirection.rtl : TextDirection.ltr;
}

class NuvoraLocalization {
  const NuvoraLocalization(this.language);
  final NuvoraLanguage language;

  static const Map<String, Map<NuvoraLanguage, String>> _words = {
    'home': {NuvoraLanguage.tr: 'Ana Sayfa', NuvoraLanguage.en: 'Home', NuvoraLanguage.ar: 'الرئيسية', NuvoraLanguage.az: 'Ana səhifə'},
    'discover': {NuvoraLanguage.tr: 'Keşfet', NuvoraLanguage.en: 'Discover', NuvoraLanguage.ar: 'اكتشف', NuvoraLanguage.az: 'Kəşf et'},
    'live': {NuvoraLanguage.tr: 'Canlı', NuvoraLanguage.en: 'Live', NuvoraLanguage.ar: 'مباشر', NuvoraLanguage.az: 'Canlı'},
    'messages': {NuvoraLanguage.tr: 'Mesajlar', NuvoraLanguage.en: 'Messages', NuvoraLanguage.ar: 'الرسائل', NuvoraLanguage.az: 'Mesajlar'},
    'me': {NuvoraLanguage.tr: 'Ben', NuvoraLanguage.en: 'Me', NuvoraLanguage.ar: 'أنا', NuvoraLanguage.az: 'Mən'},
    'family_lounge': {NuvoraLanguage.tr: 'Aile Salonu', NuvoraLanguage.en: 'Family Lounge', NuvoraLanguage.ar: 'صالة العائلة', NuvoraLanguage.az: 'Ailə salonu'},
    'quick_match': {NuvoraLanguage.tr: 'Hızlı Eşleş', NuvoraLanguage.en: 'Quick Match', NuvoraLanguage.ar: 'مطابقة سريعة', NuvoraLanguage.az: 'Sürətli uyğunlaşma'},
    'voice_family': {NuvoraLanguage.tr: 'Sesli aileni bul', NuvoraLanguage.en: 'Find your voice family', NuvoraLanguage.ar: 'اعثر على عائلتك الصوتية', NuvoraLanguage.az: 'Səsli ailəni tap'},
    'my_family': {NuvoraLanguage.tr: 'Ailem', NuvoraLanguage.en: 'My Family', NuvoraLanguage.ar: 'عائلتي', NuvoraLanguage.az: 'Ailəm'},
    'weekly_contribution': {NuvoraLanguage.tr: 'Haftalık Katkı', NuvoraLanguage.en: 'Weekly Contribution', NuvoraLanguage.ar: 'المساهمة الأسبوعية', NuvoraLanguage.az: 'Həftəlik töhfə'},
    'send_gift': {NuvoraLanguage.tr: 'Hediye Gönder', NuvoraLanguage.en: 'Send Gift', NuvoraLanguage.ar: 'إرسال هدية', NuvoraLanguage.az: 'Hədiyyə göndər'},
    'agency_center': {NuvoraLanguage.tr: 'Ajans Merkezi', NuvoraLanguage.en: 'Agency Center', NuvoraLanguage.ar: 'مركز الوكالة', NuvoraLanguage.az: 'Agentlik mərkəzi'},
    'party_games': {NuvoraLanguage.tr: 'Aile Oyunları', NuvoraLanguage.en: 'Party Games', NuvoraLanguage.ar: 'ألعاب العائلة', NuvoraLanguage.az: 'Ailə oyunları'},
    'sign_google': {NuvoraLanguage.tr: 'Google ile devam et', NuvoraLanguage.en: 'Sign in with Google', NuvoraLanguage.ar: 'المتابعة باستخدام Google', NuvoraLanguage.az: 'Google ilə davam et'},
    'guest': {NuvoraLanguage.tr: 'Misafir olarak devam et', NuvoraLanguage.en: 'Continue as Guest', NuvoraLanguage.ar: 'المتابعة كضيف', NuvoraLanguage.az: 'Qonaq kimi davam et'},
    'say_something': {NuvoraLanguage.tr: 'Bir şeyler yaz…', NuvoraLanguage.en: 'Say something…', NuvoraLanguage.ar: 'اكتب شيئاً…', NuvoraLanguage.az: 'Nəsə yaz…'},
    'send_now': {NuvoraLanguage.tr: 'Şimdi Gönder', NuvoraLanguage.en: 'Send Now', NuvoraLanguage.ar: 'أرسل الآن', NuvoraLanguage.az: 'İndi göndər'},
    'collection': {NuvoraLanguage.tr: 'Koleksiyon Vitrini', NuvoraLanguage.en: 'Collection Showcase', NuvoraLanguage.ar: 'عرض المجموعة', NuvoraLanguage.az: 'Kolleksiya vitrini'},
    'hosts': {NuvoraLanguage.tr: 'Yayıncılar', NuvoraLanguage.en: 'Hosts', NuvoraLanguage.ar: 'المضيفون', NuvoraLanguage.az: 'Aparıcılar'},
    'equip': {NuvoraLanguage.tr: 'Kuşan', NuvoraLanguage.en: 'Equip', NuvoraLanguage.ar: 'تجهيز', NuvoraLanguage.az: 'Təchiz et'},
  };

  String text(String key) => _words[key]?[language] ?? _words[key]?[NuvoraLanguage.tr] ?? key;
  String formatNumber(num value) => intl.NumberFormat.decimalPattern(language.name).format(value);
  static NuvoraLocalization of(BuildContext context) => Localizations.of<NuvoraLocalization>(context, NuvoraLocalization) ?? const NuvoraLocalization(NuvoraLanguage.tr);
}

class NuvoraLocalizationDelegate extends LocalizationsDelegate<NuvoraLocalization> {
  const NuvoraLocalizationDelegate();
  @override
  bool isSupported(Locale locale) => const ['tr', 'en', 'ar', 'az'].contains(locale.languageCode);
  @override
  Future<NuvoraLocalization> load(Locale locale) async {
    final language = NuvoraLanguage.values.firstWhere((item) => item.name == locale.languageCode, orElse: () => NuvoraLanguage.tr);
    return NuvoraLocalization(language);
  }
  @override
  bool shouldReload(NuvoraLocalizationDelegate old) => false;
}
