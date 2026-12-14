import 'dart:async';

import '../models/family_member_model.dart';

/// RTC seam for Agora or ZEGOCLOUD. The demo engine is deterministic and
/// requires no app key; replace it with the vendor SDK implementation later.
abstract interface class VoiceEngineService {
  Stream<Set<String>> get speakingMemberIds;
  Future<void> joinRoom(String roomId, String memberId);
  Future<void> setMicrophoneEnabled(bool enabled);
  Future<void> leaveRoom();
}

class DemoVoiceEngineService implements VoiceEngineService {
  final _speakers = StreamController<Set<String>>.broadcast();
  bool _joined = false;
  bool _micEnabled = false;
  @override
  Stream<Set<String>> get speakingMemberIds => _speakers.stream;
  @override
  Future<void> joinRoom(String roomId, String memberId) async { _joined = true; }
  @override
  Future<void> setMicrophoneEnabled(bool enabled) async {
    _micEnabled = enabled;
    _speakers.add(_joined && _micEnabled ? {'dragon'} : <String>{});
  }
  @override
  Future<void> leaveRoom() async { _joined = false; _micEnabled = false; _speakers.add(<String>{}); }
  void simulateVad(String memberId) => _speakers.add({memberId});
  void dispose() => _speakers.close();
}

// Keep the imported model visible to RTC implementers without coupling the UI
// to a particular Agora/Zego participant type.
typedef RoomSeatSnapshot = List<FamilyMemberModel>;
