// Qayta tasdiq (TZ U62): `RequestFlags.stepUp` belgili so'rovdan oldin ilova tasdiq oynasi ([StepUpPrompt]) va qurilma
// kaliti bilan `X-Step-Up` imzosi. Sarlavha so'rovda qoladi — 401 dan keyingi qayta yuborish (AuthInterceptor) o'sha
// imzo va o'sha `Idempotency-Key` bilan ketadi (401 da server nonce'ni sarflamaydi).
//
// Server javoblari (403, refresh'ga aralashmaydi), har biri uchun bitta qayta urinish, o'sha `Idempotency-Key` bilan:
// - `STEP_UP_REQUIRED` — tasdiq qayta so'raladi va qayta imzolanadi;
// - `STEP_UP_INVALID` — mantiqiy `serverTime` bo'lsa soat tuzatiladi; yangi nonce bilan qayta imzolanadi (xodim hozirgina
//   tasdiqlagan — oyna qayta ochilmaydi).
// Bir vaqtdagi sezgir so'rovlar (masalan ikki bosish) bitta tasdiq oynasini ulashadi.

import 'dart:async';
import 'dart:developer' as developer;

import 'package:dio/dio.dart';
import 'package:parvoz_core/src/auth/session_manager.dart';
import 'package:parvoz_core/src/auth/step_up.dart';
import 'package:parvoz_core/src/config/server_clock.dart';
import 'package:parvoz_core/src/net/api_failure.dart';
import 'package:parvoz_core/src/net/http.dart';

class StepUpInterceptor extends Interceptor {
  StepUpInterceptor(this._session, this._dio, this._clock);

  static const _retriedKey = 'parvoz.stepUpRetried';

  /// `serverTime` (ms) shu oraliqda bo'lsagina soat tuzatiladi — buzuq qiymat umumiy soatni (refresh imzosini ham) buzmasin.
  static const _minServerTimeMs = 1577836800000; // 2020-01-01
  static const _maxServerTimeMs = 4102444800000; // 2100-01-01

  final SessionManager _session;
  final Dio _dio;
  final ServerClock _clock;

  /// Ilova beradi (qulf ekrani tayyor bo'lgach). Yo'q bo'lsa — sezgir so'rov yuborilmaydi.
  StepUpPrompt? prompt;

  Future<bool>? _pendingConfirm;

  @override
  Future<void> onRequest(RequestOptions options, RequestInterceptorHandler handler) async {
    if (!_wants(options) || options.headers.containsKey(StepUpSigner.header)) return handler.next(options);
    try {
      await _authorize(options, ask: true);
      handler.next(options);
    } on ApiFailure catch (failure) {
      handler.reject(DioException(requestOptions: options, error: failure));
    } on Exception catch (error) {
      developer.log("step-up: imzolab bo'lmadi", name: 'parvoz_core', error: error);
      handler.reject(DioException(requestOptions: options, error: const DeviceFailure('STEP_UP_SIGN')));
    }
  }

  @override
  Future<void> onError(DioException err, ErrorInterceptorHandler handler) async {
    final options = err.requestOptions;
    final response = err.response;
    if (!_wants(options) || options.extra[_retriedKey] == true || response?.statusCode != 403) return handler.next(err);
    final body = response?.data is Map ? response!.data as Map : const <Object?, Object?>{};
    final ask = switch (body['code']) {
      ApiErrorCode.stepUpRequired => true,
      ApiErrorCode.stepUpInvalid => false,
      _ => null,
    };
    if (ask == null) return handler.next(err);
    final serverTime = body['serverTime'];
    if (!ask && serverTime is num && serverTime >= _minServerTimeMs && serverTime <= _maxServerTimeMs) {
      _clock.sync(serverTime.toInt());
    }
    try {
      await _authorize(options, ask: ask);
      options.extra[_retriedKey] = true;
      handler.resolve(await _dio.fetch<Object?>(options));
    } on ApiFailure catch (failure) {
      handler.reject(DioException(requestOptions: options, error: failure));
    } on DioException catch (retryError) {
      handler.reject(retryError);
    } on Exception catch (error) {
      developer.log("step-up: qayta imzolab bo'lmadi", name: 'parvoz_core', error: error);
      handler.reject(DioException(requestOptions: options, error: const DeviceFailure('STEP_UP_SIGN')));
    }
  }

  bool _wants(RequestOptions options) => options.extra[RequestFlags.stepUp] == true;

  /// [ask] — avval tasdiq oynasi; so'ng server ko'radigan yo'l (to'liq, query'siz) bo'yicha imzo.
  Future<void> _authorize(RequestOptions options, {required bool ask}) async {
    final context = StepUpContext(method: options.method.toUpperCase(), path: options.uri.path);
    if (ask && !await _confirm(context)) throw const StepUpCancelledFailure();
    options.headers[StepUpSigner.header] = await _session.signStepUp(context.method, context.path);
  }

  /// Bir vaqtda bitta oyna: ochiq oyna bo'lsa, keyingi so'rov uning javobini kutadi.
  Future<bool> _confirm(StepUpContext context) async {
    final pending = _pendingConfirm;
    if (pending != null) return pending;
    final current = _ask(context);
    _pendingConfirm = current;
    try {
      return await current;
    } finally {
      if (identical(_pendingConfirm, current)) _pendingConfirm = null;
    }
  }

  /// Oyna yo'q yoki xato bilan yopildi — xavfsiz tomonga: tasdiqlanmagan (xato jurnalga).
  Future<bool> _ask(StepUpContext context) async {
    final current = prompt;
    if (current == null) return false;
    try {
      return await current(context);
    } on Exception catch (error) {
      developer.log('step-up: tasdiq oynasi xato bilan yopildi', name: 'parvoz_core', error: error);
      return false;
    }
  }
}
