// Push kanali (FCM) — `PushController` faqat shu interfeys bilan ishlaydi (testlarda soxta kanal).

import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';

abstract interface class PushTransport {
  /// Joriy FCM tokeni; olinmasa — `null`.
  Future<String?> token();

  /// Token almashganda (ilova qayta o'rnatilgan, Firebase yangilagan).
  Stream<String> get onTokenRefresh;

  /// Ilova oldingi planda ochiq turganda kelgan xabarlar (`data`) — ekran o'zi almashmaydi.
  Stream<Map<String, Object?>> get onMessage;

  /// Ilova fonda turganda bildirishnoma bosildi (`data`).
  Stream<Map<String, Object?>> get onOpened;

  /// Ilovani yopiq holatdan ochgan bildirishnoma (`data`); bunday bo'lmasa — `null`. Bir marta o'qiladi.
  Future<Map<String, Object?>?> initialOpened();
}

class FcmTransport implements PushTransport {
  FcmTransport([FirebaseMessaging? messaging]) : _messaging = messaging ?? FirebaseMessaging.instance;

  final FirebaseMessaging _messaging;

  @override
  Future<String?> token() => _messaging.getToken();

  @override
  Stream<String> get onTokenRefresh => _messaging.onTokenRefresh;

  @override
  Stream<Map<String, Object?>> get onMessage =>
      FirebaseMessaging.onMessage.map((message) => Map<String, Object?>.of(message.data));

  @override
  Stream<Map<String, Object?>> get onOpened =>
      FirebaseMessaging.onMessageOpenedApp.map((message) => Map<String, Object?>.of(message.data));

  @override
  Future<Map<String, Object?>?> initialOpened() async {
    final message = await _messaging.getInitialMessage();
    return message == null ? null : Map<String, Object?>.of(message.data);
  }
}
