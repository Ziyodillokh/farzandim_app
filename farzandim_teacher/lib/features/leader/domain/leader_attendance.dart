// Rahbar davomati (TZ U54, dizayn D04, D05):
// - `GET /school/leader/attendance` — bugungi sinflar: kechikkan yo'qlama tepada, keyin eng past foiz (`rate: null` —
//   hech kim belgilanmagan, oxirida). Sinf qatorida sinf rahbari ismi yo'q — yo'qlama kechikishi faqat sinf darajasida
//   («Ustoz kafolati»);
// - `GET /school/leader/attendance/classes/:id` — sinf ichida kim yo'q (kelmagan, sababli, erta ketgan, belgilanmagan),
//   oxirgi tuzatish sababi va vasiylar telefoni (bir bosishda qo'ng'iroq), kechikib kelganlar va kelgan vaqti,
//   kelmaganning oilasiga xabar qachon yetgani va oila ilovadami. Direktor belgilamaydi — faqat ko'radi;
// - `GET /school/leader/attendance/students?status=LATE|ABSENT` — bugun kechikkan yoki kelmaganlar butun maktab
//   bo'yicha (D04 «Kechikdi · 14» / «Kelmadi · 21»), sinf va ism tartibida, sahifalab.
// Hech bir qatorda kim belgilagani yoki sinf rahbari ismi yo'q («Ustoz kafolati»).

import 'package:farzandim_teacher/features/attendance/common/wire_enum.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:farzandim_teacher/features/attendance/domain/class_day.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_home.dart';
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart' show GuardianRelation;
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

@immutable
final class LeaderClassRow {
  const LeaderClassRow({
    required this.classId,
    required this.className,
    required this.shiftName,
    required this.counts,
    required this.rate,
    required this.rollcallLate,
  });

  factory LeaderClassRow.fromJson(Map<String, Object?> json) => LeaderClassRow(
    classId: json.requireString('classId'),
    className: json.requireString('className'),
    shiftName: json.optionalString('shiftName') ?? '',
    counts: dayCountsFromJson(json.requireObject('counts')),
    rate: json.optionalInt('rate'),
    rollcallLate: json.requireBool('rollcallLate'),
  );

  final String classId;
  final String className;
  final String shiftName;
  final DayCounts counts;

  /// `null` — sinfda hali hech kim belgilanmagan.
  final int? rate;

  /// 1-dars tugagan, lekin bugun bitta ham yozuv yo'q (vaqtsiz, o'qituvchi ismisiz).
  final bool rollcallLate;
}

@immutable
final class LeaderAttendance {
  const LeaderAttendance({required this.generatedAt, required this.date, required this.totals, required this.classes});

  factory LeaderAttendance.fromJson(Map<String, Object?> json) => LeaderAttendance(
    generatedAt: json.requireDateTime('generatedAt'),
    date: json.requireString('date'),
    totals: dayCountsFromJson(json.requireObject('totals')),
    // Buzilgan sinf qatori tashlab ketiladi (maktab yig'masi baribir ko'rinadi).
    classes: lenientList(json, 'classes', LeaderClassRow.fromJson),
  );

  final DateTime generatedAt;
  final String date;
  final DayCounts totals;

  /// Server tartibida (eng muammolisi tepada) — ilova qayta tartiblamaydi.
  final List<LeaderClassRow> classes;

  /// «Diqqat» bandlaridagi sinf nomlari uchun.
  Map<String, String> get classNames => {for (final row in classes) row.classId: row.className};
}

@immutable
final class GuardianContact {
  const GuardianContact({required this.name, required this.relation, required this.phone});

  factory GuardianContact.fromJson(Map<String, Object?> json) => GuardianContact(
    // Ismsiz vasiy (faqat telefon yozilgan) ham ko'rsatiladi — ekranda qarindoshligi yoki «Vasiy».
    name: json.optionalString('name') ?? '',
    relation: GuardianRelation.parse(json.optionalString('relation')),
    phone: json.optionalString('phone') ?? '',
  );

  /// Bo'sh — ism yozilmagan.
  final String name;
  final GuardianRelation relation;

  /// Bo'sh — telefon yozilmagan (qo'ng'iroq tugmasi chiqmaydi).
  final String phone;
}

/// Ixtiyoriy vaqt: yo'q yoki buzilgan — `null` (qator baribir ko'rinadi).
DateTime? _lenientInstant(Object? value) => value is String ? DateTime.tryParse(value) : null;

bool? _lenientBool(Object? value) => value is bool ? value : null;

/// Kelmagan o'quvchining oilasi: «ota-onaga xabar ketdi · 08:45» yoki «ilovasiz oila».
abstract interface class ParentReach {
  /// Bugungi «kelmadi» xabari ota-onaga YETKAZILGAN payt; yetkazilmagan yoki eski server — `null`.
  DateTime? get parentNotifiedAt;

  /// Vasiylardan biri Parvoz Parents'da: `true` / `false`; eski server — `null` (hech narsa deyilmaydi).
  bool? get parentApp;
}

@immutable
final class MissingStudent implements ParentReach {
  const MissingStudent({
    required this.studentId,
    required this.name,
    required this.status,
    required this.guardians,
    this.inAt,
    this.outAt,
    this.reason,
    this.parentNotifiedAt,
    this.parentApp,
  });

  factory MissingStudent.fromJson(Map<String, Object?> json) => MissingStudent(
    studentId: json.requireString('studentId'),
    // Ismsiz yozuv ham ko'rsatiladi (kelmagan bola ro'yxatdan yashirinmasin) — ekranda «Ism ko'rsatilmagan».
    name: json.optionalString('name') ?? '',
    // `null` — belgilanmagan. Noma'lum holat (yangi server) ham shunday ko'rsatiladi.
    status: enumFromWire(AttendanceStatus.values, json['status']),
    inAt: json.optionalString('inAt'),
    outAt: json.optionalString('outAt'),
    reason: json.optionalString('reason'),
    guardians: lenientList(json, 'guardians', GuardianContact.fromJson),
    parentNotifiedAt: _lenientInstant(json['parentNotifiedAt']),
    parentApp: _lenientBool(json['parentApp']),
  );

  final String studentId;

  /// Bo'sh — ism yozilmagan.
  final String name;

  /// `absent`, `excused`, `leftEarly` yoki `null` (belgilanmagan).
  final AttendanceStatus? status;

  /// Toshkent `HH:MM`.
  final String? inAt;
  final String? outAt;

  /// Oxirgi tuzatish sababi.
  final String? reason;
  final List<GuardianContact> guardians;

  @override
  final DateTime? parentNotifiedAt;

  @override
  final bool? parentApp;

  /// Qo'ng'iroq qilsa bo'ladigan vasiylar.
  List<GuardianContact> get callable => [
    for (final guardian in guardians)
      if (guardian.phone.isNotEmpty) guardian,
  ];
}

/// Bugun kechikib kelgan (D05 «Kechikdi»): kelgan vaqti bilan.
@immutable
final class LateStudent {
  const LateStudent({required this.studentId, required this.name, this.inAt});

  factory LateStudent.fromJson(Map<String, Object?> json) => LateStudent(
    studentId: json.requireString('studentId'),
    name: json.optionalString('name') ?? '',
    inAt: json.optionalString('inAt'),
  );

  final String studentId;

  /// Bo'sh — ism yozilmagan.
  final String name;

  /// Toshkent `HH:MM`; yozilmagan — `null`.
  final String? inAt;
}

@immutable
final class LeaderClassDay {
  const LeaderClassDay({
    required this.generatedAt,
    required this.classId,
    required this.className,
    required this.date,
    required this.schoolDay,
    required this.counts,
    required this.missing,
    this.late = const [],
  });

  factory LeaderClassDay.fromJson(Map<String, Object?> json) => LeaderClassDay(
    generatedAt: json.requireDateTime('generatedAt'),
    classId: json.requireString('classId'),
    className: json.requireString('className'),
    date: json.requireString('date'),
    schoolDay: json.requireBool('schoolDay'),
    counts: dayCountsFromJson(json.requireObject('counts')),
    // `studentId` siz qator tashlab ketiladi; qolganlari ko'rinadi.
    missing: lenientList(json, 'missing', MissingStudent.fromJson),
    // Eski server `late` bermaydi — bo'lim chiqmaydi.
    late: json['late'] == null ? const [] : lenientList(json, 'late', LateStudent.fromJson),
  );

  final DateTime generatedAt;
  final String classId;
  final String className;
  final String date;

  /// `false` — dam olish yoki bayram: hech kim «yo'q» emas.
  final bool schoolDay;
  final DayCounts counts;

  /// Ism bo'yicha (server tartibi).
  final List<MissingStudent> missing;

  /// Kechikib kelganlar, ism bo'yicha (server tartibi).
  final List<LateStudent> late;
}

/// D04 ro'yxatlari: «Kechikdi» va «Kelmadi».
enum AttendanceListStatus {
  // Dart 3.11 va 3.12 formatterlari oxirgi qiymatdagi `;` ni turlicha qo'yadi (CI — 3.12) — qo'lda.
  // dart format off
  late('LATE'),
  absent('ABSENT');
  // dart format on

  const AttendanceListStatus(this.wire);

  final String wire;
}

/// Butun maktab ro'yxatidagi qator: o'quvchi, sinfi va holatiga qarab — kelgan vaqti yoki oilaga xabar.
@immutable
final class AttendanceListRow implements ParentReach {
  const AttendanceListRow({
    required this.studentId,
    required this.name,
    required this.classId,
    required this.className,
    this.inAt,
    this.parentNotifiedAt,
    this.parentApp,
  });

  factory AttendanceListRow.fromJson(Map<String, Object?> json) => AttendanceListRow(
    studentId: json.requireString('studentId'),
    name: json.optionalString('name') ?? '',
    // Sinfsiz qator ochilmaydi (o'quvchi kartasi sinf ichida) — tashlab ketiladi.
    classId: json.requireString('classId'),
    className: json.optionalString('className') ?? '',
    inAt: json.optionalString('inAt'),
    parentNotifiedAt: _lenientInstant(json['parentNotifiedAt']),
    parentApp: _lenientBool(json['parentApp']),
  );

  final String studentId;

  /// Bo'sh — ism yozilmagan.
  final String name;
  final String classId;
  final String className;

  /// Kechikkanda — Toshkent `HH:MM`.
  final String? inAt;

  @override
  final DateTime? parentNotifiedAt;

  @override
  final bool? parentApp;
}
