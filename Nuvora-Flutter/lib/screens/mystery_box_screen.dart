import 'dart:math';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/app_theme.dart';
import '../providers/app_state_provider.dart';

class MysteryBoxScreen extends StatefulWidget {
  const MysteryBoxScreen({super.key});
  @override
  State<MysteryBoxScreen> createState() => _MysteryBoxScreenState();
}
class _MysteryBoxScreenState extends State<MysteryBoxScreen> with SingleTickerProviderStateMixin {
  late final AnimationController spin = AnimationController(vsync: this, duration: const Duration(milliseconds: 950));
  bool opening = false;
  String reward = '';
  Color rarityColor = NuvoraColors.gold;
  @override
  void dispose() { spin.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Mystery Box'), centerTitle: true), body: SafeArea(child: Stack(children: [
    Center(child: Padding(padding: const EdgeInsets.all(24), child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
      const Text('FAMILY TREASURE', style: TextStyle(color: NuvoraColors.goldLight, letterSpacing: 3, fontSize: 11)), const SizedBox(height: 14),
      AnimatedBuilder(animation: spin, builder: (_, __) => Transform.rotate(angle: spin.value * .25, child: AnimatedScale(scale: opening ? 1.13 : 1, duration: const Duration(milliseconds: 250), child: Container(width: 215, height: 215, decoration: BoxDecoration(shape: BoxShape.circle, gradient: RadialGradient(colors: [NuvoraColors.gold.withValues(alpha: .2), Colors.transparent]), boxShadow: [BoxShadow(color: opening ? NuvoraColors.gold.withValues(alpha: .5) : NuvoraColors.purple.withValues(alpha: .3), blurRadius: 55)]), child: const Center(child: Text('🎁', style: TextStyle(fontSize: 118, shadows: [Shadow(color: NuvoraColors.gold, blurRadius: 22)]))))))),
      const SizedBox(height: 24), const Text('Open a family treasure', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700)), const SizedBox(height: 7), const Text('Rewards are demo-only and do not represent real value.', textAlign: TextAlign.center, style: TextStyle(color: NuvoraColors.muted, fontSize: 11)),
      const SizedBox(height: 25), Row(children: [Expanded(child: FilledButton(onPressed: opening ? null : () => _open(1), style: FilledButton.styleFrom(backgroundColor: NuvoraColors.gold, foregroundColor: NuvoraColors.black), child: const Text('Open x1 · 1,000'))), const SizedBox(width: 10), Expanded(child: FilledButton(onPressed: opening ? null : () => _open(10), style: FilledButton.styleFrom(backgroundColor: NuvoraColors.purple), child: const Text('Open x10 · 10,000')))]),
      const SizedBox(height: 20), if (reward.isNotEmpty) Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: rarityColor.withValues(alpha: .14), borderRadius: BorderRadius.circular(16), border: Border.all(color: rarityColor)), child: Text(reward, textAlign: TextAlign.center, style: TextStyle(color: rarityColor, fontWeight: FontWeight.w800))),
    ]))),
    if (opening) Positioned.fill(child: IgnorePointer(child: AnimatedOpacity(opacity: opening ? 1 : 0, duration: const Duration(milliseconds: 300), child: const Center(child: Text('✨', style: TextStyle(fontSize: 100, shadows: [Shadow(color: NuvoraColors.goldLight, blurRadius: 45)])))))),
  ])));

  Future<void> _open(int count) async {
    final state = context.read<NuvoraState>();
    if (!state.withdraw(1000 * count)) { ScaffoldMessenger.of(context).showSnackBar(const SnackBar(backgroundColor: NuvoraColors.red, content: Text('Not enough coins for this box.'))); return; }
    setState(() { opening = true; reward = ''; });
    await spin.forward(from: 0);
    final roll = Random().nextInt(100);
    final rarity = roll > 96 ? 'MYTHIC · Golden Dragon' : roll > 72 ? 'LEGENDARY · Neon Racer' : roll > 35 ? 'EPIC · Star Piercer' : 'RARE · Family Crown';
    final coinReward = count == 10 ? 1800 + Random().nextInt(8200) : 100 + Random().nextInt(900);
    state.awardCoins(coinReward);
    state.addFamilyXp(180 * count);
    setState(() { opening = false; reward = '$rarity\n+$coinReward bonus coins'; rarityColor = rarity.startsWith('MYTHIC') ? NuvoraColors.red : rarity.startsWith('LEGENDARY') ? NuvoraColors.goldLight : NuvoraColors.purpleLight; });
  }
}
