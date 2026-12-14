import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';

import '../config/nuvora_localization.dart';
import '../models/family_member_model.dart';
import '../services/nuvora_socket_service.dart';
import '../services/voice_engine_service.dart';

String _format(int value) => value.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',');

class NuvoraState extends ChangeNotifier {
  NuvoraState({VoiceEngineService? voice, NuvoraSocketService? socket})
      : voice = voice ?? DemoVoiceEngineService(),
        socket = socket ?? DemoNuvoraSocketService() {
    _seedRoom();
    this.socket.connect();
    _vadSubscription = this.voice.speakingMemberIds.listen(_onVad);
  }

  final VoiceEngineService voice;
  final NuvoraSocketService socket;
  StreamSubscription<Set<String>>? _vadSubscription;
  final Random _random = Random();
  Timer? _vadTimer;
  bool signedIn = false;
  int tab = 0;
  int coins = 50000;
  int diamonds = 1280;
  int familyXp = 8500;
  int familyLevel = 5;
  int contributionBonus = 0;
  bool micEnabled = false;
  bool followed = false;
  int reelLikes = 0;
  String equippedItem = 'Neon Racer';
  NuvoraLanguage language = NuvoraLanguage.tr;
  int selectedSeat = -1;
  int selectedGiftIndex = 2;
  int giftQuantity = 1;
  String selectedGiftTarget = 'Aria (Host)';
  int round = 3;
  String lastWinner = 'Luna won 5,000 coins!';
  final List<FamilyRoomMessage> messages = [];
  final List<String> liveEvents = [];
  late List<FamilyMemberModel> seats;

  static const gifts = <LuxuryGift>[
    LuxuryGift('Neon Racer', '🏎️', 5000, 'Luxury', 'Legendary'),
    LuxuryGift('Rocket', '🚀', 2300, 'Luxury', 'Epic'),
    LuxuryGift('Neon Crown', '👑', 5000, 'Popular', 'Epic'),
    LuxuryGift('Diamond Ring', '💍', 1100, 'Popular', 'Rare'),
    LuxuryGift('Rose Bouquet', '💐', 900, 'Cute', 'Rare'),
    LuxuryGift('Golden Castle', '🏰', 23000, 'Luxury', 'Mythic'),
    LuxuryGift('Yacht', '🛥️', 43000, 'Luxury', 'Mythic'),
    LuxuryGift('Golden Dragon', '🐉', 23000, 'Game', 'Mythic'),
  ];

  void _seedRoom() {
    seats = [
      const FamilyMemberModel(id: 'aria', displayName: 'Aria', role: 'Host', contributionPoints: 1240, avatarColor: 0xFFD4AF37, isHost: true, isSpeaking: true),
      const FamilyMemberModel(id: 'leo', displayName: 'Leo', role: 'Member', contributionPoints: 890, avatarColor: 0xFF9A76E8, isSpeaking: true),
      const FamilyMemberModel(id: 'empty-1', displayName: 'Empty seat', role: 'Empty', contributionPoints: 0, avatarColor: 0xFFC8C9CC),
      const FamilyMemberModel(id: 'mia', displayName: 'Mia', role: 'Member', contributionPoints: 660, avatarColor: 0xFFE1A877, isSpeaking: true),
      const FamilyMemberModel(id: 'kael', displayName: 'Kael', role: 'Member', contributionPoints: 580, avatarColor: 0xFF8A2BE2, isSpeaking: true),
      const FamilyMemberModel(id: 'empty-2', displayName: 'Empty seat', role: 'Empty', contributionPoints: 0, avatarColor: 0xFFC8C9CC),
      const FamilyMemberModel(id: 'zoe', displayName: 'Zoe', role: 'Member', contributionPoints: 490, avatarColor: 0xFFB7A3D8, isSpeaking: true),
      const FamilyMemberModel(id: 'empty-3', displayName: 'Empty seat', role: 'Empty', contributionPoints: 0, avatarColor: 0xFFC8C9CC),
    ];
    messages.addAll(const [
      FamilyRoomMessage(sender: 'Leo', text: 'Hey everyone, welcome to the lounge!'),
      FamilyRoomMessage(sender: 'Mia', text: 'Thanks for having us, Aria!'),
      FamilyRoomMessage(sender: 'Kael', text: 'sent a Golden Crown to Aria', isGift: true, giftName: 'Golden Crown'),
    ]);
  }

  void signInDemo() { signedIn = true; notifyListeners(); }
  void setTab(int value) { tab = value; notifyListeners(); }
  void setLanguage(NuvoraLanguage value) { language = value; notifyListeners(); }
  void toggleFollow() { followed = !followed; notifyListeners(); }
  void toggleReelLike() { reelLikes++; notifyListeners(); }
  void chooseGift(int index) { selectedGiftIndex = index; notifyListeners(); }
  void setQuantity(int value) { giftQuantity = value.clamp(1, 20); notifyListeners(); }
  void setGiftTarget(String value) { selectedGiftTarget = value; notifyListeners(); }
  void setSeat(int index) { selectedSeat = index; notifyListeners(); }

  Future<void> enterRoom() async {
    await voice.joinRoom('nuvora-family-lounge', 'dragon');
    if (voice is DemoVoiceEngineService) {
      _vadTimer ??= Timer.periodic(const Duration(milliseconds: 1700), (_) {
        if (_random.nextBool()) {
          (voice as DemoVoiceEngineService).simulateVad(_random.nextBool() ? 'aria' : 'leo');
        } else {
          (voice as DemoVoiceEngineService).simulateVad('');
        }
      });
    }
  }

  void _onVad(Set<String> speakerIds) {
    seats = seats.map((member) => member.copyWith(isSpeaking: speakerIds.contains(member.id))).toList();
    notifyListeners();
  }

  Future<void> toggleMic() async {
    micEnabled = !micEnabled;
    await voice.setMicrophoneEnabled(micEnabled);
    notifyListeners();
  }

  Future<void> leaveRoom() async {
    _vadTimer?.cancel();
    _vadTimer = null;
    micEnabled = false;
    await voice.leaveRoom();
  }

  Future<void> sendMessage(String raw) async {
    final text = raw.trim();
    if (text.isEmpty) return;
    final message = FamilyRoomMessage(sender: 'Dragon', text: text);
    messages.add(message);
    await socket.send('room:chat', {'roomId': 'nuvora-family-lounge', 'sender': 'Dragon', 'text': text});
    notifyListeners();
  }

  bool sendGift() {
    final gift = gifts[selectedGiftIndex];
    final cost = gift.price * giftQuantity;
    if (coins < cost) return false;
    coins -= cost;
    recordContribution((cost / 100).round());
    final message = FamilyRoomMessage(sender: 'Dragon', text: 'sent ${gift.name} to $selectedGiftTarget', isGift: true, giftName: gift.name);
    messages.add(message);
    liveEvents.insert(0, '${gift.emoji} Dragon sent ${gift.name}');
    socket.send('gift:send', {'roomId': 'nuvora-family-lounge', 'gift': gift.name, 'quantity': giftQuantity, 'target': selectedGiftTarget, 'price': cost});
    notifyListeners();
    return true;
  }

  bool withdraw(int amount) {
    if (amount <= 0 || amount > coins) return false;
    coins -= amount;
    notifyListeners();
    return true;
  }

  bool startGame(String gameName, int entryFee) {
    if (coins < entryFee) return false;
    coins -= entryFee;
    round = round >= 5 ? 1 : round + 1;
    final won = _random.nextInt(3) == 0;
    final reward = won ? (entryFee * (2 + _random.nextInt(4))) : 0;
    coins += reward;
    lastWinner = won ? 'Dragon won ${_format(reward)} coins!' : 'Luna won 5,000 coins!';
    recordContribution((reward / 100).round());
    messages.add(FamilyRoomMessage(sender: 'Party Games', text: '$gameName · ${won ? 'Dragon won ${_format(reward)} coins!' : 'Luna won 5,000 coins!'}'));
    liveEvents.insert(0, '🎲 $lastWinner');
    socket.send('game:result', {'roomId': 'nuvora-family-lounge', 'game': gameName, 'round': round, 'demo': true});
    notifyListeners();
    return true;
  }

  void awardCoins(int amount) { coins += amount; notifyListeners(); }
  void equip(String name) { equippedItem = name; notifyListeners(); }
  void recordContribution(int points) {
    contributionBonus += points;
    familyXp += points * 10;
    if (familyXp >= 10000) { familyLevel += familyXp ~/ 10000; familyXp %= 10000; }
    notifyListeners();
  }
  void addFamilyXp(int amount) {
    familyXp += amount;
    if (familyXp >= 10000) { familyLevel += familyXp ~/ 10000; familyXp %= 10000; }
    notifyListeners();
  }

  @override
  void dispose() {
    _vadTimer?.cancel();
    _vadSubscription?.cancel();
    voice.leaveRoom();
    socket.disconnect();
    if (voice is DemoVoiceEngineService) (voice as DemoVoiceEngineService).dispose();
    if (socket is DemoNuvoraSocketService) (socket as DemoNuvoraSocketService).dispose();
    super.dispose();
  }
}
