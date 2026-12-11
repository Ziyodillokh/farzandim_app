// API xatolari — ilova faqat shu yopiq turlar bilan ishlaydi (dio istisnolari tashqariga chiqmaydi). Server javobi:
// `{ statusCode, code?, message, ...qo'shimcha }` (docs/USTOZ-AUTH-API.md).

import 'package:dio/dio.dart';

/// Server `code` qiymatlari.
abstract final class ApiErrorCode {
  static const updateRequired = 'UPDATE_REQUIRED';
  static const appDisabled = 'APP_DISABLED';
  static const sessionRevoked = 'SESSION_REVOKED';
  static const sessionExpired = 'SESSION_EXPIRED';
  static const deviceSignatureInvalid = 'DEVICE_SIGNATURE_INVALID';
  static const replay = 'REPLAY';
  static const clockSkew = 'CLOCK_SKEW';
  static const mobilePanelOnly = 'MOBILE_PANEL_ONLY';
  static const mobileNoAssignment = 'MOBILE_NO_ASSIGNMENT';
  static const mobileNotAllowed = 'MOBILE_NOT_ALLOWED';
  static const mobileOnly = 'MOBILE_ONLY';

  /// Rahbar yo'li (TZ U52), sessiya rahbar emas.
  static const mobileLeaderOnly = 'MOBILE_LEADER_ONLY';

  /// Direktor / administrator parol bilan kirmoqchi — rahbarlar ilovaga faqat paneldan berilgan kod bilan ulanadi.
  static const leaderCodeOnly = 'LEADER_CODE_ONLY';

  /// Direktorning ulanish kodini boshqa xodim so'radi — direktor kodni faqat o'zi oladi.
  static const directorCodeSelfOnly = 'DIRECTOR_CODE_SELF_ONLY';

  /// Qayta tasdiq (TZ U62): sarlavha yo'q — tasdiq so'rab qayta yuboriladi.
  static const stepUpRequired = 'STEP_UP_REQUIRED';

  /// Qayta tasdiq yaroqsiz (imzo, takror yoki vaqt; vaqtda `serverTime` bor).
  static const stepUpInvalid = 'STEP_UP_INVALID';
  static const schoolSuspended = 'SCHOOL_SUSPENDED';
  static const staffInactive = 'STAFF_INACTIVE';
  static const rateLimited = 'RATE_LIMITED';
  static const locked = 'LOCKED';
  static const validation = 'VALIDATION';
  static const conflict = 'CONFLICT';
  static const notFound = 'NOT_FOUND';
  static const forbidden = 'FORBIDDEN';
  static const invalidCredentials = 'INVALID_CREDENTIALS';
  static const passwordChangeRequired = 'PASSWORD_CHANGE_REQUIRED';
  static const activationInvalid = 'ACTIVATION_INVALID';
  static const activationUsed = 'ACTIVATION_USED';
  static const activationExpired = 'ACTIVATION_EXPIRED';
  static const activationLocked = 'ACTIVATION_LOCKED';
}

/// Sessiya nega tugadi — ulanish ekranida mos matn ko'rsatiladi.
enum SessionEndReason {
  /// Rahbar ilovadan chiqardi yoki parol tiklandi (`SESSION_REVOKED`).
  revoked,

  /// 30 kun ishlatilmadi yoki o'quv yili tugadi (`SESSION_EXPIRED`).
  expired,

  /// Token boshqa qurilma kalitiga tegishli (`DEVICE_SIGNATURE_INVALID`).
  deviceMismatch,

  /// Server tozalash pushi (`STAFF_SESSION_WIPE`).
  remoteWipe,

  /// Xodim o'zi chiqdi.
  signedOut,

  /// Xodim hisobini o'chirishni so'radi (TZ U08).
  accountDeleted,

  /// Ilova qulfida PIN kod ko'p marta noto'g'ri kiritildi (TZ U04) — sessiya serverda ham yopiladi.
  lockFailed,

  /// Sessiya bor, lekin ilova qulfi yozuvi yo'q yoki buzilgan — xavfsiz tomonga: telefon tozalanadi.
  lockUnavailable,

  /// Saqlangan sessiya yo'q.
  notSignedIn,
}

/// Ilova ko'radigan yagona xato turi.
sealed class ApiFailure implements Exception {
  const ApiFailure();
}

/// Tarmoq yo'q, javob kelmadi yoki kutish muddati o'tdi — so'rov bajarilgan-bajarilmagani noma'lum.
final class NetworkFailure extends ApiFailure {
  const NetworkFailure([this.cause]);

  final Object? cause;

  @override
  String toString() => 'NetworkFailure($cause)';
}

/// Qurilma xatosi: kalit chipi yoki xavfsiz ombor javob bermadi (`TIMEOUT`) yoki xato berdi (native kod). Sessiya
/// saqlanadi — keyinroq qayta urinish; kalit yo'qolgani esa (`NO_KEY`) qayta ulanishga olib keladi.
final class DeviceFailure extends ApiFailure {
  const DeviceFailure(this.code);

  final String code;

  @override
  String toString() => 'DeviceFailure($code)';
}

/// Server javobi kutilgan shaklda emas (shartnoma buzilgan) — ilova xatosi sifatida qayd etiladi.
final class ProtocolFailure extends ApiFailure {
  const ProtocolFailure(this.detail);

  final String detail;

  @override
  String toString() => 'ProtocolFailure($detail)';
}

/// Ilova eski — «Yangilang» ekrani (`426 UPDATE_REQUIRED`).
final class UpdateRequiredFailure extends ApiFailure {
  const UpdateRequiredFailure({this.minVersion, this.storeUrl});

  final String? minVersion;
  final String? storeUrl;

  @override
  String toString() => 'UpdateRequiredFailure(min: $minVersion)';
}

/// Sessiya tugadi va qurilma tozalandi — ulanish ekrani.
final class SessionEndedFailure extends ApiFailure {
  const SessionEndedFailure(this.reason);

  final SessionEndReason reason;

  @override
  String toString() => 'SessionEndedFailure(${reason.name})';
}

/// To'siq (TZ E31): sessiya saqlanadi, holat ekrani ko'rsatiladi. `code` — [blockingCodes] dan biri.
final class BlockedFailure extends ApiFailure {
  const BlockedFailure(this.code);

  /// Bu kodlar `403` bilan har qanday so'rovda kelishi mumkin va ilova bo'ylab bitta ekranni ochadi. Boshqa holat
  /// kodi bilan (masalan `409` — rahbar boshqa xodimga ulanish kodi so'raganda, `STAFF_INACTIVE`) — o'sha xodim
  /// haqida, ilova egasining to'sig'i emas: oddiy [RequestFailure].
  static const Set<String> blockingCodes = {
    ApiErrorCode.appDisabled,
    ApiErrorCode.mobilePanelOnly,
    ApiErrorCode.mobileNoAssignment,
    ApiErrorCode.schoolSuspended,
    ApiErrorCode.staffInactive,
  };

  final String code;

  @override
  String toString() => 'BlockedFailure($code)';
}

/// Qayta tasdiq (TZ U62) bo'lmadi: xodim PIN / biometrika oynasini bekor qildi yoki ilova tasdiq oynasini bermagan
/// (`ApiClient.stepUpPrompt`). So'rov serverga yuborilmagan.
final class StepUpCancelledFailure extends ApiFailure {
  const StepUpCancelledFailure();

  @override
  String toString() => 'StepUpCancelledFailure()';
}

/// Juda ko'p urinish (`429`): [retryAfter] dan keyin.
final class RateLimitedFailure extends ApiFailure {
  const RateLimitedFailure({required this.code, this.retryAfter});

  final String code;
  final Duration? retryAfter;

  @override
  String toString() => 'RateLimitedFailure($code, $retryAfter)';
}

/// Forma xatosi: server xabari `"<maydon>: errors.…"` shaklida.
final class ValidationFailure extends ApiFailure {
  const ValidationFailure({required this.message, this.field});

  final String? field;
  final String message;

  @override
  String toString() => 'ValidationFailure($field: $message)';
}

/// Qolgan javoblar: masalan `ACTIVATION_INVALID`, `INVALID_CREDENTIALS`, `CONFLICT`, 5xx.
final class RequestFailure extends ApiFailure {
  const RequestFailure({required this.statusCode, this.code, this.message, this.body = const {}});

  final int statusCode;
  final String? code;
  final String? message;

  /// Javobning qo'shimcha maydonlari (masalan `CLOCK_SKEW` dagi `serverTime`).
  final Map<String, Object?> body;

  bool get isServerError => statusCode >= 500;

  @override
  String toString() => 'RequestFailure($statusCode, $code)';
}

/// Server javobini xato turiga o'giradi.
ApiFailure failureFromResponse(int statusCode, Object? data, {Map<String, List<String>> headers = const {}}) {
  final body = data is Map ? data.map((key, value) => MapEntry('$key', value)) : const <String, Object?>{};
  final code = body['code'] is String ? body['code']! as String : null;
  final message = _message(body['message']);

  if (statusCode == 426 || code == ApiErrorCode.updateRequired) {
    return UpdateRequiredFailure(minVersion: _string(body['minVersion']), storeUrl: _string(body['storeUrl']));
  }
  if (statusCode == 403 && code != null && BlockedFailure.blockingCodes.contains(code)) return BlockedFailure(code);
  if (statusCode == 429) {
    return RateLimitedFailure(code: code ?? ApiErrorCode.rateLimited, retryAfter: _retryAfter(body, headers));
  }
  if (statusCode == 400 && code == ApiErrorCode.validation && message != null) {
    final separator = message.indexOf(': ');
    return separator > 0
        ? ValidationFailure(field: message.substring(0, separator), message: message.substring(separator + 2))
        : ValidationFailure(message: message);
  }
  return RequestFailure(statusCode: statusCode, code: code, message: message, body: body);
}

/// Har qanday dio xatosini [ApiFailure] ga o'giradi (interceptor allaqachon o'girgan bo'lsa — o'zi).
ApiFailure failureFromDio(DioException error) {
  final inner = error.error;
  if (inner is ApiFailure) return inner;
  final response = error.response;
  if (error.type == DioExceptionType.badResponse && response != null) {
    return failureFromResponse(response.statusCode ?? 0, response.data, headers: response.headers.map);
  }
  return NetworkFailure(error.type);
}

String? _string(Object? value) => value is String && value.isNotEmpty ? value : null;

/// NestJS ValidationPipe xabari ro'yxat bo'lishi mumkin — birinchisi olinadi.
String? _message(Object? value) => switch (value) {
  final String text => text,
  final List<Object?> list when list.isNotEmpty => '${list.first}',
  _ => null,
};

Duration? _retryAfter(Map<String, Object?> body, Map<String, List<String>> headers) {
  final seconds = switch (body['retryAfterSeconds']) {
    final num value => value.toInt(),
    _ => int.tryParse(headers['retry-after']?.first ?? ''),
  };
  return seconds == null || seconds < 0 ? null : Duration(seconds: seconds);
}
