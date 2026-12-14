import 'package:lottie/lottie.dart';
import 'dart:math' as math;
import 'dart:ui';

import 'package:flutter/material.dart';

import '../config/app_theme.dart';
import '../models/family_member_model.dart';

class NuvoraAvatar extends StatelessWidget {
  const NuvoraAvatar({super.key, required this.name, this.size = 44, this.color = NuvoraColors.purple, this.photoUrl});
  final String name;
  final double size;
  final Color color;
  final String? photoUrl;
  @override
  Widget build(BuildContext context) => Container(
    width: size, height: size, padding: const EdgeInsets.all(2),
    decoration: BoxDecoration(shape: BoxShape.circle, gradient: LinearGradient(colors: [NuvoraColors.purpleLight.withValues(alpha: .95), NuvoraColors.gold.withValues(alpha: .8)]), boxShadow: [BoxShadow(color: color.withValues(alpha: .25), blurRadius: 14)]),
    child: CircleAvatar(backgroundColor: color.withValues(alpha: .34), backgroundImage: photoUrl == null ? null : NetworkImage(photoUrl!), child: photoUrl != null ? null : Text(name.isEmpty ? '?' : name.characters.first.toUpperCase(), style: TextStyle(fontSize: size * .38, fontWeight: FontWeight.w800, color: Colors.white))),
  );
}

class NuvoraCrest extends StatelessWidget {
  const NuvoraCrest({super.key, this.size = 52, this.label = 'lion'});
  final double size;
  final String label;
  @override
  Widget build(BuildContext context) => Container(
    width: size, height: size, decoration: BoxDecoration(shape: BoxShape.circle, gradient: const LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [Color(0xFF5B4519), Color(0xFF17130D)]), border: Border.all(color: NuvoraColors.gold, width: 1.5), boxShadow: [BoxShadow(color: NuvoraColors.gold.withValues(alpha: .2), blurRadius: 14)]),
    child: Icon(label == 'lion' ? Icons.pets : Icons.shield_moon, color: NuvoraColors.gold, size: size * .53),
  );
}

class GlassPanel extends StatelessWidget {
  const GlassPanel({super.key, required this.child, this.padding = const EdgeInsets.all(14), this.borderColor});
  final Widget child;
  final EdgeInsets padding;
  final Color? borderColor;
  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(20),
    child: BackdropFilter(filter: ImageFilter.blur(sigmaX: 17, sigmaY: 17), child: Container(
      padding: padding,
      decoration: BoxDecoration(color: const Color(0xD915141D), borderRadius: BorderRadius.circular(20), border: Border.all(color: borderColor ?? Colors.white.withValues(alpha: .09))),
      child: child,
    )),
  );
}

class HexSeatWidget extends StatelessWidget {
  const HexSeatWidget({super.key, required this.member, required this.onTap, this.isSelected = false});
  final FamilyMemberModel member;
  final VoidCallback onTap;
  final bool isSelected;

  @override
  Widget build(BuildContext context) {
    final empty = member.role == 'Empty';
    final color = Color(member.avatarColor);
    return InkWell(onTap: onTap, borderRadius: BorderRadius.circular(18), child: Column(mainAxisSize: MainAxisSize.min, children: [
      Stack(alignment: Alignment.center, children: [
        if (member.isSpeaking) Container(width: 78, height: 78, decoration: BoxDecoration(shape: BoxShape.circle, boxShadow: [BoxShadow(color: NuvoraColors.purple.withValues(alpha: .6), blurRadius: 23, spreadRadius: 2)])),
        ClipPath(clipper: _HexagonClipper(), child: Container(
          width: 76, height: 82, padding: const EdgeInsets.all(2.2),
          decoration: BoxDecoration(gradient: LinearGradient(colors: member.isHost ? [NuvoraColors.goldLight, NuvoraColors.gold, const Color(0xFF77541C)] : [NuvoraColors.silver, const Color(0xFF4B4A52)])),
          child: ClipPath(clipper: _HexagonClipper(), child: Container(
            color: NuvoraColors.card2,
            child: empty ? const Center(child: Icon(Icons.add, color: NuvoraColors.gold, size: 30)) : Center(child: NuvoraAvatar(name: member.displayName, size: 57, color: color)),
          )),
        )),
        if (member.isHost) const Positioned(top: -3, child: Icon(Icons.workspace_premium, color: NuvoraColors.goldLight, size: 18)),
        if (member.isSpeaking && !empty) const Positioned(right: 2, bottom: 7, child: Icon(Icons.mic, color: NuvoraColors.green, size: 16)),
        if (isSelected) const Positioned(bottom: 3, child: Icon(Icons.check_circle, color: NuvoraColors.gold, size: 16)),
      ]),
      const SizedBox(height: 4),
      Text(member.isHost ? '${member.displayName}  ♛' : empty ? '+' : member.displayName, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: member.isHost ? NuvoraColors.goldLight : Colors.white, fontWeight: FontWeight.w600, fontSize: 11)),
    ]));
  }
}

class BaroqueHostAvatar extends StatefulWidget {
  const BaroqueHostAvatar({super.key, required this.name, this.size = 106});
  final String name;
  final double size;
  @override
  State<BaroqueHostAvatar> createState() => _BaroqueHostAvatarState();
}

class _BaroqueHostAvatarState extends State<BaroqueHostAvatar> with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(vsync: this, duration: const Duration(milliseconds: 950))..repeat(reverse: true);
  @override
  void dispose() { _controller.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => AnimatedBuilder(animation: _controller, builder: (context, _) {
    final wave = .35 + _controller.value * .45;
    return SizedBox(width: widget.size + 40, height: widget.size + 28, child: Stack(alignment: Alignment.center, children: [
      Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: List.generate(9, (i) => AnimatedContainer(duration: const Duration(milliseconds: 250), width: 3, height: 5 + ((i % 4) + 1) * 11 * wave, decoration: BoxDecoration(color: NuvoraColors.purpleLight.withValues(alpha: .85), borderRadius: BorderRadius.circular(4), boxShadow: [BoxShadow(color: NuvoraColors.purple.withValues(alpha: .65), blurRadius: 11)])))),
      Container(width: widget.size, height: widget.size, padding: const EdgeInsets.all(5), decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: NuvoraColors.goldLight, width: 3), boxShadow: [BoxShadow(color: NuvoraColors.gold.withValues(alpha: .3 + _controller.value * .2), blurRadius: 18)]), child: NuvoraAvatar(name: widget.name, size: widget.size - 10, color: NuvoraColors.gold)),
      Positioned(top: 0, child: Icon(Icons.auto_awesome, size: 19 + _controller.value * 3, color: NuvoraColors.goldLight)),
    ]));
  });
}

class GlowMicButton extends StatelessWidget {
  const GlowMicButton({super.key, required this.active, required this.onTap});
  final bool active;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => InkWell(onTap: onTap, customBorder: const CircleBorder(), child: Container(width: 58, height: 58, decoration: BoxDecoration(shape: BoxShape.circle, color: NuvoraColors.purple.withValues(alpha: .16), border: Border.all(color: NuvoraColors.purpleLight, width: 2), boxShadow: [BoxShadow(color: NuvoraColors.purple.withValues(alpha: active ? .8 : .42), blurRadius: active ? 22 : 14)]), child: Icon(active ? Icons.mic : Icons.mic_off, color: NuvoraColors.purpleLight, size: 26)));
}

class LuxuryGiftOverlay extends StatefulWidget {
  const LuxuryGiftOverlay({super.key, required this.gift, required this.onFinished});
  final String gift;
  final VoidCallback onFinished;
  @override
  State<LuxuryGiftOverlay> createState() => _LuxuryGiftOverlayState();
}

class _LuxuryGiftOverlayState extends State<LuxuryGiftOverlay> with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(vsync: this, duration: const Duration(milliseconds: 1900))..forward();
  @override
  void initState() { super.initState(); _controller.addStatusListener((s) { if (s == AnimationStatus.completed) widget.onFinished(); }); }
  @override
  void dispose() { _controller.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => IgnorePointer(child: Material(color: Colors.black.withValues(alpha: .38), child: Stack(alignment: Alignment.center, children: [
    Positioned.fill(child: Opacity(opacity: .9, child: Lottie.asset('assets/lottie/gift_burst.json', repeat: false, fit: BoxFit.cover))),
    ScaleTransition(scale: CurvedAnimation(parent: _controller, curve: Curves.elasticOut), child: Column(mainAxisSize: MainAxisSize.min, children: [
      Text(widget.gift, style: const TextStyle(fontSize: 108, shadows: [Shadow(color: NuvoraColors.gold, blurRadius: 34)])),
      const SizedBox(height: 8), Text('${widget.gift} GIFT', style: const TextStyle(color: NuvoraColors.goldLight, fontSize: 19, letterSpacing: 3, fontWeight: FontWeight.w800)),
    ])),
  ])));
}

class _HexagonClipper extends CustomClipper<Path> {
  @override
  Path getClip(Size size) {
    final path = Path();
    for (var i = 0; i < 6; i++) {
      final angle = math.pi / 3 * i - math.pi / 6;
      final point = Offset(size.width / 2 + math.cos(angle) * size.width / 2, size.height / 2 + math.sin(angle) * size.height / 2);
      if (i == 0) { path.moveTo(point.dx, point.dy); } else { path.lineTo(point.dx, point.dy); }
    }
    return path..close();
  }
  @override
  bool shouldReclip(covariant CustomClipper<Path> oldClipper) => false;
}
