# Nuvora

Premium family lounge and social entertainment Flutter prototype. Includes
home/discovery, voice room, gifts, party games, profile/family, agency center,
vertical video-reel preview, family battle, mystery box, live studio and weekly
ranking screens.

## Create the Android Flutter shell

This source bundle contains `lib/`, assets and `pubspec.yaml`. Create the native
Android project shell with the Flutter SDK, then copy these files into it:

```sh
flutter create --platforms=android nuvora_app
```

Copy this bundle's `lib/`, `assets/` and `pubspec.yaml` into `nuvora_app/`,
replacing the generated files. Then run:

```sh
cd nuvora_app
flutter pub get
flutter run
```

## Demo boundaries

Google sign-in, wallet, gifts, games, contribution/XP, VAD, video reels, live
studio, withdrawal and battle actions are local simulations. `VoiceEngineService`,
`VideoEngineService` and `NuvoraSocketService` define integration boundaries;
the app defaults to demo implementations. Real Google OAuth, RTC audio/video,
Socket.IO synchronization, payments and withdrawals require configured services
and a backend. No real money or broadcast is sent by this prototype.

Language selection supports Turkish, English, Arabic (RTL layout) and
Azerbaijani for the translated core labels. Some catalog and demo copy remains
in English.
