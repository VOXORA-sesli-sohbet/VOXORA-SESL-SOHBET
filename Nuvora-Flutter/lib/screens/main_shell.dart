import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config/nuvora_localization.dart';
import '../config/app_theme.dart';
import '../providers/app_state_provider.dart';
import '../widgets/nuvora_widgets.dart';
import 'home_screen.dart';
import 'messages_screen.dart';
import 'profile_screen.dart';
import 'simple_screens.dart';

class MainShell extends StatelessWidget {
  const MainShell({super.key});
  static const _icons = [Icons.home_rounded, Icons.explore_outlined, Icons.podcasts_rounded, Icons.forum_outlined, Icons.person_outline];

  @override
  Widget build(BuildContext context) {
    final state = context.watch<NuvoraState>();
    final l10n = NuvoraLocalization.of(context);
    final pages = const [HomeScreen(), DiscoverScreen(), LiveScreen(), MessagesScreen(), ProfileScreen()];
    final labels = [l10n.text('home'), l10n.text('discover'), l10n.text('live'), l10n.text('messages'), l10n.text('me')];
    return Scaffold(
      body: IndexedStack(index: state.tab, children: pages),
      bottomNavigationBar: NavigationBar(
        selectedIndex: state.tab,
        onDestinationSelected: context.read<NuvoraState>().setTab,
        destinations: List.generate(labels.length, (i) => NavigationDestination(
          icon: Icon(_icons[i]), selectedIcon: Icon(_icons[i], color: NuvoraColors.gold), label: labels[i],
        )),
      ),
    );
  }
}

class NuvoraPageHeader extends StatelessWidget {
  const NuvoraPageHeader({super.key, required this.title, this.trailing});
  final String title;
  final Widget? trailing;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(18, 10, 18, 13),
    child: Row(children: [
      const NuvoraCrest(size: 34), const SizedBox(width: 9),
      Expanded(child: Text(title, style: Theme.of(context).textTheme.titleLarge)),
      trailing ?? const SizedBox.shrink(),
    ]),
  );
}

class NuvoraCoinPill extends StatelessWidget {
  const NuvoraCoinPill({super.key});
  @override
  Widget build(BuildContext context) {
    final balance = context.watch<NuvoraState>().coins;
    return Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7), decoration: BoxDecoration(color: NuvoraColors.card2, borderRadius: BorderRadius.circular(20), border: Border.all(color: NuvoraColors.gold.withValues(alpha: .35))), child: Row(children: [const Icon(Icons.monetization_on, color: NuvoraColors.gold, size: 15), const SizedBox(width: 5), Text(_formatCoins(balance), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700))]));
  }
}

String _formatCoins(int value) => value.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',');
