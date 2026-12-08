// Umumiy dio: manzil, kutish muddatlari, `X-App-Version` (eski ilova — 426) va yozish so'rovlariga `Idempotency-Key`
// (internet uzilib qayta yuborilgan amal serverda bir marta bajariladi — TZ P10).

import 'dart:math';

import 'package:dio/dio.dart';
import 'package:parvoz_core/src/auth/nonce.dart';
import 'package:parvoz_core/src/config/app_info.dart';

/// Server manzili va kutish muddatlari.
final class ApiConfig {
  const ApiConfig({
    required this.baseUrl,
    this.connectTimeout = const Duration(seconds: 15),
    this.receiveTimeout = const Duration(seconds: 30),
  });

  /// Masalan `https://farzandimedu.uz/api` — yo'llar `/school/...` bilan boshlanadi.
  final String baseUrl;
  final Duration connectTimeout;
  final Duration receiveTimeout;
}

/// So'rov `extra` kalitlari.
abstract final class RequestFlags {
  /// Tokensiz so'rov (config, ulanish, refresh).
  static const skipAuth = 'parvoz.skipAuth';

  /// `Idempotency-Key` qo'yilmasin.
  static const skipIdempotency = 'parvoz.skipIdempotency';

  /// Sezgir amal (TZ U62): yuborishdan oldin tasdiq oynasi va qurilma kaliti bilan `X-Step-Up` imzosi.
  static const stepUp = 'parvoz.stepUp';
}

const _appVersionHeader = 'X-App-Version';
const idempotencyHeader = 'Idempotency-Key';
const _mutatingMethods = {'POST', 'PUT', 'PATCH', 'DELETE'};

/// Ilovaning barcha so'rovlari uchun asos (tokensiz qatlam). Token interceptor'i `ApiClient` da qo'shiladi.
Dio createDio(ApiConfig config, AppInfo app, {HttpClientAdapter? adapter}) {
  final dio = Dio(
    BaseOptions(
      baseUrl: config.baseUrl,
      connectTimeout: config.connectTimeout,
      receiveTimeout: config.receiveTimeout,
      sendTimeout: config.receiveTimeout,
      contentType: Headers.jsonContentType,
      headers: {_appVersionHeader: app.version},
    ),
  );
  if (adapter != null) dio.httpClientAdapter = adapter;
  dio.interceptors.add(IdempotencyInterceptor());
  return dio;
}

/// Yozish so'roviga bir martalik kalit. Kalit sarlavhada qoladi — qayta yuborilgan (retry) so'rov o'sha kalit bilan ketadi.
class IdempotencyInterceptor extends Interceptor {
  IdempotencyInterceptor({Random? random}) : _random = random ?? Random.secure();

  static const _length = 32;

  final Random _random;

  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) {
    final mutating = _mutatingMethods.contains(options.method.toUpperCase());
    if (mutating &&
        options.extra[RequestFlags.skipIdempotency] != true &&
        !options.headers.containsKey(idempotencyHeader)) {
      options.headers[idempotencyHeader] = randomToken(_random, length: _length);
    }
    handler.next(options);
  }
}
