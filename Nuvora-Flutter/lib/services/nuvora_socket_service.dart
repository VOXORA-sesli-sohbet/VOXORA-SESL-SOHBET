import 'dart:async';
import 'package:socket_io_client/socket_io_client.dart' as io;

/// Event contract for chat, gifts and game results. A Socket.IO adapter can
/// be installed by passing a server URL; no credentials are needed in demo mode.
abstract interface class NuvoraSocketService {
  Stream<Map<String, dynamic>> get events;
  Future<void> connect();
  Future<void> send(String event, Map<String, dynamic> payload);
  Future<void> disconnect();
}

class DemoNuvoraSocketService implements NuvoraSocketService {
  final _controller = StreamController<Map<String, dynamic>>.broadcast();
  bool _connected = false;
  @override
  Stream<Map<String, dynamic>> get events => _controller.stream;
  @override
  Future<void> connect() async { _connected = true; }
  @override
  Future<void> send(String event, Map<String, dynamic> payload) async {
    if (_connected) _controller.add({'event': event, ...payload, 'demo': true});
  }
  @override
  Future<void> disconnect() async { _connected = false; }
  Future<void> dispose() => _controller.close();
}

/// Optional real Socket.IO adapter. Keep `NuvoraState` on the demo adapter
/// until the app has a backend URL and an authenticated short-lived token.
class SocketIoNuvoraService implements NuvoraSocketService {
  SocketIoNuvoraService(this.serverUrl, {this.authToken});
  final String serverUrl;
  final String? authToken;
  final _controller = StreamController<Map<String, dynamic>>.broadcast();
  io.Socket? _socket;
  static const _eventNames = ['room:chat', 'gift:send', 'game:result', 'room:seat', 'room:vad'];
  @override
  Stream<Map<String, dynamic>> get events => _controller.stream;
  @override
  Future<void> connect() async {
    final socket = io.io(serverUrl, io.OptionBuilder()
        .setTransports(['websocket'])
        .disableAutoConnect()
        .setAuth({'token': authToken})
        .build());
    _socket = socket;
    for (final event in _eventNames) {
      socket.on(event, (dynamic payload) {
        _controller.add({'event': event, 'payload': payload});
      });
    }
    socket.connect();
  }
  @override
  Future<void> send(String event, Map<String, dynamic> payload) async {
    _socket?.emit(event, payload);
  }
  @override
  Future<void> disconnect() async {
    _socket?.dispose();
    _socket = null;
    await _controller.close();
  }
}
