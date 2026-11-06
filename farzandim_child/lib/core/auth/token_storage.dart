// ─────────────────────────────────────────────────────────────────────
// TokenStorage — JWT access/refresh tokenlarini xavfsiz saqlash
// ─────────────────────────────────────────────────────────────────────
//
// Backend POST /api/auth/child-pair familyCode → JWT pair beradi:
//   - accessToken: 15 daqiqa
//   - refreshToken: 30 kun
//
// Android KeyStore + iOS Keychain — SharedPreferences emas (secrets).
// Web preview/dev — SharedPreferences fallback (flutter_secure_storage_web
// SubtleCrypto'da OperationError beradi).

// ignore_for_file: public_member_api_docs

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

final tokenStorageProvider = Provider<TokenStorage>((_) => TokenStorage());

abstract class _Backend {
  Future<void> write(String key, String value);
  Future<String?> read(String key);
  Future<void> delete(String key);
}

class _SecureStorageBackend implements _Backend {
  _SecureStorageBackend()
    : _storage = const FlutterSecureStorage(
        aOptions: AndroidOptions(encryptedSharedPreferences: true),
        iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock),
      );

  final FlutterSecureStorage _storage;

  @override
  Future<void> write(String key, String value) =>
      _storage.write(key: key, value: value);

  @override
  Future<String?> read(String key) => _storage.read(key: key);

  @override
  Future<void> delete(String key) => _storage.delete(key: key);
}

class _SharedPrefsBackend implements _Backend {
  Future<SharedPreferences> get _prefs => SharedPreferences.getInstance();

  @override
  Future<void> write(String key, String value) async {
    final prefs = await _prefs;
    await prefs.setString(key, value);
  }

  @override
  Future<String?> read(String key) async {
    final prefs = await _prefs;
    return prefs.getString(key);
  }

  @override
  Future<void> delete(String key) async {
    final prefs = await _prefs;
    await prefs.remove(key);
  }
}

class TokenStorage {
  /// [keyPrefix] — Growth v5 da qurilma egasi bo'lmagan qo'shimcha akkaunt
  /// tokenlari alohida kalitlarda (`acct_<childId>_jwt_…`). Bo'sh prefiks —
  /// qurilma egasining (juftlangan bola) odatiy kalitlari: fon isolate'i va
  /// native xizmatlar faqat shularni o'qiydi.
  // ignore: library_private_types_in_public_api
  TokenStorage({_Backend? backend, this.keyPrefix = ''})
    : _backend =
          backend ?? (kIsWeb ? _SharedPrefsBackend() : _SecureStorageBackend());

  final _Backend _backend;
  final String keyPrefix;

  static const _kAccessToken = 'jwt_access_token';
  static const _kRefreshToken = 'jwt_refresh_token';

  String get _access => '$keyPrefix$_kAccessToken';
  String get _refresh => '$keyPrefix$_kRefreshToken';

  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  }) async {
    await Future.wait([
      _backend.write(_access, accessToken),
      _backend.write(_refresh, refreshToken),
    ]);
  }

  Future<String?> readAccessToken() => _backend.read(_access);
  Future<String?> readRefreshToken() => _backend.read(_refresh);

  Future<void> updateAccessToken(String newAccessToken) =>
      _backend.write(_access, newAccessToken);

  Future<void> updateRefreshToken(String newRefreshToken) =>
      _backend.write(_refresh, newRefreshToken);

  Future<void> clear() async {
    await Future.wait([
      _backend.delete(_access),
      _backend.delete(_refresh),
    ]);
  }

  Future<bool> hasValidSession() async {
    final refresh = await readRefreshToken();
    return refresh != null && refresh.isNotEmpty;
  }

  /// Sessiya ANIQ yo'qmi (refresh token o'chirilgan — server bekor qilgan).
  /// O'qishda xato bo'lsa (masalan iOS qayta yongach qulf ochilmaguncha
  /// Keychain yopiq) — `false`: noaniq holatda ulanishni o'chirmaymiz.
  Future<bool> isSessionDefinitelyMissing() async {
    try {
      return !await hasValidSession();
    } catch (_) {
      return false;
    }
  }
}
