/// Camera/broadcast boundary. Implement this with Agora, ZEGOCLOUD or another
/// licensed provider after supplying app credentials and short-lived tokens.
abstract interface class VideoEngineService {
  Future<void> startPreview();
  Future<void> startBroadcast(String roomId);
  Future<void> stopBroadcast();
}

class DemoVideoEngineService implements VideoEngineService {
  bool previewing = false;
  bool broadcasting = false;
  @override
  Future<void> startPreview() async { previewing = true; }
  @override
  Future<void> startBroadcast(String roomId) async { broadcasting = true; }
  @override
  Future<void> stopBroadcast() async { broadcasting = false; }
}
