import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';

import '../config/app_theme.dart';
import '../config/nuvora_localization.dart';
import '../providers/app_state_provider.dart';
import '../widgets/contribution_charts.dart';
import '../widgets/nuvora_widgets.dart';
import 'agency_center_screen.dart';
import 'mystery_box_screen.dart';
import 'ranking_screen.dart';

class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final state = context.watch<NuvoraState>();
    final t = NuvoraLocalization.of(context).text;
    final equipColor = state.equippedItem == 'Golden Dragon' ? NuvoraColors.gold : NuvoraColors.purpleLight;
    return SafeArea(child: CustomScrollView(slivers: [SliverPadding(padding: const EdgeInsets.fromLTRB(16, 15, 16, 24), sliver: SliverList(delegate: SliverChildListDelegate([
      Row(children: [const Spacer(), IconButton(onPressed: () => _settings(context), icon: const Icon(Icons.settings_outlined, color: NuvoraColors.muted))]),
      Center(child: Column(children: [
        Stack(clipBehavior: Clip.none, children: [Container(padding: const EdgeInsets.all(4), decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: equipColor, width: 2), boxShadow: [BoxShadow(color: equipColor.withValues(alpha: .55), blurRadius: 25, spreadRadius: 3)]), child: NuvoraAvatar(name: 'Dragon', size: 92, color: equipColor)), Positioned(right: -8, bottom: 2, child: Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5), decoration: BoxDecoration(gradient: const LinearGradient(colors: [NuvoraColors.goldLight, NuvoraColors.gold]), borderRadius: BorderRadius.circular(10)), child: const Text('VIP 5', style: TextStyle(color: NuvoraColors.black, fontWeight: FontWeight.w900, fontSize: 10))))]),
        const SizedBox(height: 10), Text('Dragon', style: GoogleFonts.playfairDisplay(fontSize: 32, fontWeight: FontWeight.w700, color: NuvoraColors.goldLight)), const SizedBox(height: 3), const Text('ID: 8849201', style: TextStyle(color: NuvoraColors.muted)), const SizedBox(height: 14),
        const Row(mainAxisAlignment: MainAxisAlignment.center, children: [_SocialStat(label: 'Followers', value: '12.5K'), _StatDivider(), _SocialStat(label: 'Following', value: '340'), _StatDivider(), _SocialStat(label: 'Likes', value: '89.2K')]),
      ])),
      const SizedBox(height: 20),
      Container(padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 14), decoration: BoxDecoration(gradient: const LinearGradient(colors: [Color(0xFF28200F), Color(0xFF17140F)]), borderRadius: BorderRadius.circular(19), border: Border.all(color: NuvoraColors.gold.withValues(alpha: .45))), child: Row(children: [const Icon(Icons.account_balance_wallet, color: NuvoraColors.gold, size: 31), const SizedBox(width: 12), Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('${_format(state.coins)} coins', style: const TextStyle(color: NuvoraColors.goldLight, fontSize: 21, fontWeight: FontWeight.w800)), const SizedBox(height: 3), const Text('Daily bonus available', style: TextStyle(color: NuvoraColors.purpleLight, fontSize: 11))])), IconButton(onPressed: () { context.read<NuvoraState>().awardCoins(100); ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('+100 demo coins added'))); }, icon: const Icon(Icons.add_circle, color: NuvoraColors.gold, size: 32))])),
      const SizedBox(height: 14),
      GlassPanel(padding: const EdgeInsets.all(14), borderColor: NuvoraColors.purple.withValues(alpha: .28), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [Text(t('my_family'), style: Theme.of(context).textTheme.titleLarge), const Spacer(), const Text('↗ +12%', style: TextStyle(color: NuvoraColors.green, fontWeight: FontWeight.w700))]), const SizedBox(height: 9),
        Row(children: [const NuvoraCrest(size: 58), const SizedBox(width: 10), const Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('Nuvora Elite', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)), SizedBox(height: 4), Text('24 members', style: TextStyle(color: NuvoraColors.muted, fontSize: 11))])), const SizedBox(width: 130, height: 62, child: FamilyIncomeLineChart())]),
        const SizedBox(height: 12), Row(children: [Text('LV.${state.familyLevel} → LV.${state.familyLevel + 1}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)), const SizedBox(width: 9), Expanded(child: ClipRRect(borderRadius: BorderRadius.circular(7), child: LinearProgressIndicator(value: state.familyXp / 10000, minHeight: 9, backgroundColor: Colors.white.withValues(alpha: .08), valueColor: const AlwaysStoppedAnimation(NuvoraColors.purpleLight)))), const SizedBox(width: 8), Text('${_format(state.familyXp)} / 10,000 XP', style: const TextStyle(color: NuvoraColors.muted, fontSize: 9))]),
        const SizedBox(height: 13), Row(children: [Expanded(child: _SmallAction(label: 'Invite', icon: Icons.person_add_alt_1, onTap: () => _notice(context, 'Invite friends', 'Your family invite link has been copied.'))), const SizedBox(width: 7), Expanded(child: _SmallAction(label: 'Manage', icon: Icons.settings, onTap: () => _push(context, const AgencyCenterScreen()))), const SizedBox(width: 7), Expanded(child: _SmallAction(label: 'Withdraw', icon: Icons.south_west, onTap: () => _withdraw(context)))]),
      ])),
      const SizedBox(height: 19),
      Row(children: [Expanded(child: Text(t('collection'), style: Theme.of(context).textTheme.titleLarge)), TextButton(onPressed: () => _push(context, const MysteryBoxScreen()), child: const Text('Mystery Box', style: TextStyle(color: NuvoraColors.purpleLight)))]), const SizedBox(height: 8),
      SizedBox(height: 175, child: ListView(scrollDirection: Axis.horizontal, children: [
        const _CollectionItem(name: 'Neon Racer', rarity: 'Legendary', image: '🏎️', color: NuvoraColors.gold),
        const _CollectionItem(name: 'Star Piercer', rarity: 'Epic', image: '🚀', color: NuvoraColors.purpleLight),
        const _CollectionItem(name: 'Golden Dragon', rarity: 'Mythic', image: '🐉', color: NuvoraColors.red),
        const _CollectionItem(name: 'Neon Crown', rarity: 'Epic', image: '👑', color: NuvoraColors.purpleLight),
      ])),
      const SizedBox(height: 16),
      _MenuCard(icon: Icons.hub_outlined, title: t('agency_center'), subtitle: 'Nuvora Elite Agency · S-Tier', onTap: () => _push(context, const AgencyCenterScreen())),
      _MenuCard(icon: Icons.leaderboard_outlined, title: 'Weekly ranking', subtitle: 'Hosts · Whales · Families', onTap: () => _push(context, const RankingScreen())),
      _MenuCard(icon: Icons.inventory_2_outlined, title: 'Mystery Box', subtitle: 'Open a family reward chest', onTap: () => _push(context, const MysteryBoxScreen())),
    ])))]));
  }
}

class _CollectionItem extends StatelessWidget {
  const _CollectionItem({required this.name, required this.rarity, required this.image, required this.color});
  final String name, rarity, image; final Color color;
  @override
  Widget build(BuildContext context) { final equipped = context.watch<NuvoraState>().equippedItem == name; final t = NuvoraLocalization.of(context).text; return Container(width: 130, margin: const EdgeInsetsDirectional.only(end: 9), padding: const EdgeInsets.all(9), decoration: BoxDecoration(gradient: LinearGradient(colors: [color.withValues(alpha: .16), NuvoraColors.card]), borderRadius: BorderRadius.circular(17), border: Border.all(color: color.withValues(alpha: .45)), boxShadow: [BoxShadow(color: color.withValues(alpha: .1), blurRadius: 11)]), child: Column(children: [Expanded(child: Center(child: Text(image, style: const TextStyle(fontSize: 48, shadows: [Shadow(color: NuvoraColors.purple, blurRadius: 16)]))),), Text(name, maxLines: 1, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)), Text(rarity, style: TextStyle(fontSize: 9, color: color)), const SizedBox(height: 5), SizedBox(height: 28, width: double.infinity, child: OutlinedButton(onPressed: () { context.read<NuvoraState>().equip(name); ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$name ${equipped ? 'removed' : 'equipped'}'))); }, style: OutlinedButton.styleFrom(padding: EdgeInsets.zero, foregroundColor: equipped ? NuvoraColors.green : NuvoraColors.purpleLight, side: BorderSide(color: (equipped ? NuvoraColors.green : NuvoraColors.purpleLight).withValues(alpha: .5))), child: Text(equipped ? 'Equipped' : t('equip'), style: const TextStyle(fontSize: 9))))])); }
}

class _SocialStat extends StatelessWidget { const _SocialStat({required this.label, required this.value}); final String label, value; @override Widget build(BuildContext context) => Padding(padding: const EdgeInsets.symmetric(horizontal: 13), child: Column(children: [Text(value, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)), const SizedBox(height: 3), Text(label, style: const TextStyle(color: NuvoraColors.muted, fontSize: 9))])); }
class _StatDivider extends StatelessWidget { const _StatDivider(); @override Widget build(BuildContext context) => Container(width: 1, height: 30, color: Colors.white12); }
class _SmallAction extends StatelessWidget { const _SmallAction({required this.label, required this.icon, required this.onTap}); final String label; final IconData icon; final VoidCallback onTap; @override Widget build(BuildContext context) => OutlinedButton.icon(onPressed: onTap, icon: Icon(icon, size: 14), label: Text(label, style: const TextStyle(fontSize: 10)), style: OutlinedButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 4), foregroundColor: NuvoraColors.goldLight, side: BorderSide(color: NuvoraColors.gold.withValues(alpha: .3)))); }
class _MenuCard extends StatelessWidget { const _MenuCard({required this.icon, required this.title, required this.subtitle, required this.onTap}); final IconData icon; final String title, subtitle; final VoidCallback onTap; @override Widget build(BuildContext context) => ListTile(onTap: onTap, contentPadding: const EdgeInsets.symmetric(horizontal: 4), leading: Icon(icon, color: NuvoraColors.gold), title: Text(title, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700)), subtitle: Text(subtitle, style: const TextStyle(fontSize: 10, color: NuvoraColors.muted)), trailing: const Icon(Icons.chevron_right, color: NuvoraColors.muted)); }

void _withdraw(BuildContext context) { final controller = TextEditingController(text: '1000'); showDialog<void>(context: context, builder: (ctx) => AlertDialog(backgroundColor: NuvoraColors.card2, title: const Text('Withdraw simulation'), content: Column(mainAxisSize: MainAxisSize.min, children: [const Text('Demo only. No real transfer is sent.'), const SizedBox(height: 12), TextField(controller: controller, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Coin amount'))]), actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')), FilledButton(onPressed: () { final amount = int.tryParse(controller.text) ?? 0; final ok = context.read<NuvoraState>().withdraw(amount); Navigator.pop(ctx); ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ok ? 'Demo withdrawal requested.' : 'Check amount and wallet balance.'))); }, child: const Text('Request'))])); }
void _settings(BuildContext context) => showModalBottomSheet<void>(context: context, backgroundColor: NuvoraColors.card, builder: (_) => const _SettingsSheet());
void _notice(BuildContext context, String title, String text) => showDialog<void>(context: context, builder: (ctx) => AlertDialog(backgroundColor: NuvoraColors.card2, title: Text(title), content: Text(text), actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('OK'))]));
void _push(BuildContext context, Widget page) => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => page));
String _format(int value) => value.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',');

class _SettingsSheet extends StatelessWidget { const _SettingsSheet(); @override Widget build(BuildContext context) { final state = context.watch<NuvoraState>(); return SafeArea(child: Padding(padding: const EdgeInsets.all(20), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [Text('Settings · Language', style: Theme.of(context).textTheme.titleLarge), const SizedBox(height: 14), Wrap(spacing: 8, children: NuvoraLanguage.values.map((lang) => ChoiceChip(label: Text('${lang.flag} ${lang.code}'), selected: state.language == lang, onSelected: (_) => context.read<NuvoraState>().setLanguage(lang))).toList()), const SizedBox(height: 13), const Text('Arabic switches the app layout to RTL.', style: TextStyle(color: NuvoraColors.muted, fontSize: 11))]))); } }
