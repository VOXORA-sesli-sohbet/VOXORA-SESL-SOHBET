import 'package:flutter/material.dart';

import '../config/app_theme.dart';
import '../widgets/nuvora_widgets.dart';
import '../widgets/contribution_charts.dart';

class AgencyCenterScreen extends StatefulWidget {
  const AgencyCenterScreen({super.key});
  @override
  State<AgencyCenterScreen> createState() => _AgencyCenterScreenState();
}

class _AgencyCenterScreenState extends State<AgencyCenterScreen> {
  int tab = 0;
  final hosts = const [
    ('Luna', 'Speaking', 0xFF8A2BE2, '32h', '\$12,400'),
    ('Alex', 'Online', 0xFF35C877, '28h', '\$10,250'),
    ('Maya', 'Offline', 0xFF777782, '15h', '\$8,100'),
    ('Chloe', 'Online', 0xFF35C877, '35h', '\$14,800'),
    ('Zoe', 'Speaking', 0xFF8A2BE2, '40h', '\$18,900'),
  ];
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(['Agency Center','Analytics','Hosts','Wallet','Settings'][tab], style: Theme.of(context).textTheme.titleLarge), leading: IconButton(onPressed: () => Navigator.pop(context), icon: const Icon(Icons.arrow_back_ios_new, size: 18)), actions: const [Padding(padding: EdgeInsetsDirectional.only(end: 17), child: Icon(Icons.notifications_none))]),
    body: SafeArea(child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 16), children: [
      Container(padding: const EdgeInsets.all(17), decoration: BoxDecoration(gradient: const LinearGradient(colors: [Color(0xFF201C13), NuvoraColors.card]), borderRadius: BorderRadius.circular(20), border: Border.all(color: NuvoraColors.gold.withValues(alpha: .48))), child: Row(children: [const NuvoraCrest(size: 72), const SizedBox(width: 14), const Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('Nuvora Elite Agency', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)), SizedBox(height: 7), _TierBadge(), SizedBox(height: 7), Text('ID: #AG-884920', style: TextStyle(color: NuvoraColors.muted, fontSize: 11))])), const Icon(Icons.chevron_right, color: NuvoraColors.gold)])),
      const SizedBox(height: 15),
      GridView.count(shrinkWrap: true, physics: const NeverScrollableScrollPhysics(), crossAxisCount: 2, mainAxisSpacing: 9, crossAxisSpacing: 9, childAspectRatio: 1.95, children: const [
        _AgencyMetric(icon: Icons.groups_rounded, label: 'Members', value: '24', color: NuvoraColors.silver),
        _AgencyMetric(icon: Icons.headphones, label: 'Active Rooms', value: '8', color: NuvoraColors.purpleLight),
        _AgencyMetric(icon: Icons.trending_up, label: 'Monthly Revenue', value: '\$128,450', color: NuvoraColors.gold),
        _AgencyMetric(icon: Icons.account_balance_wallet, label: 'Your Share', value: '\$51,380', color: NuvoraColors.green),
      ]),
      const SizedBox(height: 20),
      Row(children: [Expanded(child: Text(tab == 1 ? 'Agency analytics' : 'Hosts', style: Theme.of(context).textTheme.titleLarge)), TextButton(onPressed: () => setState(() => tab = 2), child: const Text('View All  ›', style: TextStyle(color: NuvoraColors.goldLight)))]),
      if (tab == 1) ...[
        const SizedBox(height: 4), const SizedBox(height: 175, child: _AgencyLineChart()),
      ] else ...hosts.map((host) => _HostRow(name: host.$1, status: host.$2, color: Color(host.$3), hours: host.$4, revenue: host.$5, onManage: () => _manage(context, host.$1))),
      const SizedBox(height: 12),
      FilledButton.icon(onPressed: () => _manage(context, 'Invite new host'), icon: const Icon(Icons.person_add_alt), label: const Text('Invite host'), style: FilledButton.styleFrom(backgroundColor: NuvoraColors.purple)),
    ])),
    bottomNavigationBar: NavigationBar(selectedIndex: tab, onDestinationSelected: (value) => setState(() => tab = value), destinations: const [NavigationDestination(icon: Icon(Icons.home_outlined), label: 'Home'), NavigationDestination(icon: Icon(Icons.bar_chart), label: 'Analytics'), NavigationDestination(icon: Icon(Icons.groups_outlined), label: 'Hosts'), NavigationDestination(icon: Icon(Icons.account_balance_wallet_outlined), label: 'Wallet'), NavigationDestination(icon: Icon(Icons.settings_outlined), label: 'Settings')]),
  );

  void _manage(BuildContext context, String host) => showDialog<void>(context: context, builder: (ctx) => AlertDialog(backgroundColor: NuvoraColors.card2, title: Text(host), content: const Text('Host details, weekly hours, payout history and role tools are simulated.'), actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Close')), FilledButton(onPressed: () => Navigator.pop(ctx), child: const Text('Save'))]));
}

class _TierBadge extends StatelessWidget { const _TierBadge(); @override Widget build(BuildContext context) => Container(padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5), decoration: BoxDecoration(gradient: const LinearGradient(colors: [NuvoraColors.gold, Color(0xFF8B6822)]), borderRadius: BorderRadius.circular(9)), child: const Text('S-Tier Certified', style: TextStyle(color: NuvoraColors.black, fontSize: 10, fontWeight: FontWeight.w800))); }
class _AgencyMetric extends StatelessWidget { const _AgencyMetric({required this.icon, required this.label, required this.value, required this.color}); final IconData icon; final String label, value; final Color color; @override Widget build(BuildContext context) => Container(padding: const EdgeInsets.all(10), decoration: BoxDecoration(color: NuvoraColors.card, borderRadius: BorderRadius.circular(15), border: Border.all(color: color.withValues(alpha: .35)), boxShadow: [BoxShadow(color: color.withValues(alpha: .08), blurRadius: 9)]), child: Row(children: [Icon(icon, color: color, size: 22), const SizedBox(width: 9), Expanded(child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [Text(label, maxLines: 1, style: const TextStyle(color: NuvoraColors.muted, fontSize: 9)), const SizedBox(height: 3), FittedBox(alignment: AlignmentDirectional.centerStart, child: Text(value, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)))]))])); }
class _HostRow extends StatelessWidget { const _HostRow({required this.name, required this.status, required this.color, required this.hours, required this.revenue, required this.onManage}); final String name, status, hours, revenue; final Color color; final VoidCallback onManage; @override Widget build(BuildContext context) => Container(margin: const EdgeInsets.only(bottom: 8), padding: const EdgeInsets.all(9), decoration: BoxDecoration(color: NuvoraColors.card, borderRadius: BorderRadius.circular(14), border: Border.all(color: NuvoraColors.gold.withValues(alpha: .12))), child: Row(children: [NuvoraAvatar(name: name, size: 38, color: color), const SizedBox(width: 8), Expanded(flex: 4, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(name, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)), const SizedBox(height: 4), Row(children: [Icon(Icons.circle, size: 7, color: color), const SizedBox(width: 4), Text(status, style: TextStyle(color: color, fontSize: 9))])])), Text(hours, style: const TextStyle(color: NuvoraColors.muted, fontSize: 10)), const SizedBox(width: 8), Expanded(flex: 3, child: Text(revenue, textAlign: TextAlign.end, style: const TextStyle(color: NuvoraColors.goldLight, fontWeight: FontWeight.w800, fontSize: 11))), const SizedBox(width: 7), OutlinedButton(onPressed: onManage, style: OutlinedButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 8), minimumSize: const Size(0, 30), side: const BorderSide(color: NuvoraColors.gold)), child: const Text('Manage', style: TextStyle(fontSize: 9, color: NuvoraColors.goldLight)))])); }
class _AgencyLineChart extends StatelessWidget { const _AgencyLineChart(); @override Widget build(BuildContext context) => GlassPanel(child: FamilyIncomeLineChart()); }

