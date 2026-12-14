import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/app_theme.dart';
import '../config/nuvora_localization.dart';
import '../controllers/family_room_controller.dart';
import '../models/family_member_model.dart';
import '../providers/app_state_provider.dart';
import '../widgets/contribution_charts.dart';
import '../widgets/nuvora_widgets.dart';
import 'gift_sheet_screen.dart';
import 'party_games_screen.dart';

class FamilyRoomScreen extends StatefulWidget {
  const FamilyRoomScreen({super.key});
  @override
  State<FamilyRoomScreen> createState() => _FamilyRoomScreenState();
}

class _FamilyRoomScreenState extends State<FamilyRoomScreen> {
  final message = TextEditingController();
  FamilyRoomController? controller;
  bool joined = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!joined) {
      joined = true;
      controller = FamilyRoomController(context.read<NuvoraState>())..join();
    }
  }

  @override
  void dispose() { message.dispose(); controller?.leave(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<NuvoraState>();
    final l10n = NuvoraLocalization.of(context);
    return Scaffold(body: SafeArea(child: Padding(padding: const EdgeInsets.fromLTRB(12, 4, 12, 10), child: Column(children: [
      Row(children: [IconButton(onPressed: () => Navigator.pop(context), icon: const Icon(Icons.arrow_back_ios_new, size: 18)), Text(l10n.text('family_lounge'), style: Theme.of(context).textTheme.titleLarge), const SizedBox(width: 9), const Icon(Icons.circle, color: NuvoraColors.red, size: 8), const SizedBox(width: 4), const Text('1,284', style: TextStyle(fontSize: 11)), const Spacer(), Container(padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 4), decoration: BoxDecoration(color: NuvoraColors.gold.withValues(alpha: .15), borderRadius: BorderRadius.circular(9)), child: const Text('♛ LV.5', style: TextStyle(color: NuvoraColors.goldLight, fontSize: 10, fontWeight: FontWeight.w700)),), IconButton(onPressed: () => _roomInfo(context), icon: const Icon(Icons.settings_outlined, size: 19)), IconButton(onPressed: () => _roomInfo(context, 'Invite link copied'), icon: const Icon(Icons.share_outlined, size: 19))]),
      const SizedBox(height: 5),
      Expanded(flex: 5, child: _seatGrid(state.seats, state.selectedSeat)),
      const SizedBox(height: 8),
      Expanded(flex: 4, child: Row(children: [
        Expanded(child: GlassPanel(padding: const EdgeInsets.all(10), borderColor: NuvoraColors.gold.withValues(alpha: .12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Family Chat', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12)), const SizedBox(height: 8),
          Expanded(child: ListView.builder(reverse: true, itemCount: state.messages.length, itemBuilder: (context, index) { final m = state.messages[state.messages.length - index - 1]; return _chatMessage(m); })),
        ]))),
        const SizedBox(width: 9),
        Expanded(child: GlassPanel(padding: const EdgeInsets.all(10), borderColor: NuvoraColors.gold.withValues(alpha: .12), child: WeeklyContributionChart(compact: true, bonus: state.contributionBonus))),
      ])),
      const SizedBox(height: 9),
      Row(children: [
        GlowMicButton(active: state.micEnabled, onTap: () => context.read<NuvoraState>().toggleMic()),
        const SizedBox(width: 8), IconButton(onPressed: () => showGiftSheet(context), icon: const Icon(Icons.card_giftcard, color: NuvoraColors.gold, size: 27)),
        IconButton(onPressed: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const PartyGamesScreen())), icon: const Icon(Icons.casino, color: NuvoraColors.silver, size: 26)),
        Expanded(child: TextField(controller: message, onSubmitted: _send, textInputAction: TextInputAction.send, style: const TextStyle(fontSize: 13), decoration: InputDecoration(hintText: l10n.text('say_something'), contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10), suffixIcon: IconButton(onPressed: () => message.text += '😊', icon: const Icon(Icons.emoji_emotions_outlined, size: 19, color: NuvoraColors.muted))))),
        IconButton(onPressed: () => _send(message.text), icon: const Icon(Icons.send_rounded, color: NuvoraColors.goldLight, size: 25)),
      ]),
    ]))));
  }

  Widget _seatGrid(List<FamilyMemberModel> seats, int selected) => LayoutBuilder(builder: (context, constraints) {
    final cellWidth = (constraints.maxWidth - 12) / 3;
    return GridView.builder(padding: const EdgeInsets.only(top: 2), physics: const NeverScrollableScrollPhysics(), itemCount: seats.length, gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 3, crossAxisSpacing: 3, mainAxisSpacing: 2, childAspectRatio: cellWidth / 88), itemBuilder: (context, index) {
      final member = seats[index];
      if (member.isHost) return InkWell(onTap: () => context.read<NuvoraState>().setSeat(index), child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [BaroqueHostAvatar(name: member.displayName, size: 67), const SizedBox(height: 2), Text('${member.displayName} ♛', style: const TextStyle(color: NuvoraColors.goldLight, fontSize: 10, fontWeight: FontWeight.w700)), const _PulseTag()]));
      return HexSeatWidget(member: member, isSelected: selected == index, onTap: () => context.read<NuvoraState>().setSeat(index));
    });
  });

  Widget _chatMessage(FamilyRoomMessage m) {
    if (m.isGift) return Container(margin: const EdgeInsets.only(top: 6), padding: const EdgeInsets.all(8), decoration: BoxDecoration(gradient: const LinearGradient(colors: [Color(0xFF3C2A13), Color(0xFF1D1711)]), borderRadius: BorderRadius.circular(12), border: Border.all(color: NuvoraColors.gold.withValues(alpha: .55)), boxShadow: [BoxShadow(color: NuvoraColors.gold.withValues(alpha: .1), blurRadius: 9)]), child: Row(children: [const Text('👑', style: TextStyle(fontSize: 24)), const SizedBox(width: 7), Expanded(child: Text('${m.sender} sent a ${m.giftName ?? 'gift'} to Aria', style: const TextStyle(color: NuvoraColors.goldLight, fontSize: 10, fontWeight: FontWeight.w600)))]));
    return Padding(padding: const EdgeInsets.only(bottom: 7), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [NuvoraAvatar(name: m.sender, size: 24, color: NuvoraColors.purpleLight), const SizedBox(width: 6), Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Row(children: [Expanded(child: Text(m.sender, style: const TextStyle(color: NuvoraColors.goldLight, fontSize: 10, fontWeight: FontWeight.w700))), const Text('10:42 PM', style: TextStyle(color: NuvoraColors.muted, fontSize: 8))]), const SizedBox(height: 2), Text(m.text, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 10, height: 1.3))]))]));
  }

  void _send(String value) { context.read<NuvoraState>().sendMessage(value); message.clear(); }
  void _roomInfo(BuildContext context, [String title = 'Family Lounge · 1,284 viewers']) => showDialog<void>(context: context, builder: (ctx) => AlertDialog(backgroundColor: NuvoraColors.card2, title: const Text('Family Lounge'), content: Text('$title\nRoom ID: NV-884920 · 8 microphone seats'), actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('OK'))]));
}

class _PulseTag extends StatefulWidget { const _PulseTag(); @override State<_PulseTag> createState() => _PulseTagState(); }
class _PulseTagState extends State<_PulseTag> with SingleTickerProviderStateMixin {
  late final controller = AnimationController(vsync: this, duration: const Duration(milliseconds: 700))..repeat(reverse: true);
  @override void dispose() { controller.dispose(); super.dispose(); }
  @override Widget build(BuildContext context) => AnimatedBuilder(animation: controller, builder: (_, __) => Row(mainAxisAlignment: MainAxisAlignment.center, children: List.generate(8, (i) => Container(margin: const EdgeInsets.symmetric(horizontal: 1), width: 3, height: 4 + ((i % 3) + 1) * 4 * (.45 + controller.value), decoration: BoxDecoration(color: NuvoraColors.purpleLight, borderRadius: BorderRadius.circular(4))))));
}
