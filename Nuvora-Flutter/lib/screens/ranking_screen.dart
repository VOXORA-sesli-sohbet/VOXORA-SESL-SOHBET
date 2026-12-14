import 'package:flutter/material.dart';

import '../config/app_theme.dart';
import '../widgets/nuvora_widgets.dart';

class RankingScreen extends StatefulWidget {
  const RankingScreen({super.key});
  @override
  State<RankingScreen> createState() => _RankingScreenState();
}
class _RankingScreenState extends State<RankingScreen> {
  int tab = 0;
  final tabs = const ['Hosts', 'Whales', 'Families'];
  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Weekly Ranking'), centerTitle: true), body: SafeArea(child: ListView(padding: const EdgeInsets.all(16), children: [
    Row(children: List.generate(3, (i) => Expanded(child: Padding(padding: const EdgeInsets.symmetric(horizontal: 4), child: ChoiceChip(label: Center(child: Text(tabs[i])), selected: tab == i, onSelected: (_) => setState(() => tab = i), selectedColor: NuvoraColors.purple.withValues(alpha: .6)))))),
    const SizedBox(height: 22),
    SizedBox(height: 192, child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
      Expanded(child: _Podium(rank: 2, name: _person(1), score: '82,400', height: 112, color: NuvoraColors.silver)),
      Expanded(child: _Podium(rank: 1, name: _person(0), score: '98,120', height: 151, color: NuvoraColors.goldLight)),
      Expanded(child: _Podium(rank: 3, name: _person(2), score: '70,600', height: 92, color: const Color(0xFFB9784C))),
    ])), const SizedBox(height: 20),
    ...List.generate(10, (i) => ListTile(leading: SizedBox(width: 31, child: Center(child: Text('${i+4}', style: const TextStyle(color: NuvoraColors.muted, fontWeight: FontWeight.w700)))), title: Text(_person(i+3), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)), subtitle: Text(tab == 2 ? 'Nuvora family' : 'VIP Host · Nuvora Elite', style: const TextStyle(color: NuvoraColors.muted, fontSize: 10)), trailing: Text('${(42600 - i * 2310).toString()} coins', style: const TextStyle(color: NuvoraColors.goldLight, fontWeight: FontWeight.w700, fontSize: 11)))),
  ])));
  String _person(int index) => (tab == 2 ? ['Nuvora Elite', 'Golden Circle', 'Moon House', 'Sora Family', 'Lion Hearts', 'Star House', 'Velvet Club', 'Night Owls', 'Royal Voices', 'Purple Crown', 'Nova Club'] : ['Luna', 'Aria', 'Leo', 'Mia', 'Kael', 'Zoe', 'Alex', 'Chloe', 'Mert', 'Selin', 'Dragon'])[index.clamp(0, 10).toInt()];
}

class _Podium extends StatelessWidget { const _Podium({required this.rank, required this.name, required this.score, required this.height, required this.color}); final int rank; final String name, score; final double height; final Color color; @override Widget build(BuildContext context) => Column(mainAxisAlignment: MainAxisAlignment.end, children: [if (rank == 1) const Icon(Icons.workspace_premium, color: NuvoraColors.goldLight, size: 23), NuvoraAvatar(name: name, size: rank == 1 ? 59 : 49, color: color), const SizedBox(height: 5), Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: color)), Text(score, style: const TextStyle(color: NuvoraColors.muted, fontSize: 9)), const SizedBox(height: 5), Container(height: height, alignment: Alignment.topCenter, padding: const EdgeInsets.only(top: 8), decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [color.withValues(alpha: .42), color.withValues(alpha: .06)]), borderRadius: const BorderRadius.vertical(top: Radius.circular(13))), child: Text('$rank', style: TextStyle(color: color, fontSize: 25, fontWeight: FontWeight.w900)))]); }
