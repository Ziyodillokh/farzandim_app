// 1-dars yo'qlamasi (E23, U37–U39) — `GET /school/attendance/roll-calls/current` va `POST /school/attendance/roll-calls`
// (backend `roll-call.service.ts`, `roll-call.rules.ts`). Ro'yxat eshik ma'lumotidan oldindan to'ldiriladi: eshikdan
// kirgan — «Darsda», kirmagan — «Kelmadi», «Sababli» — o'zgarmaydi; sinfda bugun hech kim eshikdan kirmagan bo'lsa
// (eshik ma'lumoti yo'q) — hamma «Darsda». O'qituvchi faqat istisnolarni belgilaydi.

import 'package:farzandim_teacher/features/attendance/common/json_fields.dart';
import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:flutter/foundation.dart';

/// Maktab rejimi: `auto` — yo'qlama yo'q; `shadow` — faqat qayd etiladi (ekranda «Sinov rejimi — ota-onaga
/// yuborilmaydi»); `rollcall` — natija davomatga yoziladi, «kelmadi» darhol ota-onaga.
enum AbsenceMode { auto, shadow, rollcall }

enum RollCallStatus { open, confirmed }

/// O'quvchi natijasi: Darsda, Kechikdi, Kelmadi, Darsda yo'q (kirgan, lekin darsda emas), Sababli.
enum RollCallOutcome { inClass, late, absent, notInClass, excused }

@immutable
final class RollCallStudent {
  const RollCallStudent({
    required this.id,
    required this.name,
    required this.entered,
    required this.outcome,
    this.recordStatus,
  });

  factory RollCallStudent.fromJson(Map<String, Object?> json) => RollCallStudent(
    id: json.text('id'),
    name: json.text('name'),
    entered: json.flag('entered'),
    outcome: json.wireEnum('outcome', RollCallOutcome.values),
    recordStatus: json.optionalWireEnum('recordStatus', AttendanceStatus.values),
  );

  final String id;
  final String name;

  /// Bugun eshikdan kirgan (karta, kiosk yoki QR).
  final bool entered;

  /// Ochiq yo'qlamada — standart natija (eshikdan); tasdiqlanganda — yakuniy natija.
  final RollCallOutcome outcome;

  /// Bugungi davomat yozuvi holati (yo'q — `null`).
  final AttendanceStatus? recordStatus;

  /// «Sababli» — belgilanmaydi (ekranda qulf belgisi bilan).
  bool get isExcused => outcome == RollCallOutcome.excused;

  /// O'qituvchi qo'ya oladigan belgilar (backend `finalOutcome`): kirgan — Darsda / Darsda yo'q; kirmagan — Darsda /
  /// Kechikdi / Kelmadi; «Sababli» — hech biri.
  List<RollCallOutcome> get allowedMarks {
    if (isExcused) return const [];
    return entered
        ? const [RollCallOutcome.inClass, RollCallOutcome.notInClass]
        : const [RollCallOutcome.inClass, RollCallOutcome.late, RollCallOutcome.absent];
  }
}

@immutable
final class RollCall {
  const RollCall({
    required this.classId,
    required this.className,
    required this.date,
    required this.periodNo,
    required this.lessonStart,
    required this.closesAt,
    required this.status,
    required this.doorData,
    required this.students,
    this.id,
  });

  factory RollCall.fromJson(Map<String, Object?> json) => RollCall(
    id: json.optionalText('id'),
    classId: json.text('classId'),
    className: json.text('className'),
    date: json.dayKey('date'),
    periodNo: json.integer('periodNo'),
    lessonStart: json.hhmm('lessonStart'),
    closesAt: json.hhmm('closesAt'),
    status: json.wireEnum('status', RollCallStatus.values),
    doorData: json.flag('doorData'),
    students: jsonItems(json['students'], 'students', RollCallStudent.fromJson),
  );

  /// Tasdiqlanganda — yo'qlama id; ochiq — `null`.
  final String? id;
  final String classId;
  final String className;
  final String date;
  final int periodNo;
  final String lessonStart;

  /// Oyna yopiladigan vaqt `HH:MM` (Toshkent) — sarlavhadagi «17 daq».
  final String closesAt;
  final RollCallStatus status;

  /// Sinfda bugun kimdir eshikdan kirgan. `false` — eshik ma'lumoti yo'q: hamma standart «Darsda».
  final bool doorData;

  /// Familiya bo'yicha.
  final List<RollCallStudent> students;

  bool get isConfirmed => status == RollCallStatus.confirmed;

  /// «Eshikdan kirmaganlar · 3» (ichida «Sababli» ham).
  List<RollCallStudent> get notEntered => students.where((student) => !student.entered).toList(growable: false);

  /// «Eshikdan kirganlar · 27».
  List<RollCallStudent> get entered => students.where((student) => student.entered).toList(growable: false);

  /// Oyna yopilishigacha qolgan daqiqalar (yuqoriga yaxlitlangan; yopilgan — 0).
  int minutesLeft(DateTime now) => minutesLeftUntil(closesAt, now);

  RollCallStudent? student(String studentId) {
    for (final item in students) {
      if (item.id == studentId) return item;
    }
    return null;
  }
}

@immutable
final class RollCallBoard {
  const RollCallBoard({required this.mode, required this.windowMinutes, required this.items, this.modeChangedAt});

  factory RollCallBoard.fromJson(Map<String, Object?> json) => RollCallBoard(
    mode: json.wireEnum('absenceMode', AbsenceMode.values),
    windowMinutes: json.integer('rollCallWindowMinutes'),
    modeChangedAt: json.optionalInstant('absenceModeChangedAt'),
    items: jsonItems(json['items'], 'items', RollCall.fromJson),
  );

  final AbsenceMode mode;

  /// Oyna uzunligi (15–30 daqiqa).
  final int windowMinutes;
  final DateTime? modeChangedAt;

  /// Men oladigan yo'qlamalar: oyna ochiq yoki bugun tasdiqlangan. `auto` rejimida — bo'sh.
  final List<RollCall> items;

  RollCall? itemFor(String classId) {
    for (final item in items) {
      if (item.classId == classId) return item;
    }
    return null;
  }

  /// «Bugun» kartasi uchun: hali tasdiqlanmagan ochiq yo'qlamalar.
  List<RollCall> get open => items.where((item) => !item.isConfirmed).toList(growable: false);
}

/// Yo'qlama yig'masi — «Tasdiqlash · N kelmadi» va natija ekrani (E23·b): «1 kelmadi — ota-onaga xabar ketdi»,
/// «1 karta tegilmagan — Darsda deb belgilandi», «1 sababli — xabar yuborilmadi».
@immutable
final class RollCallSummary {
  const RollCallSummary({
    required this.total,
    required this.inClass,
    required this.late,
    required this.absent,
    required this.notInClass,
    required this.excused,
    required this.noCardInClass,
    required this.enteredCount,
  });

  /// [outcomeOf] — o'quvchining joriy (belgilangan yoki standart) natijasi.
  factory RollCallSummary.of(RollCall rollCall, RollCallOutcome Function(RollCallStudent student) outcomeOf) {
    int count(RollCallOutcome outcome) => rollCall.students.where((student) => outcomeOf(student) == outcome).length;
    return RollCallSummary(
      total: rollCall.students.length,
      inClass: count(RollCallOutcome.inClass),
      late: count(RollCallOutcome.late),
      absent: count(RollCallOutcome.absent),
      notInClass: count(RollCallOutcome.notInClass),
      excused: count(RollCallOutcome.excused),
      noCardInClass: rollCall.doorData
          ? rollCall.students
                .where((student) => !student.entered && outcomeOf(student) == RollCallOutcome.inClass)
                .length
          : 0,
      enteredCount: rollCall.students.where((student) => student.entered).length,
    );
  }

  final int total;
  final int inClass;
  final int late;

  /// «Tasdiqlash · N kelmadi».
  final int absent;
  final int notInClass;
  final int excused;

  /// Eshikdan kirmagan, lekin «Darsda» deb belgilangan («karta tegilmagan»). Eshik ma'lumoti yo'q sinfda — 0.
  final int noCardInClass;

  /// Halqa: «Eshikdan 27 kirdi · 3 kirmadi».
  final int enteredCount;

  int get notEnteredCount => total - enteredCount;
}
