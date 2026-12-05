// Push kanali (FCM) — `PushController` faqat shu interfeys bilan ishlaydi (testlarda soxta kanal).

import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';

abstract interface class PushTransport {
  /// Joriy FCM tokeni; olinmasa — `null`.
  Future<String?> token();

  /// Token almashganda (ilova qayta o'rnatilgan, Firebase yangilagan).
  Stream<String> get onTokenRefresh;

  /// Ilova oldingi planda ochiq turganda kelgan xabarlar (`data`).
  Stream<Map<String, Object?>> get onMessage;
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
}
