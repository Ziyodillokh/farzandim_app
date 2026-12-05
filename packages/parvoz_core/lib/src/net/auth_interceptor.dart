// Har so'rovga access token; `401` — bitta refresh (barcha parallel so'rovlar uni kutadi) va so'rov bir marta qayta
// yuboriladi. Qayta yuborilganda `Idempotency-Key` o'sha (sarlavhada qolgan) — server amalni ikki marta bajarmaydi.

import 'dart:async';

import 'package:dio/dio.dart';
import 'package:parvoz_core/src/auth/session_manager.dart';
import 'package:parvoz_core/src/net/api_failure.dart';
import 'package:parvoz_core/src/net/http.dart';

class AuthInterceptor extends Interceptor {
  AuthInterceptor(this._session, this._dio);

  static const _tokenKey = 'parvoz.token';
  static const _retriedKey = 'parvoz.retried';

  final SessionManager _session;
  final Dio _dio;

  @override
  Future<void> onRequest(RequestOptions options, RequestInterceptorHandler handler) async {
    if (options.extra[RequestFlags.skipAuth] == true) return handler.next(options);
    try {
      final token = await _session.accessToken();
      options.headers['Authorization'] = 'Bearer $token';
      options.extra[_tokenKey] = token;
      handler.next(options);
    } on ApiFailure catch (failure) {
      handler.reject(DioException(requestOptions: options, error: failure));
    }
  }

  @override
  Future<void> onError(DioException err, ErrorInterceptorHandler handler) async {
    final options = err.requestOptions;
    final retryable =
        err.response?.statusCode == 401 &&
        options.extra[RequestFlags.skipAuth] != true &&
        options.extra[_retriedKey] != true;
    if (!retryable) return handler.next(err);
    try {
      await _session.refresh(staleToken: options.extra[_tokenKey] as String?);
      options.extra[_retriedKey] = true;
      handler.resolve(await _dio.fetch<Object?>(options));
    } on ApiFailure catch (failure) {
      handler.reject(DioException(requestOptions: options, error: failure));
    } on DioException catch (retryError) {
      handler.reject(retryError);
    }
  }
}
