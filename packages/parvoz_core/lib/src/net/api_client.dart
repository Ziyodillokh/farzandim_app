// Maktab API mijozi (`/api/school`): token, refresh, idempotentlik va xato xaritasi shu yerda. Repozitoriylar faqat
// [ApiClient] dan foydalanadi va faqat [ApiFailure] ushlaydi; to'siq va «Yangilang» holatlari sessiya hodisalariga ham
// uzatiladi (ilova bo'ylab bitta ekran).
// Diqqat: so'rov sarlavhalarini yozib oladigan interceptor (LogInterceptor, xatolar jurnali integratsiyasi) qo'shilmaydi —
// sarlavhada access token bor. 401 dan keyingi qayta yuborish JSON tanasi uchun; fayl yuklash (FormData) qo'shilganda
// unga alohida qayta yuborish yo'li kerak (FormData bir marta o'qiladi).

import 'package:dio/dio.dart';
import 'package:parvoz_core/src/auth/session_manager.dart';
import 'package:parvoz_core/src/net/api_failure.dart';
import 'package:parvoz_core/src/net/auth_interceptor.dart';

class ApiClient {
  /// [dio] — `createDio` natijasi; token interceptor'i shu yerda qo'shiladi.
  ApiClient({required Dio dio, required SessionManager session}) : _dio = dio, _session = session {
    _dio.interceptors.add(AuthInterceptor(session, dio));
  }

  final Dio _dio;
  final SessionManager _session;

  Future<Object?> get(String path, {Map<String, Object?>? query}) => _send('GET', path, query: query);

  Future<Object?> post(String path, {Object? data}) => _send('POST', path, data: data);

  Future<Object?> put(String path, {Object? data}) => _send('PUT', path, data: data);

  Future<Object?> patch(String path, {Object? data}) => _send('PATCH', path, data: data);

  Future<Object?> delete(String path, {Object? data}) => _send('DELETE', path, data: data);

  Future<Object?> _send(String method, String path, {Object? data, Map<String, Object?>? query}) async {
    try {
      final response = await _dio.request<Object?>(
        path,
        data: data,
        queryParameters: query,
        options: Options(method: method),
      );
      return response.data;
    } on DioException catch (error) {
      final failure = failureFromDio(error);
      _session.notifyFailure(failure);
      throw failure;
    }
  }
}
