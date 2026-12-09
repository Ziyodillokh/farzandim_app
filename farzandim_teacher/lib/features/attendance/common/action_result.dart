// Ekran amali natijasi (belgilash, qaror, ziddiyatni hal qilish): vidjet faqat shu yopiq turlarni ko'radi — umumiy
// «xato» o'rniga nima bo'lgani aniq (masalan, qayta tasdiq oynasini yopish xato emas, xabar ko'rsatilmaydi).

import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Amal yuborilmagan sabab (server chaqirilmadi).
enum ActionSkip {
  /// Shu yozuv bo'yicha so'rov ketyapti (ikki marta bosish).
  busy,

  /// Holat allaqachon shunday.
  unchanged,

  /// Sabab majburiy (mavjud holatni o'zgartirish, rad etish).
  reasonRequired,

  /// Sabab juda uzun.
  reasonTooLong,

  /// Ekran ma'lumoti hali yuklanmagan yoki yozuv ro'yxatda yo'q.
  notFound,
}

@immutable
sealed class ActionResult<T> {
  const ActionResult();
}

/// Bajarildi — [value] serverning javobi.
final class ActionDone<T> extends ActionResult<T> {
  const ActionDone(this.value);

  final T value;
}

/// Oraliqda boshqa joyda o'zgargan (409): ekran endi joriy holatni ko'rsatadi, xodim qayta urinishi mumkin.
/// [current] — server bergan joriy qiymat (belgilashda `null` — o'quvchida hali yozuv yo'q, «Kutilmoqda»).
final class ActionStale<T> extends ActionResult<T> {
  const ActionStale([this.current]);

  final T? current;
}

/// Xodim qayta tasdiq (PIN / barmoq izi) oynasini yopdi — so'rov ketmadi; xato emas, xabar ko'rsatilmaydi.
final class ActionCancelled<T> extends ActionResult<T> {
  const ActionCancelled();
}

/// Telefonda ruxsat etilgan sanadan tashqarida (`403 MOBILE_DATE_LIMIT`) — faqat Maktab panelida.
final class ActionOutsideWindow<T> extends ActionResult<T> {
  const ActionOutsideWindow();
}

/// Yuborilmadi ([reason]).
final class ActionSkipped<T> extends ActionResult<T> {
  const ActionSkipped(this.reason);

  final ActionSkip reason;
}

/// Server yoki tarmoq xatosi: ekran oldingi holatga qaytgan, xodim qayta urinishi mumkin.
final class ActionFailed<T> extends ActionResult<T> {
  const ActionFailed(this.failure);

  final ApiFailure failure;
}
