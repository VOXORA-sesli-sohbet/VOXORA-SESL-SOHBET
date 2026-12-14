import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:provider/provider.dart';

import 'config/app_theme.dart';
import 'config/nuvora_localization.dart';
import 'providers/app_state_provider.dart';
import 'screens/login_screen.dart';
import 'screens/main_shell.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(ChangeNotifierProvider(
    create: (_) => NuvoraState(),
    child: const NuvoraApp(),
  ));
}

class NuvoraApp extends StatelessWidget {
  const NuvoraApp({super.key});

  @override
  Widget build(BuildContext context) {
    final language = context.watch<NuvoraState>().language;
    return MaterialApp(
      title: 'Nuvora',
      debugShowCheckedModeBanner: false,
      theme: buildNuvoraTheme(),
      locale: Locale(language.name),
      supportedLocales: const [Locale('tr'), Locale('en'), Locale('ar'), Locale('az')],
      localizationsDelegates: const [
        NuvoraLocalizationDelegate(),
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      builder: (context, child) => Directionality(
        textDirection: language.direction,
        child: child ?? const SizedBox.shrink(),
      ),
      home: Consumer<NuvoraState>(builder: (context, state, _) => state.signedIn ? const MainShell() : const LoginScreen()),
    );
  }
}
