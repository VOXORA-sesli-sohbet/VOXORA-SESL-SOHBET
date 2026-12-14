import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';

import '../config/app_theme.dart';
import '../config/nuvora_localization.dart';
import '../providers/app_state_provider.dart';
import '../widgets/nuvora_widgets.dart';
import 'family_room_screen.dart';
import 'ranking_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  String category = 'Hot';
  final categories = const ['Hot', 'Music', 'Games', 'Dating', 'Family'];
  final rooms = const [
    ('Music Party', '1.2k', '34/50', '🎶', NuvoraColors.purple),
    ('VIP Lounge', '856', '12/20', '🎧', NuvoraColors.gold),
    ('Family Night', '2.4k', '45/50', '💗', NuvoraColors.purpleLight),
    ('Chill Zone', '512', '8/16', '⭐', NuvoraColors.goldLight),
    ('Late Night Talk', '945', '20/30', '🎙️', NuvoraColors.purple),
    ('Gaming Squad', '3.1k', '48/50', '🎮', NuvoraColors.purpleLight),
  ];

  @override
  Widget build(BuildContext context) {
    final l10n = NuvoraLocalization.of(context);
    return SafeArea(child: Stack(children: [
      CustomScrollView(slivers: [
        SliverPadding(padding: const EdgeInsets.fromLTRB(18, 10, 18, 100), sliver: SliverList(delegate: SliverChildListDelegate([
          Row(children: [Text('Nuvora', style: Theme.of(context).textTheme.headlineMedium?.copyWith(color: NuvoraColors.goldLight)), const Spacer(), _LanguageButton(), IconButton(onPressed: () => _showSimple(context, 'Search', 'Find a room, creator, or family.'), icon: const Icon(Icons.search)), Stack(children: [IconButton(onPressed: () => _showSimple(context, 'Notifications', 'Your family has 3 new updates.'), icon: const Icon(Icons.notifications_none)), const Positioned(right: 9, top: 9, child: CircleAvatar(radius: 4, backgroundColor: NuvoraColors.red))])]),
          const SizedBox(height: 12),
          Container(height: 190, padding: const EdgeInsets.all(20), decoration: BoxDecoration(borderRadius: BorderRadius.circular(25), gradient: const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF32185A), Color(0xFF130D2D), Color(0xFF171229)]), border: Border.all(color: NuvoraColors.purple.withValues(alpha: .42)), boxShadow: [BoxShadow(color: NuvoraColors.purple.withValues(alpha: .13), blurRadius: 24)]), child: Stack(children: [
            const Positioned(right: -7, bottom: -5, child: Icon(Icons.graphic_eq, size: 102, color: Color(0x338A2BE2))),
            Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(l10n.text('voice_family'), style: GoogleFonts.playfairDisplay(fontSize: 28, height: 1.08)), const Spacer(), SizedBox(height: 45, child: FilledButton.icon(onPressed: _quickMatch, icon: const Icon(Icons.bolt), label: Text(l10n.text('quick_match')), style: FilledButton.styleFrom(backgroundColor: NuvoraColors.purple, shape: const StadiumBorder(), elevation: 8, shadowColor: NuvoraColors.purpleLight))),]),
          ])),
          const SizedBox(height: 20),
          SizedBox(height: 38, child: ListView(scrollDirection: Axis.horizontal, children: categories.map((item) => Padding(padding: const EdgeInsetsDirectional.only(end: 19), child: InkWell(onTap: () => setState(() => category = item), child: Column(children: [Text(item, style: TextStyle(color: item == category ? NuvoraColors.goldLight : NuvoraColors.muted, fontWeight: item == category ? FontWeight.w700 : FontWeight.w500)), const SizedBox(height: 7), if (item == category) Container(width: 28, height: 2, decoration: BoxDecoration(color: NuvoraColors.gold, borderRadius: BorderRadius.circular(3)))])))).toList())),
          const SizedBox(height: 12),
          GridView.builder(shrinkWrap: true, physics: const NeverScrollableScrollPhysics(), itemCount: rooms.length, gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, crossAxisSpacing: 11, mainAxisSpacing: 11, childAspectRatio: 1.35), itemBuilder: (context, index) {
            final room = rooms[index];
            return _RoomPreviewCard(room: room, onTap: _openRoom);
          }),
          const SizedBox(height: 20),
          Row(children: [Expanded(child: Text(l10n.text('my_family'), style: Theme.of(context).textTheme.titleLarge)), TextButton(onPressed: () => _push(context, const RankingScreen()), child: const Text('Weekly ranking', style: TextStyle(color: NuvoraColors.gold)))]),
          GlassPanel(child: Row(children: [const NuvoraCrest(size: 48), const SizedBox(width: 12), const Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('Nuvora Elite', style: TextStyle(fontWeight: FontWeight.w700)), SizedBox(height: 4), Text('24 members · Family Lounge is live', style: TextStyle(color: NuvoraColors.muted, fontSize: 11))])), const Icon(Icons.arrow_forward_ios, size: 14, color: NuvoraColors.gold)])),
        ]))),
      ]),
      PositionedDirectional(end: 17, bottom: 18, child: FloatingActionButton(backgroundColor: NuvoraColors.purple, onPressed: _quickMatch, child: const Text('🎲', style: TextStyle(fontSize: 25)))),
    ]));
  }

  void _quickMatch() {
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Finding your family lounge…')));
    _openRoom();
  }
  void _openRoom() => _push(context, const FamilyRoomScreen());
}

class _LanguageButton extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final state = context.watch<NuvoraState>();
    return PopupMenuButton<NuvoraLanguage>(initialValue: state.language, onSelected: state.setLanguage, itemBuilder: (_) => NuvoraLanguage.values.map((item) => PopupMenuItem(value: item, child: Text('${item.flag}  ${item.code}'))).toList(), child: Container(padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6), decoration: BoxDecoration(color: NuvoraColors.card, borderRadius: BorderRadius.circular(16), border: Border.all(color: Colors.white12)), child: Text('${state.language.flag} ${state.language.code}', style: const TextStyle(fontSize: 11))));
  }
}

class _RoomPreviewCard extends StatelessWidget {
  const _RoomPreviewCard({required this.room, required this.onTap});
  final (String, String, String, String, Color) room;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => InkWell(onTap: onTap, borderRadius: BorderRadius.circular(18), child: Container(padding: const EdgeInsets.all(12), decoration: BoxDecoration(gradient: const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [NuvoraColors.card2, NuvoraColors.card]), borderRadius: BorderRadius.circular(18), border: Border.all(color: room.$5.withValues(alpha: .19))), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
    Row(children: [
      _MiniHex(text: room.$4), Transform.translate(offset: const Offset(-7, 0), child: const NuvoraAvatar(name: 'A', size: 28, color: NuvoraColors.gold)), Transform.translate(offset: const Offset(-14, 0), child: const NuvoraAvatar(name: 'M', size: 28, color: NuvoraColors.purpleLight)),
      const Spacer(), Container(padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 4), decoration: BoxDecoration(color: room.$5, borderRadius: BorderRadius.circular(10)), child: const Text('LIVE', style: TextStyle(fontSize: 8, fontWeight: FontWeight.w900, color: Colors.white))),
    ]),
    const Spacer(), Text(room.$1, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
    const SizedBox(height: 7), Row(children: [const Icon(Icons.circle, color: NuvoraColors.red, size: 7), const SizedBox(width: 5), Text(room.$2, style: const TextStyle(color: NuvoraColors.muted, fontSize: 10)), const Spacer(), Text(room.$3, style: const TextStyle(color: NuvoraColors.silver, fontSize: 10))]),
  ])));
}

class _MiniHex extends StatelessWidget {
  const _MiniHex({required this.text});
  final String text;
  @override
  Widget build(BuildContext context) => ClipPath(clipper: _SmallHexClipper(), child: Container(width: 31, height: 34, color: NuvoraColors.purple.withValues(alpha: .28), child: Center(child: Text(text, style: const TextStyle(fontSize: 17)))));
}
class _SmallHexClipper extends CustomClipper<Path> {
  @override Path getClip(Size s) => Path()..moveTo(s.width/2,0)..lineTo(s.width, s.height*.25)..lineTo(s.width,s.height*.75)..lineTo(s.width/2,s.height)..lineTo(0,s.height*.75)..lineTo(0,s.height*.25)..close();
  @override bool shouldReclip(covariant CustomClipper<Path> oldClipper) => false;
}

void _push(BuildContext context, Widget screen) => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => screen));
void _showSimple(BuildContext context, String title, String body) => showDialog<void>(context: context, builder: (ctx) => AlertDialog(backgroundColor: NuvoraColors.card2, title: Text(title), content: Text(body), actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('OK'))]));
