import 'package:flutter/material.dart';

import '../config/app_theme.dart';
import '../widgets/nuvora_widgets.dart';
import 'family_room_screen.dart';
import 'gift_sheet_screen.dart';

class VoiceReelsScreen extends StatefulWidget {
  const VoiceReelsScreen({super.key});
  @override
  State<VoiceReelsScreen> createState() => _VoiceReelsScreenState();
}
class _VoiceReelsScreenState extends State<VoiceReelsScreen> {
  final page = PageController();
  int current = 0;
  final liked = <int>{};
  final creators = const [
    ('Aria', 'Late night with my family ✨', 'Nuvora Elite', '🎙️', '128K'),
    ('Luna', 'A little music for your night', 'Moon House', '🎵', '82K'),
    ('Leo', 'Who is ready for the family battle?', 'Nuvora Elite', '⚡', '54K'),
  ];
  @override
  void dispose() { page.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => Scaffold(backgroundColor: Colors.black, body: SafeArea(child: Stack(children: [
    PageView.builder(controller: page, scrollDirection: Axis.vertical, itemCount: creators.length, onPageChanged: (value) => setState(() => current = value), itemBuilder: (context, index) => _reel(index)),
    PositionedDirectional(start: 12, top: 8, child: IconButton(onPressed: () => Navigator.pop(context), icon: const Icon(Icons.close, color: Colors.white))),
    PositionedDirectional(end: 12, top: 8, child: Text('${current + 1} / ${creators.length}', style: const TextStyle(color: Colors.white70))),
  ])));

  Widget _reel(int index) {
    final creator = creators[index];
    final isLiked = liked.contains(index);
    return Stack(fit: StackFit.expand, children: [
      Container(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [const Color(0xFF24163D), const Color(0xFF09090F), index == 1 ? const Color(0xFF553717) : const Color(0xFF1A0D2F)])), child: Center(child: Column(mainAxisSize: MainAxisSize.min, children: [Text(creator.$4, style: const TextStyle(fontSize: 135, shadows: [Shadow(color: NuvoraColors.purple, blurRadius: 40)])), const SizedBox(height: 12), const Text('VIDEO PREVIEW', style: TextStyle(letterSpacing: 4, color: Colors.white54, fontSize: 10)), const SizedBox(height: 6), const Text('Connect video source to play creator clips', style: TextStyle(color: Colors.white38, fontSize: 10))]))),
      Positioned.fill(child: DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Colors.black.withValues(alpha: .1), Colors.transparent, Colors.black.withValues(alpha: .78)])))),
      PositionedDirectional(end: 12, bottom: 95, child: Column(children: [
        _ActionButton(icon: isLiked ? Icons.favorite : Icons.favorite_border, color: isLiked ? NuvoraColors.red : Colors.white, count: isLiked ? '128.1K' : creator.$5, onTap: () => setState(() => isLiked ? liked.remove(index) : liked.add(index))),
        const SizedBox(height: 17), _ActionButton(icon: Icons.mode_comment_outlined, count: '2,408', onTap: () => _comments(context)),
        const SizedBox(height: 17), InkWell(onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const FamilyRoomScreen())), child: Container(width: 58, height: 58, decoration: BoxDecoration(shape: BoxShape.circle, color: NuvoraColors.purple, boxShadow: [BoxShadow(color: NuvoraColors.purple.withValues(alpha: .8), blurRadius: 18)]), child: const Icon(Icons.headphones, color: Colors.white))),
        const SizedBox(height: 4), const Text('Join Room', style: TextStyle(fontSize: 9, fontWeight: FontWeight.w700)),
        const SizedBox(height: 15), _ActionButton(icon: Icons.card_giftcard, color: NuvoraColors.goldLight, count: 'Gift', onTap: () => showGiftSheet(context)),
        const SizedBox(height: 15), _ActionButton(icon: Icons.share_outlined, count: 'Share', onTap: () => ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Reel link copied.')))),
      ])),
      PositionedDirectional(start: 16, end: 94, bottom: 24, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [NuvoraAvatar(name: creator.$1, size: 39, color: NuvoraColors.purpleLight), const SizedBox(width: 9), Text(creator.$1, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)), const SizedBox(width: 6), const _VipChip(), const SizedBox(width: 7), const Icon(Icons.shield, color: NuvoraColors.gold, size: 17), const SizedBox(width: 5), Text(creator.$3, style: const TextStyle(color: NuvoraColors.goldLight, fontSize: 10))]),
        const SizedBox(height: 10), Text(creator.$2, style: const TextStyle(fontSize: 13)), const SizedBox(height: 8), const Row(children: [Icon(Icons.graphic_eq, color: NuvoraColors.purpleLight, size: 18), SizedBox(width: 5), Text('Original audio · Nuvora family', style: TextStyle(color: Colors.white70, fontSize: 10))]),
      ])),
    ]);
  }
  void _comments(BuildContext context) => showModalBottomSheet<void>(context: context, backgroundColor: NuvoraColors.card, builder: (_) => const SafeArea(child: Padding(padding: EdgeInsets.all(22), child: Column(mainAxisSize: MainAxisSize.min, children: [Text('Comments', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 17)), SizedBox(height: 18), Text('Luna: Love this family ✨'), SizedBox(height: 12), Text('Leo: Join us in the lounge!'), SizedBox(height: 20), TextField(decoration: InputDecoration(hintText: 'Add a comment…'))]))));
}

class _VipChip extends StatelessWidget { const _VipChip(); @override Widget build(BuildContext context) => Container(padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3), decoration: BoxDecoration(color: NuvoraColors.gold, borderRadius: BorderRadius.circular(5)), child: const Text('VIP 5', style: TextStyle(color: NuvoraColors.black, fontWeight: FontWeight.w900, fontSize: 8))); }
class _ActionButton extends StatelessWidget { const _ActionButton({required this.icon, required this.count, required this.onTap, this.color = Colors.white}); final IconData icon; final String count; final VoidCallback onTap; final Color color; @override Widget build(BuildContext context) => InkWell(onTap: onTap, child: Column(children: [Icon(icon, color: color, size: 31, shadows: const [Shadow(color: NuvoraColors.purple, blurRadius: 10)]), const SizedBox(height: 3), Text(count, style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w600))])); }
