import 'package:flutter/material.dart';

import '../config/app_theme.dart';

class LiveStudioScreen extends StatefulWidget {
  const LiveStudioScreen({super.key});
  @override
  State<LiveStudioScreen> createState() => _LiveStudioScreenState();
}
class _LiveStudioScreenState extends State<LiveStudioScreen> {
  double beauty = 35, light = 55, smooth = 22;
  String background = 'Luxury Lounge';
  bool cameraOn = true;
  final backgrounds = const ['Luxury Lounge', 'Space', 'Dragon Cave'];
  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Live Studio'), centerTitle: true), body: SafeArea(child: Column(children: [
    Expanded(child: Stack(children: [
      Container(width: double.infinity, decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: background == 'Space' ? [const Color(0xFF191044), Colors.black, const Color(0xFF10264B)] : background == 'Dragon Cave' ? [const Color(0xFF472412), Colors.black, const Color(0xFF24120B)] : [const Color(0xFF392546), NuvoraColors.black, const Color(0xFF261A1A)]))),
      Center(child: Column(mainAxisSize: MainAxisSize.min, children: [Icon(cameraOn ? Icons.person_rounded : Icons.videocam_off, size: 128, color: Colors.white24), const SizedBox(height: 12), const Text('CAMERA PREVIEW', style: TextStyle(color: Colors.white60, letterSpacing: 3, fontSize: 11)), const SizedBox(height: 5), const Text('Camera SDK preview placeholder', style: TextStyle(color: NuvoraColors.muted, fontSize: 10))])),
      Positioned(left: 15, top: 15, child: Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6), decoration: BoxDecoration(color: Colors.black45, borderRadius: BorderRadius.circular(20)), child: const Row(children: [Icon(Icons.circle, size: 7, color: NuvoraColors.red), SizedBox(width: 6), Text('PRIVATE PREVIEW', style: TextStyle(fontSize: 9, letterSpacing: 1))]))),
      Positioned(right: 10, top: 12, bottom: 12, child: SizedBox(width: 47, child: Column(children: [const Icon(Icons.auto_awesome, color: NuvoraColors.goldLight), const SizedBox(height: 7), _FilterSlider(icon: Icons.face_retouching_natural, value: beauty, onChanged: (v) => setState(() => beauty = v)), _FilterSlider(icon: Icons.wb_sunny_outlined, value: light, onChanged: (v) => setState(() => light = v)), _FilterSlider(icon: Icons.blur_on, value: smooth, onChanged: (v) => setState(() => smooth = v)), const Spacer(), IconButton(onPressed: () => setState(() => cameraOn = !cameraOn), icon: Icon(cameraOn ? Icons.videocam : Icons.videocam_off, color: Colors.white))]))),
    ])),
    Container(padding: const EdgeInsets.fromLTRB(17, 13, 17, 18), decoration: const BoxDecoration(color: NuvoraColors.card, borderRadius: BorderRadius.vertical(top: Radius.circular(23))), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const Text('Virtual background', style: TextStyle(fontWeight: FontWeight.w700)), const SizedBox(height: 10),
      SizedBox(height: 53, child: ListView(scrollDirection: Axis.horizontal, children: backgrounds.map((item) => Padding(padding: const EdgeInsetsDirectional.only(end: 8), child: ChoiceChip(label: Text(item), selected: item == background, onSelected: (_) => setState(() => background = item), selectedColor: NuvoraColors.purple))).toList())),
      const SizedBox(height: 5), const Text('AR effects', style: TextStyle(fontWeight: FontWeight.w700)), const SizedBox(height: 7),
      const Row(children: [Text('✨', style: TextStyle(fontSize: 23)), SizedBox(width: 15), Text('👑', style: TextStyle(fontSize: 23)), SizedBox(width: 15), Text('🦋', style: TextStyle(fontSize: 23)), SizedBox(width: 15), Text('🐉', style: TextStyle(fontSize: 23))]),
      const SizedBox(height: 13), SizedBox(width: double.infinity, height: 52, child: FilledButton.icon(onPressed: _goLive, icon: const Icon(Icons.podcasts_rounded), label: const Text('Go Live'), style: FilledButton.styleFrom(backgroundColor: NuvoraColors.gold, foregroundColor: NuvoraColors.black, textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900)))),
      const SizedBox(height: 5), const Center(child: Text('Broadcast is a local demo until a live media SDK is configured.', style: TextStyle(color: NuvoraColors.muted, fontSize: 9))),
    ])),
  ])));

  void _goLive() => showDialog<void>(context: context, builder: (ctx) => AlertDialog(backgroundColor: NuvoraColors.card2, title: const Text('You are live · Demo'), content: Text('Background: $background\nBeauty: ${beauty.round()} · Light: ${light.round()}\nNo camera stream is published yet.'), actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('End demo'))]));
}

class _FilterSlider extends StatelessWidget {
  const _FilterSlider({required this.icon, required this.value, required this.onChanged});
  final IconData icon; final double value; final ValueChanged<double> onChanged;
  @override
  Widget build(BuildContext context) => Expanded(child: Column(children: [Icon(icon, size: 16, color: NuvoraColors.goldLight), Expanded(child: RotatedBox(quarterTurns: 3, child: Slider(value: value, min: 0, max: 100, activeColor: NuvoraColors.purpleLight, onChanged: onChanged))), Text('${value.round()}', style: const TextStyle(fontSize: 8, color: NuvoraColors.muted))]));
}
