import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/app_theme.dart';
import '../config/nuvora_localization.dart';
import '../providers/app_state_provider.dart';

class LoginScreen extends StatelessWidget {
  const LoginScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final language = context.watch<NuvoraState>().language;
    final t = NuvoraLocalization.of(context).text;
    return Scaffold(body: Stack(children: [
      const Positioned(top: -110, right: -120, child: _GlowBlob(color: NuvoraColors.purple)),
      const Positioned(bottom: 170, left: -160, child: _GlowBlob(color: NuvoraColors.gold)),
      SafeArea(child: Padding(padding: const EdgeInsets.fromLTRB(26, 20, 26, 20), child: Column(children: [
        const Spacer(flex: 2),
        Container(width: 300, height: 180, decoration: BoxDecoration(border: Border.all(color: NuvoraColors.gold.withValues(alpha: .55), width: 1.3), borderRadius: BorderRadius.circular(28), boxShadow: [BoxShadow(color: NuvoraColors.gold.withValues(alpha: .14), blurRadius: 38)]), child: Stack(alignment: Alignment.center, children: [
          const Positioned(top: -12, child: Icon(Icons.auto_awesome, color: NuvoraColors.goldLight, size: 27)),
          Column(mainAxisAlignment: MainAxisAlignment.center, children: [Text('NUVORA', style: Theme.of(context).textTheme.headlineLarge?.copyWith(color: NuvoraColors.goldLight, letterSpacing: 6)), const SizedBox(height: 7), const Text('Your Voice Family', style: TextStyle(letterSpacing: 2.2, color: Colors.white70))]),
        ])),
        const SizedBox(height: 34),
        SizedBox(width: double.infinity, height: 58, child: FilledButton.icon(
          onPressed: context.read<NuvoraState>().signInDemo,
          icon: const Text('G', style: TextStyle(color: Color(0xFF4285F4), fontSize: 22, fontWeight: FontWeight.w900)),
          label: Text(t('sign_google'), style: const TextStyle(fontWeight: FontWeight.w700)),
          style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: NuvoraColors.black, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(17))),
        )),
        TextButton(onPressed: context.read<NuvoraState>().signInDemo, child: Text(t('guest'), style: const TextStyle(color: Colors.white70, fontSize: 15))),
        const Spacer(flex: 2),
        Row(mainAxisAlignment: MainAxisAlignment.center, children: NuvoraLanguage.values.map((item) => Padding(padding: const EdgeInsets.symmetric(horizontal: 8), child: InkWell(onTap: () => context.read<NuvoraState>().setLanguage(item), child: AnimatedContainer(duration: const Duration(milliseconds: 180), padding: const EdgeInsets.all(8), decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: language == item ? NuvoraColors.gold : Colors.transparent, width: 1.4), boxShadow: language == item ? [BoxShadow(color: NuvoraColors.gold.withValues(alpha: .3), blurRadius: 13)] : []), child: Text(item.flag, style: const TextStyle(fontSize: 24)))))).toList()),
        const SizedBox(height: 18),
        Text(language == NuvoraLanguage.tr ? 'Demo girişi yerel simülasyondur. Gerçek Google OAuth için Firebase yapılandırması gerekir.' : 'Demo sign-in is simulated locally. Configure Firebase to enable Google OAuth.', textAlign: TextAlign.center, style: const TextStyle(color: NuvoraColors.muted, fontSize: 10, height: 1.5)),
      ]))),
    ]));
  }
}

class _GlowBlob extends StatelessWidget {
  const _GlowBlob({required this.color});
  final Color color;
  @override
  Widget build(BuildContext context) => Container(width: 340, height: 340, decoration: BoxDecoration(shape: BoxShape.circle, boxShadow: [BoxShadow(color: color.withValues(alpha: .14), blurRadius: 110, spreadRadius: 24)]));
}
