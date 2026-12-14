import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/app_theme.dart';
import '../config/nuvora_localization.dart';
import '../models/family_member_model.dart';
import '../providers/app_state_provider.dart';
import '../widgets/nuvora_widgets.dart';

Future<void> showGiftSheet(BuildContext context) async {
  final gift = await showModalBottomSheet<LuxuryGift>(
    context: context, isScrollControlled: true, useSafeArea: true, backgroundColor: NuvoraColors.black,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(26))),
    builder: (_) => const GiftSheetScreen(),
  );
  if (gift != null && context.mounted) {
    await showDialog<void>(context: context, barrierDismissible: false, barrierColor: Colors.black.withValues(alpha: .55), builder: (dialogContext) => LuxuryGiftOverlay(gift: gift.emoji, onFinished: () { if (Navigator.of(dialogContext).canPop()) Navigator.of(dialogContext).pop(); }));
  }
}

class GiftSheetScreen extends StatefulWidget {
  const GiftSheetScreen({super.key});
  @override
  State<GiftSheetScreen> createState() => _GiftSheetScreenState();
}

class _GiftSheetScreenState extends State<GiftSheetScreen> {
  String category = 'Popular';
  final categories = const ['Popular', 'Luxury', 'Cute', 'Game'];
  @override
  Widget build(BuildContext context) {
    final state = context.watch<NuvoraState>();
    final gift = NuvoraState.gifts[state.selectedGiftIndex];
    final t = NuvoraLocalization.of(context).text;
    return Padding(padding: EdgeInsets.fromLTRB(17, 10, 17, MediaQuery.of(context).viewInsets.bottom + 12), child: Column(mainAxisSize: MainAxisSize.min, children: [
      Container(width: 36, height: 4, decoration: BoxDecoration(color: Colors.white24, borderRadius: BorderRadius.circular(5))), const SizedBox(height: 13),
      Row(children: [Text(t('send_gift'), style: Theme.of(context).textTheme.titleLarge), const Spacer(), const Icon(Icons.account_balance_wallet, color: NuvoraColors.gold, size: 17), const SizedBox(width: 5), Text('${_format(state.coins)} coins', style: const TextStyle(color: NuvoraColors.goldLight, fontSize: 12, fontWeight: FontWeight.w700))]),
      const SizedBox(height: 11),
      SizedBox(height: 36, child: ListView(scrollDirection: Axis.horizontal, children: categories.map((e) => Padding(padding: const EdgeInsetsDirectional.only(end: 20), child: InkWell(onTap: () => setState(() => category = e), child: Column(children: [Text(e, style: TextStyle(color: category == e ? Colors.white : NuvoraColors.muted, fontWeight: FontWeight.w600)), const SizedBox(height: 6), if (category == e) Container(width: 28, height: 2, color: NuvoraColors.purpleLight)])))).toList())),
      const SizedBox(height: 8),
      SizedBox(height: 310, child: GridView.builder(itemCount: NuvoraState.gifts.length, gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 4, crossAxisSpacing: 8, mainAxisSpacing: 8, childAspectRatio: .74), itemBuilder: (context, index) {
        final item = NuvoraState.gifts[index];
        final selected = index == state.selectedGiftIndex;
        return InkWell(onTap: () => context.read<NuvoraState>().chooseGift(index), borderRadius: BorderRadius.circular(14), child: AnimatedContainer(duration: const Duration(milliseconds: 180), padding: const EdgeInsets.all(5), decoration: BoxDecoration(color: selected ? NuvoraColors.purple.withValues(alpha: .16) : NuvoraColors.card, borderRadius: BorderRadius.circular(14), border: Border.all(color: selected ? NuvoraColors.purpleLight : Colors.white.withValues(alpha: .06), width: selected ? 1.7 : 1), boxShadow: selected ? [BoxShadow(color: NuvoraColors.purple.withValues(alpha: .36), blurRadius: 15)] : []), child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [Text(item.emoji, style: const TextStyle(fontSize: 34)), const SizedBox(height: 5), Text(item.name, maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w600)), const SizedBox(height: 5), Row(mainAxisAlignment: MainAxisAlignment.center, children: [const Icon(Icons.monetization_on, size: 11, color: NuvoraColors.gold), const SizedBox(width: 3), Flexible(child: Text(_format(item.price), maxLines: 1, style: const TextStyle(fontSize: 9, color: NuvoraColors.goldLight, fontWeight: FontWeight.w700)))]), const SizedBox(height: 3), Text(item.rarity, style: const TextStyle(color: NuvoraColors.muted, fontSize: 7))])));
      })),
      const SizedBox(height: 8),
      Row(children: [
        Container(padding: const EdgeInsets.symmetric(horizontal: 5), decoration: BoxDecoration(color: NuvoraColors.card, borderRadius: BorderRadius.circular(12)), child: Row(children: [IconButton(onPressed: () => context.read<NuvoraState>().setQuantity(state.giftQuantity - 1), icon: const Icon(Icons.remove, size: 16)), Text('x${state.giftQuantity}', style: const TextStyle(fontWeight: FontWeight.w700)), IconButton(onPressed: () => context.read<NuvoraState>().setQuantity(state.giftQuantity + 1), icon: const Icon(Icons.add, size: 16))])),
        const SizedBox(width: 7),
        Expanded(child: DropdownButtonFormField<String>(value: state.selectedGiftTarget, dropdownColor: NuvoraColors.card2, decoration: const InputDecoration(contentPadding: EdgeInsets.symmetric(horizontal: 10, vertical: 9), isDense: true), items: const ['Aria (Host)', 'Leo', 'Mia', 'Family'].map((e) => DropdownMenuItem(value: e, child: Text(e, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11)))).toList(), onChanged: (value) { if (value != null) context.read<NuvoraState>().setGiftTarget(value); })),
        const SizedBox(width: 7),
        Expanded(flex: 2, child: SizedBox(height: 46, child: FilledButton(onPressed: () { final success = context.read<NuvoraState>().sendGift(); if (success) { Navigator.pop(context, gift); } else { ScaffoldMessenger.of(context).showSnackBar(const SnackBar(backgroundColor: NuvoraColors.red, content: Text('Not enough coins for this gift.'))); } }, style: FilledButton.styleFrom(backgroundColor: NuvoraColors.gold, foregroundColor: NuvoraColors.black, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(13))), child: FittedBox(child: Text('${t('send_now')} (${_format(gift.price * state.giftQuantity)})', style: const TextStyle(fontWeight: FontWeight.w800)))))),
      ]),
      const SizedBox(height: 8),
    ]));
  }
}

String _format(int value) => value.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',');
