// Sessiya ombori: refresh token faqat qurilmaning xavfsiz omborida (iOS Keychain — «birinchi ochilgandan keyin, faqat shu
// qurilma», iCloud'ga sinxronlanmaydi; Android — Keystore bilan shifrlangan). Access token omborga yozilmaydi (xotirada).

import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

final class StoredSession {
  const StoredSession({required this.sessionId, required this.refreshToken});

  final String sessionId;

  /// `<sessionId>.<sir>` — har refresh'da almashadi.
  final String refreshToken;
}

abstract interface class SessionStore {
  Future<StoredSession?> read();

  Future<void> write(StoredSession session);

  Future<void> clear();
}

class SecureSessionStore implements SessionStore {
  SecureSessionStore({FlutterSecureStorage? storage}) : _storage = storage ?? _defaultStorage;

  static const _key = 'parvoz.session.v1';

  /// Telefon qayta ishga tushgach bir marta ochilgandan keyin o'qiladi — fon pushi va refresh qulf ekranida ham ishlaydi.
  static const _defaultStorage = FlutterSecureStorage(
    iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock_this_device),
  );

  final FlutterSecureStorage _storage;

  @override
  Future<StoredSession?> read() async {
    final raw = await _storage.read(key: _key);
    if (raw == null) return null;
    final session = _decode(raw);
    // Buzilgan yozuv — sessiya yo'q deb hisoblanadi (xodim qayta ulanadi), qoldiq omborda qolmaydi.
    if (session == null) await clear();
    return session;
  }

  @override
  Future<void> write(StoredSession session) =>
      _storage.write(key: _key, value: jsonEncode({'sid': session.sessionId, 'rt': session.refreshToken}));

  @override
  Future<void> clear() => _storage.delete(key: _key);

  static StoredSession? _decode(String raw) {
    try {
      final json = jsonDecode(raw);
      if (json is Map && json['sid'] is String && json['rt'] is String) {
        return StoredSession(sessionId: json['sid'] as String, refreshToken: json['rt'] as String);
      }
    } on FormatException {
      return null;
    }
    return null;
  }
}
