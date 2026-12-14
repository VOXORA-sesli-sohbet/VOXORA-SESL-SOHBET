import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

abstract final class NuvoraColors {
  static const black = Color(0xFF0A0A0F);
  static const card = Color(0xFF12121A);
  static const card2 = Color(0xFF1A1922);
  static const gold = Color(0xFFD4AF37);
  static const goldLight = Color(0xFFF4D03F);
  static const purple = Color(0xFF8A2BE2);
  static const purpleLight = Color(0xFFA855F7);
  static const silver = Color(0xFFC8C9CC);
  static const muted = Color(0xFF5A5A6A);
  static const green = Color(0xFF56E39F);
  static const red = Color(0xFFFF4558);
}

ThemeData buildNuvoraTheme() {
  final base = ThemeData.dark(useMaterial3: true);
  return base.copyWith(
    scaffoldBackgroundColor: NuvoraColors.black,
    colorScheme: const ColorScheme.dark(
      primary: NuvoraColors.gold,
      secondary: NuvoraColors.purple,
      surface: NuvoraColors.card,
      onSurface: Colors.white,
      error: NuvoraColors.red,
    ),
    textTheme: GoogleFonts.interTextTheme(base.textTheme).copyWith(
      headlineLarge: GoogleFonts.playfairDisplay(fontSize: 34, fontWeight: FontWeight.w700, color: Colors.white),
      headlineMedium: GoogleFonts.playfairDisplay(fontSize: 27, fontWeight: FontWeight.w700, color: Colors.white),
      titleLarge: GoogleFonts.playfairDisplay(fontSize: 21, fontWeight: FontWeight.w700, color: Colors.white),
      bodyMedium: GoogleFonts.inter(fontSize: 14, color: Colors.white),
    ),
    appBarTheme: const AppBarTheme(backgroundColor: NuvoraColors.black, foregroundColor: Colors.white, surfaceTintColor: Colors.transparent),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: const Color(0xFF0D0D13), indicatorColor: NuvoraColors.gold.withValues(alpha: .14),
      labelTextStyle: WidgetStateProperty.resolveWith((states) => TextStyle(
        color: states.contains(WidgetState.selected) ? NuvoraColors.gold : NuvoraColors.muted,
        fontSize: 10, fontWeight: FontWeight.w600,
      )),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true, fillColor: Colors.white.withValues(alpha: .055),
      hintStyle: const TextStyle(color: NuvoraColors.muted),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(18), borderSide: BorderSide.none),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(18), borderSide: BorderSide(color: Colors.white.withValues(alpha: .07))),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(18), borderSide: const BorderSide(color: NuvoraColors.purple)),
    ),
  );
}
