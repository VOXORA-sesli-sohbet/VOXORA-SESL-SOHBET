import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/app_theme.dart';
import '../config/nuvora_localization.dart';
import '../providers/app_state_provider.dart';
import '../widgets/nuvora_widgets.dart';

class PartyGamesScreen extends StatelessWidget {
  const PartyGamesScreen({super.key});
  static const games = [('Lucky Wheel', '🎡', 500), ('Dice Battle', '🎲', 200), ('RPS Duel', '✌️', 100), ('Egg Smash', '🥚', 1000)];
  @override
  Widget build(BuildContext context) {
    final state = context.watch<NuvoraState>();
    final t = NuvoraLocalization.of(context).text;
    return Scaffold(appBar: AppBar(title: Text(t('party_games')), centerTitle: true), body: SafeArea(child: ListView(padding: const EdgeInsets.all(16), children: [
      GlassPanel(borderColor: NuvoraColors.gold.withValues(alpha: .3), child: Row(children: [Text('Round ${state.round}/5', style: const TextStyle(color: NuvoraColors.goldLight, fontWeight: FontWeight.w700)), const Spacer(), const _Score(name: 'Luna', score: '1,200', avatar: '👩🏻'), const SizedBox(width: 12), const _Score(name: 'Leo', score: '850', avatar: '👨🏽'), const SizedBox(width: 12), const _Score(name: 'Dragon', score: '400', avatar: '🐉')])),
      const SizedBox(height: 16),
      GridView.builder(shrinkWrap: true, physics: const NeverScrollableScrollPhysics(), itemCount: games.length, gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, crossAxisSpacing: 11, mainAxisSpacing: 11, childAspectRatio: .83), itemBuilder: (context, index) {
        final game = games[index];
        return Container(padding: const EdgeInsets.all(13), decoration: BoxDecoration(gradient: const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [NuvoraColors.card2, NuvoraColors.card]), borderRadius: BorderRadius.circular(22), border: Border.all(color: (index == 0 ? NuvoraColors.gold : NuvoraColors.purple).withValues(alpha: .28))), child: Column(children: [Expanded(child: Center(child: Text(game.$2, style: const TextStyle(fontSize: 65, shadows: [Shadow(color: NuvoraColors.purple, blurRadius: 20)])))), Text(game.$1, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)), const SizedBox(height: 11), Row(children: [const Icon(Icons.monetization_on, color: NuvoraColors.gold, size: 16), const SizedBox(width: 4), Text('${game.$3}', style: const TextStyle(color: NuvoraColors.goldLight, fontWeight: FontWeight.w700)), const Spacer(), FilledButton(onPressed: () => _start(context, game.$1, game.$3), style: FilledButton.styleFrom(backgroundColor: NuvoraColors.gold, foregroundColor: NuvoraColors.black, padding: const EdgeInsets.symmetric(horizontal: 16)), child: const Text('Start', style: TextStyle(fontWeight: FontWeight.w800)))]), const SizedBox(height: 3)]));
      }),
      const SizedBox(height: 15),
      Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(gradient: const LinearGradient(colors: [NuvoraColors.purple, Color(0xFF3A1C58), Color(0xFF9B7722)]), borderRadius: BorderRadius.circular(18), boxShadow: [BoxShadow(color: NuvoraColors.purple.withValues(alpha: .2), blurRadius: 20)]), child: Row(children: [const Text('🏆', style: TextStyle(fontSize: 30)), const SizedBox(width: 10), Expanded(child: Text(state.lastWinner, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)))])),
      const SizedBox(height: 14), const Text('Entry fee is taken from the demo wallet. A simulated round result updates the family chat.', style: TextStyle(color: NuvoraColors.muted, fontSize: 11, height: 1.4)),
    ])));
  }

  void _start(BuildContext context, String game, int fee) {
    final state = context.read<NuvoraState>();
    if (!state.startGame(game, fee)) { ScaffoldMessenger.of(context).showSnackBar(const SnackBar(backgroundColor: NuvoraColors.red, content: Text('Not enough coins to start this game.'))); return; }
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$game finished · ${state.lastWinner}')));
  }
}

class _Score extends StatelessWidget {
  const _Score({required this.name, required this.score, required this.avatar});
  final String name, score, avatar;
  @override
  Widget build(BuildContext context) => Column(children: [Text(avatar, style: const TextStyle(fontSize: 22)), Text(score, style: const TextStyle(color: NuvoraColors.goldLight, fontWeight: FontWeight.w700, fontSize: 10)), Text(name, style: const TextStyle(color: NuvoraColors.muted, fontSize: 8))]);
}
