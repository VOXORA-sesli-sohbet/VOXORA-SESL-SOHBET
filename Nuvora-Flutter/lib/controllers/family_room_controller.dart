import '../models/family_member_model.dart';
import '../providers/app_state_provider.dart';

/// Room-facing controller: keeps the page from depending on the RTC vendor.
/// Replace the injected VoiceEngineService implementation for real Agora/Zego.
class FamilyRoomController {
  FamilyRoomController(this.state);
  final NuvoraState state;
  List<FamilyMemberModel> get seats => state.seats;
  List<FamilyRoomMessage> get chat => state.messages;
  bool get microphoneEnabled => state.micEnabled;
  Future<void> join() => state.enterRoom();
  Future<void> toggleMicrophone() => state.toggleMic();
  Future<void> sendChat(String text) => state.sendMessage(text);
  bool sendGift() => state.sendGift();
  Future<void> leave() => state.leaveRoom();
}
