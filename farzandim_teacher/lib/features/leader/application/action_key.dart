// Bitta foydalanuvchi amali uchun `Idempotency-Key` (TZ P10): javobi yo'qolgan amal (tarmoq, 5xx) o'sha amal bilan qayta
// yuborilsa — o'sha kalit (server ikkinchi marta bajarmaydi, saqlangan javobni qaytaradi). Amal o'zgarsa yoki server
// kalit bo'yicha saqlaydigan qat'iy xato qaytarsa (400, 404, 409, 422 — `needsNewSubmissionKey`) — yangi kalit.
// Ekran holatida (`State`) yashaydi: ekran yopilsa, kalit ham ketadi.

import 'package:farzandim_teacher/features/leader/data/leader_messages_repository.dart' show needsNewSubmissionKey;
import 'package:parvoz_core/parvoz_core.dart';

final class ActionKey<T extends Object> {
  ({T action, String key})? _current;

  /// [action] uchun kalit: o'sha amal — o'sha kalit, boshqasi — yangi.
  String keyFor(T action) {
    final current = _current;
    if (current != null && current.action == action) return current.key;
    final key = newIdempotencyKey();
    _current = (action: action, key: key);
    return key;
  }

  /// Amal xato bilan tugadi: server xatoni kalit bo'yicha saqlasa — keyingi urinish yangi kalit bilan.
  void settle(ApiFailure failure) {
    if (needsNewSubmissionKey(failure)) _current = null;
  }

  /// Amal bajarildi — keyingisi yangi kalit bilan.
  void clear() => _current = null;
}
