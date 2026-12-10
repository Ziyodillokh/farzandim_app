// Yuborishdan oldin: e'lon kimga yetadi va qachon ketadi (`GET /leader/announcements/reach`, yuborish bilan bir xil
// auditoriya qoidalari; doiradan tashqari sinf — 403, yo'q sinf — 400 `audience.classIds`):
// - vasiylarga (`SCHOOL`, `CLASSES`): `guardians` — oluvchi ota-onalar (yuborilgandagi `stats.recipients` bilan bir xil),
//   `linked` (ilovada) + `sms` (ilovasiz — SMS) = `guardians`; `students` — auditoriyadagi o'quvchilar (faqat
//   `includeStudents` bo'lsa oladi); `breakAt` — oddiy e'lon ketadigan tanaffus (Toshkent devor soati "YYYY-MM-DDTHH:mm")
//   yoki `null` — darhol. «Shoshilinch» har doim darhol ketadi (`breakAt` e'tiborsiz);
// - xodimlarga (`STAFF`): `staff` — har biriga o'z tanaffusida, shuning uchun bitta vaqt yo'q.

import 'package:farzandim_teacher/features/leader/domain/leader_announcement.dart';
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Qamrov so'rovi: kimga (sinflar faqat `CLASSES` da, o'quvchilar — faqat vasiylarga).
@immutable
final class AnnouncementAudience {
  const AnnouncementAudience({required this.target, this.classIds = const [], this.includeStudents = false});

  final AnnouncementTarget target;
  final List<String> classIds;
  final bool includeStudents;

  /// Server sxemasi qat'iy: ortiqcha parametr — 400. Sinflar — vergul bilan.
  Map<String, Object?> toQuery() => {
    'target': target.wire,
    if (target == AnnouncementTarget.classes) 'classIds': classIds.join(','),
    if (target.toGuardians) 'includeStudents': includeStudents ? 'true' : 'false',
  };

  @override
  bool operator ==(Object other) =>
      other is AnnouncementAudience &&
      other.target == target &&
      listEquals(other.classIds, classIds) &&
      other.includeStudents == includeStudents;

  @override
  int get hashCode => Object.hash(target, Object.hashAll(classIds), includeStudents);
}

extension AnnouncementDraftAudience on AnnouncementDraft {
  /// Qoralama kimga ketadi (sarlavha, matn va «Shoshilinch» qamrovga ta'sir qilmaydi).
  AnnouncementAudience get audience => AnnouncementAudience(
    target: target,
    classIds: target == AnnouncementTarget.classes ? classIds : const [],
    includeStudents: target.toGuardians && includeStudents,
  );
}

@immutable
sealed class AnnouncementReach {
  const AnnouncementReach();

  factory AnnouncementReach.fromJson(Map<String, Object?> json) {
    final target = AnnouncementTarget.parse(json.requireString('target'));
    if (!target.toGuardians) return StaffReach(staff: _count(json, 'staff'));
    final breakAt = json['breakAt'];
    final at = parseTashkentWallClock(breakAt);
    if (breakAt != null && at == null) throw const ProtocolFailure('breakAt: wall clock expected');
    return GuardianReach(
      guardians: _count(json, 'guardians'),
      linked: _count(json, 'linked'),
      sms: _count(json, 'sms'),
      students: _count(json, 'students'),
      includeStudents: json['includeStudents'] == true,
      breakAt: at,
    );
  }
}

/// Ota-onalarga (butun maktab yoki sinflar).
final class GuardianReach extends AnnouncementReach {
  const GuardianReach({
    required this.guardians,
    required this.linked,
    required this.sms,
    required this.students,
    required this.includeStudents,
    this.breakAt,
  });

  final int guardians;

  /// Ilovasi bor ota-onalar.
  final int linked;

  /// Ilovasiz — SMS bilan oladi.
  final int sms;

  /// Auditoriyadagi o'quvchilar; ular faqat [includeStudents] bo'lsa oladi.
  final int students;
  final bool includeStudents;

  /// Oddiy e'lon ketadigan tanaffus; `null` — darhol.
  final DateTime? breakAt;
}

/// Xodimlarga: har biriga o'z tanaffusida.
final class StaffReach extends AnnouncementReach {
  const StaffReach({required this.staff});

  final int staff;
}

int _count(Map<String, Object?> json, String key) {
  final value = json.requireInt(key);
  if (value < 0) throw ProtocolFailure('$key: non-negative count expected');
  return value;
}
