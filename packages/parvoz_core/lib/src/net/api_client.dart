// Maktab API mijozi (`/api/school`): token, refresh, idempotentlik va xato xaritasi shu yerda. Repozitoriylar faqat
// [ApiClient] dan foydalanadi va faqat [ApiFailure] ushlaydi; to'siq va «Yangilang» holatlari sessiya hodisalariga ham
// uzatiladi (ilova bo'ylab bitta ekran).
// Diqqat: so'rov sarlavhalarini yozib oladigan interceptor (LogInterceptor, xatolar jurnali integratsiyasi) qo'shilmaydi —
// sarlavhada access token bor. 401 dan keyingi qayta yuborish JSON tanasi uchun; fayl yuklash (FormData) qo'shilganda
// unga alohida qayta yuborish yo'li kerak (FormData bir marta o'qiladi).

import 'package:dio/dio.dart';
import 'package:parvoz_core/src/auth/session_manager.dart';
import 'package:parvoz_core/src/auth/step_up.dart';
import 'package:parvoz_core/src/config/server_clock.dart';
import 'package:parvoz_core/src/net/api_failure.dart';
import 'package:parvoz_core/src/net/auth_interceptor.dart';
import 'package:parvoz_core/src/net/http.dart';
import 'package:parvoz_core/src/net/step_up_interceptor.dart';

class ApiClient {
  /// [dio] — `createDio` natijasi; token interceptor'i shu yerda qo'shiladi.
  ApiClient({required Dio dio, required SessionManager session, required ServerClock clock})
    : _dio = dio,
      _session = session,
      _stepUp = StepUpInterceptor(session, dio, clock) {
    _dio.interceptors
      ..add(AuthInterceptor(session, dio))
      ..add(_stepUp);
  }

  final Dio _dio;
  final SessionManager _session;
  final StepUpInterceptor _stepUp;

  /// Qayta tasdiq oynasi (TZ U62) — ilova qulf ekrani tayyor bo'lganda beradi. Yo'q bo'lsa `stepUp` so'rovlari
  /// yuborilmaydi ([StepUpCancelledFailure]).
  StepUpPrompt? get stepUpPrompt => _stepUp.prompt;
  set stepUpPrompt(StepUpPrompt? prompt) => _stepUp.prompt = prompt;

  /// [stepUp] — server manifestidagi qayta tasdiqli yo'l (docs/USTOZ-AUTH-API.md «Qayta tasdiq»): avval PIN / biometrika,
  /// so'ng qurilma kaliti bilan imzo.
  Future<Object?> get(String path, {Map<String, Object?>? query, bool stepUp = false}) =>
      _send('GET', path, query: query, stepUp: stepUp);

  /// [idempotencyKey] — bitta amal uchun ilova saqlagan kalit (`newIdempotencyKey`): javob kelmay qolgan amal o'sha
  /// kalit bilan qayta yuborilsa, server uni ikkinchi marta bajarmaydi. Berilmasa — har so'rovga yangi kalit.
  Future<Object?> post(
    String path, {
    Object? data,
    Map<String, Object?>? query,
    bool stepUp = false,
    String? idempotencyKey,
  }) => _send('POST', path, data: data, query: query, stepUp: stepUp, idempotencyKey: idempotencyKey);

  Future<Object?> put(
    String path, {
    Object? data,
    Map<String, Object?>? query,
    bool stepUp = false,
    String? idempotencyKey,
  }) => _send('PUT', path, data: data, query: query, stepUp: stepUp, idempotencyKey: idempotencyKey);

  Future<Object?> patch(
    String path, {
    Object? data,
    Map<String, Object?>? query,
    bool stepUp = false,
    String? idempotencyKey,
  }) => _send('PATCH', path, data: data, query: query, stepUp: stepUp, idempotencyKey: idempotencyKey);

  Future<Object?> delete(
    String path, {
    Object? data,
    Map<String, Object?>? query,
    bool stepUp = false,
    String? idempotencyKey,
  }) => _send('DELETE', path, data: data, query: query, stepUp: stepUp, idempotencyKey: idempotencyKey);

  Future<Object?> _send(
    String method,
    String path, {
    Object? data,
    Map<String, Object?>? query,
    bool stepUp = false,
    String? idempotencyKey,
  }) async {
    if (idempotencyKey != null && !isValidIdempotencyKey(idempotencyKey)) {
      throw ArgumentError.value(idempotencyKey, 'idempotencyKey', '8–64 chars of [A-Za-z0-9_-] expected');
    }
    try {
      final response = await _dio.request<Object?>(
        path,
        data: data,
        queryParameters: query,
        options: Options(
          method: method,
          extra: stepUp ? const {RequestFlags.stepUp: true} : null,
          headers: idempotencyKey == null ? null : {idempotencyHeader: idempotencyKey},
        ),
      );
      return response.data;
    } on DioException catch (error) {
      final failure = failureFromDio(error);
      _session.notifyFailure(failure);
      throw failure;
    }
  }
}
