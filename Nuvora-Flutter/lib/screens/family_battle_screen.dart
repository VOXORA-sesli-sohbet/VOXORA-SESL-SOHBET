import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/app_theme.dart';
import '../providers/app_state_provider.dart';
import '../widgets/nuvora_widgets.dart';

class FamilyBattleScreen extends StatefulWidget {
  const FamilyBattleScreen({super.key});
  @override
  State<FamilyBattleScreen> createState() => _FamilyBattleScreenState();
}
class _FamilyBattleScreenState extends State<FamilyBattleScreen> {
  Timer? timer;
  int seconds = 120;
  int scoreA = 5240;
  int scoreB = 4810;
  bool finished = false;
  String flyingGift = '';
  @override
  void initState() { super.initState(); timer = Timer.periodic(const Duration(seconds: 1), (_) { if (seconds > 0) setState(() => seconds--); else _finish(); }); }
  @override
  void dispose() { timer?.cancel(); super.dispose(); }
  @override
  Widget build(BuildContext context) {
    return Scaffold(appBar: AppBar(title: const Text('Family Battle · PK'), centerTitle: true), body: SafeArea(child: Stack(children: [
      Column(children: [
        Expanded(child: Row(children: [
          Expanded(child: _BattleSide(name: 'Nuvora Lions', subtitle: 'Family A', score: scoreA, color: NuvoraColors.gold, icon: Icons.pets)),
          Expanded(child: _BattleSide(name: 'Moon House', subtitle: 'Family B', score: scoreB, color: NuvoraColors.purpleLight, icon: Icons.nightlight_round)),
        ])),
        Container(padding: const EdgeInsets.all(17), decoration: const BoxDecoration(color: NuvoraColors.card, borderRadius: BorderRadius.vertical(top: Radius.circular(25))), child: Column(children: [
          Row(children: [const Text('FAMILY BATTLE', style: TextStyle(color: NuvoraColors.muted, letterSpacing: 2, fontSize: 10)), const Spacer(), Text(_clock(seconds), style: const TextStyle(color: NuvoraColors.goldLight, fontSize: 22, fontWeight: FontWeight.w900))]),
          const SizedBox(height: 11), ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(height: 13, child: Row(children: [Expanded(flex: scoreA, child: Container(color: NuvoraColors.gold)), Expanded(flex: scoreB, child: Container(color: NuvoraColors.purple))]))),
          const SizedBox(height: 8), Row(children: [Text('$scoreA pts', style: const TextStyle(color: NuvoraColors.goldLight, fontWeight: FontWeight.w700)), const Spacer(), Text('$scoreB pts', style: const TextStyle(color: NuvoraColors.purpleLight, fontWeight: FontWeight.w700))]),
          const SizedBox(height: 14), Row(children: [Expanded(child: OutlinedButton.icon(onPressed: () => _gift(0), icon: const Text('👑'), label: const Text('Support A'))), const SizedBox(width: 9), Expanded(child: OutlinedButton.icon(onPressed: () => _gift(1), icon: const Text('🚀'), label: const Text('Support B')))]),
        ])),
      ]),
      if (flyingGift.isNotEmpty) Positioned.fill(child: IgnorePointer(child: Center(child: AnimatedContainer(duration: const Duration(milliseconds: 500), child: Text(flyingGift, style: const TextStyle(fontSize: 60, shadows: [Shadow(color: NuvoraColors.gold, blurRadius: 26)])))))),
      if (finished) Positioned.fill(child: Container(color: Colors.black.withValues(alpha: .72), child: Center(child: Column(mainAxisSize: MainAxisSize.min, children: [const Text('🏆', style: TextStyle(fontSize: 80)), Text(scoreA >= scoreB ? 'Nuvora Lions win!' : 'Moon House wins!', style: Theme.of(context).textTheme.headlineMedium?.copyWith(color: NuvoraColors.goldLight)), const SizedBox(height: 14), FilledButton(onPressed: () => Navigator.pop(context), child: const Text('Return to room'))])))),
    ])));
  }
  void _gift(int side) {
    final state = context.read<NuvoraState>();
    const price = 500;
    if (!state.withdraw(price)) { ScaffoldMessenger.of(context).showSnackBar(const SnackBar(backgroundColor: NuvoraColors.red, content: Text('Not enough coins.'))); return; }
    state.recordContribution(price ~/ 100);
    setState(() { if (side == 0) { scoreA += price; } else { scoreB += price; } flyingGift = side == 0 ? '👑' : '🚀'; });
    Future.delayed(const Duration(milliseconds: 850), () { if (mounted) setState(() => flyingGift = ''); });
  }
  void _finish() { if (!mounted) return; timer?.cancel(); setState(() => finished = true); }
}

class _BattleSide extends StatelessWidget {
  const _BattleSide({required this.name, required this.subtitle, required this.score, required this.color, required this.icon});
  final String name, subtitle; final int score; final Color color; final IconData icon;
  @override
  Widget build(BuildContext context) => Container(margin: const EdgeInsets.all(7), decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [color.withValues(alpha: .28), NuvoraColors.card, NuvoraColors.black]), borderRadius: BorderRadius.circular(19), border: Border.all(color: color.withValues(alpha: .5))), child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [Icon(icon, color: color, size: 39), const SizedBox(height: 9), Text(subtitle, style: const TextStyle(color: NuvoraColors.muted, fontSize: 10)), const SizedBox(height: 4), Text(name, textAlign: TextAlign.center, style: TextStyle(color: color, fontWeight: FontWeight.w800, fontSize: 13)), const SizedBox(height: 18), const NuvoraAvatar(name: 'Host', size: 57, color: NuvoraColors.gold), const SizedBox(height: 7), const Text('Host', style: TextStyle(fontSize: 11)), const SizedBox(height: 12), Row(mainAxisAlignment: MainAxisAlignment.center, children: [const Text('🎁'), const SizedBox(width: 5), Text('$score', style: TextStyle(color: color, fontWeight: FontWeight.w900, fontSize: 18))])]));
}
String _clock(int s) => '${(s ~/ 60).toString().padLeft(2, '0')}:${(s % 60).toString().padLeft(2, '0')}';
