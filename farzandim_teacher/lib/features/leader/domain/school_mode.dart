// School Mode holati (TZ U57, dizayn D10, D11) — `GET /school/school-mode/overview`: siyosat yoqilganmi, bugungi bayram,
// favqulodda rejim, smenalarning hozirgi bosqichi, telefonlar soni va sinflar (sinf rahbari ismi bilan — «Yangi xodim»
// formasi rahbari bor sinflarni shundan biladi). Favqulodda yoqish / o'chirish javobi — faqat `emergency` qismi.

import 'package:farzandim_teacher/features/leader/domain/leader_home.dart' show lenientList;
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Favqulodda rejim: telefonlardagi cheklov to'xtatilgan (butun maktab yoki sinflar). Muddati — shu kun oxiri (Toshkent):
/// ertasi kuni School Mode o'zi qaytadi.
@immutable
final class EmergencyState {
  const EmergencyState({
    required this.active,
    required this.wholeSchool,
    required this.reason,
    this.classNames = const [],
    this.byName,
    this.at,
    this.until,
  });

  factory EmergencyState.fromJson(Map<String, Object?> json) {
    final names = json['classNames'];
    return EmergencyState(
      active: json.requireBool('active'),
      wholeSchool: json['scope'] != 'CLASS',
      reason: json['reason'] is String ? json['reason']! as String : '',
      classNames: names is List ? List.unmodifiable(names.whereType<String>()) : const [],
      byName: json.optionalString('byName'),
      at: json.optionalDateTime('at'),
      until: json.optionalDateTime('until'),
    );
  }

  static const off = EmergencyState(active: false, wholeSchool: true, reason: '');

  final bool active;

  /// `false` — faqat [classNames] sinflarida.
  final bool wholeSchool;
  final String reason;

  /// Faqat `overview` da keladi (yoqish / o'chirish javobida — bo'sh).
  final List<String> classNames;
  final String? byName;
  final DateTime? at;
  final DateTime? until;
}

/// Smena qo'ng'iroq jadvali bo'yicha hozirgi bosqich (siyosat va favqulodda holatsiz).
enum BellPhaseKind { lesson, recess, before, after, dayOff }

BellPhaseKind? _phaseKind(Object? wire) => switch (wire) {
  'LESSON' => BellPhaseKind.lesson,
  'BREAK' => BellPhaseKind.recess,
  'BEFORE' => BellPhaseKind.before,
  'AFTER' => BellPhaseKind.after,
  'DAY_OFF' => BellPhaseKind.dayOff,
  _ => null,
};

@immutable
final class ShiftNow {
  const ShiftNow({
    required this.name,
    required this.phase,
    required this.restrictedClasses,
    this.periodNo,
    this.startsAt,
    this.endsAt,
  });

  /// Noma'lum bosqich (yangi server, eski ilova) — `null`: smena hisobga olinmaydi.
  static ShiftNow? fromJson(Map<String, Object?> json) {
    final phase = json.requireObject('phase');
    final kind = _phaseKind(phase['kind']);
    if (kind == null) return null;
    return ShiftNow(
      name: json['name'] is String ? json['name']! as String : '',
      phase: kind,
      periodNo: phase.optionalInt('periodNo'),
      startsAt: phase.optionalString('startsAt'),
      endsAt: phase.optionalString('endsAt'),
      restrictedClasses: json.requireInt('restrictedClasses'),
    );
  }

  final String name;
  final BellPhaseKind phase;

  /// Dars (yoki tanaffusdan oldingi dars) raqami.
  final int? periodNo;

  /// `HH:MM` (Toshkent).
  final String? startsAt;
  final String? endsAt;
  final int restrictedClasses;
}

/// Sinf: «Yangi xodim» formasi uchun (rahbari bor-yo'qligi bilan).
@immutable
final class ModeClass {
  const ModeClass({required this.classId, required this.className, this.homeroomName});

  factory ModeClass.fromJson(Map<String, Object?> json) => ModeClass(
    classId: json.requireString('classId'),
    className: json.requireString('className'),
    homeroomName: json.optionalString('homeroomName'),
  );

  final String classId;
  final String className;
  final String? homeroomName;
}

@immutable
final class SchoolModeOverview {
  const SchoolModeOverview({
    required this.now,
    required this.policyEnabled,
    required this.emergency,
    required this.shifts,
    required this.appliedPhones,
    required this.studentPhones,
    required this.restrictedClasses,
    required this.activeExceptions,
    required this.classes,
    this.holidayName,
  });

  factory SchoolModeOverview.fromJson(Map<String, Object?> json) {
    final totals = json.requireObject('totals');
    final devices = totals.requireObject('devices');
    final holiday = json['holiday'];
    return SchoolModeOverview(
      now: json.requireDateTime('now'),
      policyEnabled: json.requireBool('policyEnabled'),
      holidayName: holiday is Map ? jsonObject(holiday, 'holiday').optionalString('name') ?? '' : null,
      emergency: EmergencyState.fromJson(json.requireObject('emergency')),
      shifts: lenientList(json, 'shifts', ShiftNow.fromJson),
      appliedPhones: devices.requireInt('APPLIED'),
      studentPhones: devices.requireInt('total') - devices.requireInt('NO_PHONE'),
      restrictedClasses: totals.requireInt('restrictedClasses'),
      activeExceptions: totals.requireInt('activeExceptions'),
      classes: lenientList(json, 'classes', ModeClass.fromJson),
    );
  }

  /// Javob yig'ilgan payt (internet bo'lmasa — «ma'lumot 10:13 holatida»).
  final DateTime now;

  /// `false` — School Mode maktabda yoqilmagan (panelda yoqiladi).
  final bool policyEnabled;

  /// Bugun bayram bo'lsa — nomi (bo'sh bo'lishi mumkin).
  final String? holidayName;
  final EmergencyState emergency;
  final List<ShiftNow> shifts;

  /// Cheklov hozir qo'llanayotgan telefonlar.
  final int appliedPhones;

  /// Telefoni bor o'quvchilar (ruxsat bermagan va oflayndagilar bilan).
  final int studentPhones;
  final int restrictedClasses;
  final int activeExceptions;
  final List<ModeClass> classes;

  /// Hozir dars yoki tanaffusda bo'lgan smena; bo'lmasa — eng yaqin boshlanadigani; bo'lmasa — birinchisi.
  ShiftNow? get currentShift {
    for (final shift in shifts) {
      if (shift.phase == BellPhaseKind.lesson || shift.phase == BellPhaseKind.recess) return shift;
    }
    final upcoming = [
      for (final shift in shifts)
        if (shift.phase == BellPhaseKind.before) shift,
    ]..sort((a, b) => (a.startsAt ?? '').compareTo(b.startsAt ?? ''));
    return upcoming.firstOrNull ?? shifts.firstOrNull;
  }
}
