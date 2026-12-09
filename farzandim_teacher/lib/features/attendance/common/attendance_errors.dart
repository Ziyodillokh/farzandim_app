// Davomat yo'llarining nomli xatolari. Server ikki shaklda yuboradi (backend `school-errors.ts`):
// - umumiy `code` (`CONFLICT`, `FORBIDDEN`) va nom `message` da: `409 STATUS_CHANGED` (+ `current`), `403 MOBILE_DATE_LIMIT`;
// - nom `code` ning o'zida: `409 ROLLCALL_OFF` / `ROLLCALL_NOT_OPEN` / `ROLLCALL_CLOSED` / `ROLLCALL_TAKEN`.
// Shuning uchun nom ikkala maydonda ham qidiriladi — server keyinchalik bir shaklga o'tsa ham ilova buzilmaydi.

import 'package:parvoz_core/parvoz_core.dart';

abstract final class AttendanceErrorName {
  /// Belgilash: ro'yxat ko'rsatgan holat oraliqda o'zgargan (karta tegildi yoki boshqa xodim belgiladi).
  static const statusChanged = 'STATUS_CHANGED';

  /// Telefonda ruxsat etilgan sanadan tashqarida (tuzatish — bugun + 3 o'quv kuni; erta ketish qarori — faqat bugungi).
  static const mobileDateLimit = 'MOBILE_DATE_LIMIT';

  static const rollCallOff = 'ROLLCALL_OFF';
  static const rollCallNotOpen = 'ROLLCALL_NOT_OPEN';
  static const rollCallClosed = 'ROLLCALL_CLOSED';
  static const rollCallTaken = 'ROLLCALL_TAKEN';

  /// `403` — yo'qlamani endi boshqa xodim oladi (o'rinbosar tayinlandi yoki oluvchi almashdi; P29c).
  static const rollCallTaker = 'rollCall.taker';
}

/// [failure] — shu HTTP holati va shu nomdagi server xatosi (`code` yoki `message` da).
bool isNamedError(ApiFailure failure, int statusCode, String name) =>
    failure is RequestFailure && failure.statusCode == statusCode && (failure.code == name || failure.message == name);

/// `409 CONFLICT` — yozuv oraliqda boshqa joyda (panel, boshqa telefon) hal qilingan: qaror, ziddiyat, ariza.
bool isAlreadyHandled(ApiFailure failure) =>
    failure is RequestFailure && failure.statusCode == 409 && failure.code == ApiErrorCode.conflict;

bool isOutsideMobileWindow(ApiFailure failure) => isNamedError(failure, 403, AttendanceErrorName.mobileDateLimit);
