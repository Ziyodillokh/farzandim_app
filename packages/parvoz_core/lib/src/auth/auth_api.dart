// Kirish yo'llari (tokensiz, idempotentlik kalitisiz): kod bilan ulanish, zaxira kirish, imzolangan refresh va sessiyani
// yopish. Shartnoma: docs/USTOZ-AUTH-API.md. Xatolar — faqat [ApiFailure].

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/src/auth/refresh_signer.dart';
import 'package:parvoz_core/src/net/api_failure.dart';
import 'package:parvoz_core/src/net/http.dart';
import 'package:parvoz_core/src/net/json_reader.dart';

/// Qurilmani bog'lash (`device`): ochiq kalit, platforma, nom va ilova versiyasi.
@immutable
final class DeviceRegistration {
  const DeviceRegistration({
    required this.publicKey,
    required this.platform,
    required this.name,
    required this.appVersion,
  });

  final String publicKey;
  final String platform;
  final String name;
  final String appVersion;

  Map<String, Object?> toJson() => {
    'publicKey': publicKey,
    'platform': platform,
    'name': name,
    'appVersion': appVersion,
  };
}

/// Zaxira kirish (U02): maktab kodi, login, parol va vebda yoqilgan 2FA kodi.
@immutable
final class LoginCredentials {
  const LoginCredentials({required this.school, required this.username, required this.password, this.totp});

  final String school;
  final String username;
  final String password;
  final String? totp;

  Map<String, Object?> toJson() {
    final code = totp?.trim() ?? '';
    return {
      'school': school.trim(),
      'username': username.trim(),
      'password': password,
      if (code.isNotEmpty) 'totp': code,
    };
  }
}

/// Ulanish, kirish va refresh javobi.
@immutable
final class AuthGrant {
  const AuthGrant({
    required this.accessToken,
    required this.expiresIn,
    required this.me,
    this.refreshToken,
    this.sessionId,
  });

  factory AuthGrant.fromJson(Map<String, Object?> json) => AuthGrant(
    accessToken: json.requireString('accessToken'),
    expiresIn: Duration(seconds: json.requireInt('expiresIn')),
    refreshToken: json.optionalString('refreshToken'),
    sessionId: json.optionalString('sessionId'),
    me: jsonObject(json['me'], 'me'),
  );

  final String accessToken;
  final Duration expiresIn;

  /// Refresh'da bo'lmasligi mumkin: parallel so'rov yutqazgan — saqlangan token o'zgarmaydi.
  final String? refreshToken;
  final String? sessionId;

  /// `/auth/me` bilan bir xil shakl — ilova o'z modeliga o'giradi.
  final Map<String, Object?> me;
}

class AuthApi {
  AuthApi(this._dio);

  final Dio _dio;

  static final _options = Options(extra: {RequestFlags.skipAuth: true, RequestFlags.skipIdempotency: true});

  /// [totp] — rahbar uchun (TZ U52): bo'sh bo'lsa yuborilmaydi.
  Future<AuthGrant> activate(String code, DeviceRegistration device, {String? totp}) {
    final otp = totp?.trim() ?? '';
    return _grant('/school/auth/mobile/activate', {
      'code': code.trim(),
      'device': device.toJson(),
      if (otp.isNotEmpty) 'totp': otp,
    });
  }

  Future<AuthGrant> login(LoginCredentials credentials, DeviceRegistration device) =>
      _grant('/school/auth/mobile/login', {...credentials.toJson(), 'device': device.toJson()});

  Future<AuthGrant> refresh(SignedRefresh signed, {CancelToken? cancelToken}) =>
      _grant('/school/auth/mobile/refresh', signed.toJson(), cancelToken: cancelToken);

  /// O'z sessiyasini yopish (chiqish). Access token aniq beriladi — bu qatlam token interceptor'isiz.
  Future<void> revokeSession(String sessionId, String accessToken) async {
    try {
      await _dio.delete<void>(
        '/school/auth/sessions/${Uri.encodeComponent(sessionId)}',
        options: _options.copyWith(headers: {'Authorization': 'Bearer $accessToken'}),
      );
    } on DioException catch (error) {
      throw failureFromDio(error);
    }
  }

  Future<AuthGrant> _grant(String path, Map<String, Object?> body, {CancelToken? cancelToken}) async {
    try {
      final response = await _dio.post<Object?>(path, data: body, options: _options, cancelToken: cancelToken);
      return AuthGrant.fromJson(jsonObject(response.data, 'auth grant'));
    } on DioException catch (error) {
      throw failureFromDio(error);
    }
  }
}
