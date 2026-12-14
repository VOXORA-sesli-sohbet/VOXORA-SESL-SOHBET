import 'package:flutter/material.dart';

import '../config/app_theme.dart';
import '../widgets/nuvora_widgets.dart';
import 'family_room_screen.dart';
import 'family_battle_screen.dart';
import 'live_studio_screen.dart';
import 'mystery_box_screen.dart';
import 'party_games_screen.dart';
import 'ranking_screen.dart';
import 'voice_reels_screen.dart';

class DiscoverScreen extends StatelessWidget {
  const DiscoverScreen({super.key});
  @override
  Widget build(BuildContext context) => SafeArea(child: ListView(padding: const EdgeInsets.fromLTRB(18, 17, 18, 24), children: [
    Text('Discover families', style: Theme.of(context).textTheme.headlineMedium), const SizedBox(height: 6), const Text('Meet your people. Find your room.', style: TextStyle(color: NuvoraColors.muted)), const SizedBox(height: 17),
    const _FamilyTile(title: 'Nuvora Elite', details: '24 members · 1.8M weekly contribution', icon: Icons.pets, color: NuvoraColors.gold), const SizedBox(height: 10),
    const _FamilyTile(title: 'Moon House', details: '18 members · Music and late-night chats', icon: Icons.nightlight_round, color: NuvoraColors.purpleLight), const SizedBox(height: 10),
    const _FamilyTile(title: 'Golden Circle', details: '42 members · Games and family events', icon: Icons.stars_rounded, color: NuvoraColors.goldLight), const SizedBox(height: 22),
    FilledButton.icon(onPressed: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const RankingScreen())), icon: const Icon(Icons.leaderboard), label: const Text('Family ranking'), style: FilledButton.styleFrom(backgroundColor: NuvoraColors.card2)),
  ]));
}

class LiveScreen extends StatelessWidget {
  const LiveScreen({super.key});
  @override
  Widget build(BuildContext context) => SafeArea(child: ListView(padding: const EdgeInsets.fromLTRB(18, 17, 18, 24), children: [
    Text('Live & create', style: Theme.of(context).textTheme.headlineMedium), const SizedBox(height: 7), const Text('Join a room or start your own broadcast.', style: TextStyle(color: NuvoraColors.muted)), const SizedBox(height: 17),
    _ModuleTile(icon: Icons.spatial_audio_off, title: 'Family Lounge', subtitle: '8-seat voice room · 1,284 online', onTap: () => _push(context, const FamilyRoomScreen())),
    _ModuleTile(icon: Icons.videocam_outlined, title: 'Live Studio', subtitle: 'Camera preview and stream setup', onTap: () => _push(context, const LiveStudioScreen())),
    _ModuleTile(icon: Icons.play_circle_outline, title: 'Voice Reels', subtitle: 'Vertical creator video feed', onTap: () => _push(context, const VoiceReelsScreen())),
    _ModuleTile(icon: Icons.sports_kabaddi, title: 'Family Battle', subtitle: 'Live family-versus-family PK', onTap: () => _push(context, const FamilyBattleScreen())),
    _ModuleTile(icon: Icons.casino_outlined, title: 'Party Games', subtitle: 'Wheel, dice, RPS and Egg Smash', onTap: () => _push(context, const PartyGamesScreen())),
    _ModuleTile(icon: Icons.inventory_2_outlined, title: 'Mystery Box', subtitle: 'Open a demo family reward chest', onTap: () => _push(context, const MysteryBoxScreen())),
    _ModuleTile(icon: Icons.leaderboard_outlined, title: 'Weekly Ranking', subtitle: 'Hosts, whales and families', onTap: () => _push(context, const RankingScreen())),
  ]));
}

class _FamilyTile extends StatelessWidget {
  const _FamilyTile({required this.title, required this.details, required this.icon, required this.color});
  final String title, details; final IconData icon; final Color color;
  @override
  Widget build(BuildContext context) => GlassPanel(child: Row(children: [Container(width: 48, height: 48, decoration: BoxDecoration(shape: BoxShape.circle, color: color.withValues(alpha: .12), border: Border.all(color: color.withValues(alpha: .55))), child: Icon(icon, color: color)), const SizedBox(width: 12), Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(title, style: const TextStyle(fontWeight: FontWeight.w700)), const SizedBox(height: 4), Text(details, style: const TextStyle(color: NuvoraColors.muted, fontSize: 11))])), const Icon(Icons.chevron_right, color: NuvoraColors.gold)]));
}

class _ModuleTile extends StatelessWidget {
  const _ModuleTile({required this.icon, required this.title, required this.subtitle, required this.onTap});
  final IconData icon; final String title, subtitle; final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Padding(padding: const EdgeInsets.only(bottom: 11), child: InkWell(onTap: onTap, child: GlassPanel(child: Row(children: [Icon(icon, color: NuvoraColors.purpleLight, size: 28), const SizedBox(width: 13), Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(title, style: const TextStyle(fontWeight: FontWeight.w700)), const SizedBox(height: 4), Text(subtitle, style: const TextStyle(fontSize: 11, color: NuvoraColors.muted))])), const Icon(Icons.arrow_forward_ios, color: NuvoraColors.gold, size: 14)]))));
}
void _push(BuildContext context, Widget screen) => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => screen));
