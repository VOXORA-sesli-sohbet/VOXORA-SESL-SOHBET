import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/app_theme.dart';
import '../providers/app_state_provider.dart';
import '../widgets/nuvora_widgets.dart';
import 'family_room_screen.dart';

class MessagesScreen extends StatelessWidget {
  const MessagesScreen({super.key});
  @override
  Widget build(BuildContext context) => SafeArea(child: ListView(padding: const EdgeInsets.fromLTRB(18, 17, 18, 26), children: [
    Row(children: [Text('Messages', style: Theme.of(context).textTheme.headlineMedium), const Spacer(), IconButton(onPressed: () {}, icon: const Icon(Icons.edit_square, color: NuvoraColors.gold))]),
    const SizedBox(height: 12),
    InkWell(onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const FamilyRoomScreen())), child: GlassPanel(borderColor: NuvoraColors.purple.withValues(alpha: .5), child: Row(children: [const Icon(Icons.bolt, color: NuvoraColors.gold), const SizedBox(width: 12), const Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('Quick Match', style: TextStyle(fontWeight: FontWeight.w700)), SizedBox(height: 4), Text('Meet a new voice friend', style: TextStyle(color: NuvoraColors.muted, fontSize: 11))])), FilledButton(onPressed: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const FamilyRoomScreen())), style: FilledButton.styleFrom(backgroundColor: NuvoraColors.purple), child: const Text('Start'))]))),
    const SizedBox(height: 22), const Text('CHATS', style: TextStyle(fontSize: 10, letterSpacing: 2, color: NuvoraColors.muted)), const SizedBox(height: 8),
    ...[
      ('Aria', 'Kael sent a Golden Crown 👑', 'now', NuvoraColors.gold),
      ('Nuvora Elite', 'Luna: Family Lounge is open!', '4m', NuvoraColors.purpleLight),
      ('Leo', 'Thanks for the game last night', '1h', NuvoraColors.green),
      ('Mia', 'See you at the lounge ✨', 'Yesterday', NuvoraColors.goldLight),
    ].map((item) => ListTile(contentPadding: const EdgeInsets.symmetric(vertical: 5), leading: NuvoraAvatar(name: item.$1, size: 48, color: item.$4), title: Row(children: [Expanded(child: Text(item.$1, style: const TextStyle(fontWeight: FontWeight.w700))), Text(item.$3, style: const TextStyle(color: NuvoraColors.muted, fontSize: 10))]), subtitle: Padding(padding: const EdgeInsets.only(top: 4), child: Text(item.$2, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: NuvoraColors.muted, fontSize: 12))))),
    const SizedBox(height: 20), Text('Room activity', style: Theme.of(context).textTheme.titleLarge), const SizedBox(height: 8),
    ...context.watch<NuvoraState>().messages.reversed.take(4).map((m) => Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: Text('${m.sender}: ${m.text}', style: TextStyle(color: m.isGift ? NuvoraColors.goldLight : NuvoraColors.silver, fontSize: 12)))),
  ]));
}
