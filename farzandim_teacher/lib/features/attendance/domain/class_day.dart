// Sinfning bugungi ro'yxati (E17, E18) — `GET /school/attendance/classes/:id/today?order=waiting` (backend
// `AttendanceBoardService.classDay`): «Kutilmoqda» (bugun yozuvi yo'q) yuqorida, ichida ism tartibi. Belgilash
// natijalari (`POST /mark`, `POST /corrections`) ham shu yerda.

import 'package:farzandim_teacher/features/attendance/common/json_fields.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:flutter/foundation.dart';

/// Telefondan tuzatish: bugun va oldingi shuncha o'quv kuni (backend `MOBILE_CORRECTION_SCHOOL_DAYS`). Chegara sinf
/// smenasi kunlari va bayramlarga bog'liq — telefonda bular yo'q, shuning uchun aniq chegarani server aytadi
/// (`403 MOBILE_DATE_LIMIT` → [CorrectionOutsideWindow]); eskisi — faqat Maktab panelida.
const int mobileCorrectionSchoolDays = 3;

/// Tuzatish sababi chegarasi (server `reason ≤ 200`).
const int attendanceReasonMaxLength = 200;

@immutable
final class ClassDayStudent {
  const ClassDayStudent({required this.studentId, required this.name, required this.studentCode, this.record});

  factory ClassDayStudent.fromJson(Map<String, Object?> json) {
    final record = json['record'];
    return ClassDayStudent(
      studentId: json.text('studentId'),
      name: json.text('name'),
      studentCode: json.textOrEmpty('studentCode'),
      record: record == null ? null : AttendanceRecord.fromJson(jsonMap(record, 'record')),
    );
  }

  final String studentId;

  /// «Familiya Ism».
  final String name;

  /// «P-1043».
  final String studentCode;

  /// Bugungi yozuv; `null` — «Kutilmoqda».
  final AttendanceRecord? record;

  ClassDayStudent withRecord(AttendanceRecord? next) =>
      ClassDayStudent(studentId: studentId, name: name, studentCode: studentCode, record: next);
}

@immutable
final class ClassDay {
  const ClassDay({
    required this.date,
    required this.className,
    required this.shiftName,
    required this.isSchoolDay,
    required this.students,
  });

  factory ClassDay.fromJson(Map<String, Object?> json) => ClassDay(
    date: json.dayKey('date'),
    className: json.text('className'),
    shiftName: json.textOrEmpty('shiftName'),
    isSchoolDay: json.flag('schoolDay'),
    students: jsonItems(json['rows'], 'rows', ClassDayStudent.fromJson),
  );

  final String date;
  final String className;
  final String shiftName;

  /// Dam olish kuni / bayram — yozuvlar yo'q, belgilash ko'rsatilmaydi.
  final bool isSchoolDay;

  /// Server tartibi: «Kutilmoqda» yuqorida, keyin ism bo'yicha.
  final List<ClassDayStudent> students;

  ClassDayStudent? student(String studentId) {
    for (final item in students) {
      if (item.studentId == studentId) return item;
    }
    return null;
  }

  /// Yangi nusxa: [studentId] ning yozuvi almashtirilgan.
  ClassDay withRecord(String studentId, AttendanceRecord? record) => ClassDay(
    date: date,
    className: className,
    shiftName: shiftName,
    isSchoolDay: isSchoolDay,
    students: List.unmodifiable(
      students.map((item) => item.studentId == studentId ? item.withRecord(record) : item),
    ),
  );
}

/// Kun hisoblagichlari (backend `DayCounts`): `pending` — hali yozuvi yo'q.
@immutable
final class DayCounts {
  const DayCounts({
    this.present = 0,
    this.late = 0,
    this.absent = 0,
    this.leftEarly = 0,
    this.excused = 0,
    this.pending = 0,
  });

  factory DayCounts.of(Iterable<AttendanceStatus?> statuses) {
    var counts = const DayCounts();
    for (final status in statuses) {
      counts = counts._plus(status);
    }
    return counts;
  }

  final int present;
  final int late;
  final int absent;
  final int leftEarly;
  final int excused;
  final int pending;

  int get total => present + late + absent + leftEarly + excused + pending;

  /// Kelganlar (halqa: «27 / 30 keldi») — kelgan, kechikkan, erta ketgan.
  int get came => present + late + leftEarly;

  DayCounts _plus(AttendanceStatus? status) => DayCounts(
    present: present + (status == AttendanceStatus.present ? 1 : 0),
    late: late + (status == AttendanceStatus.late ? 1 : 0),
    absent: absent + (status == AttendanceStatus.absent ? 1 : 0),
    leftEarly: leftEarly + (status == AttendanceStatus.leftEarly ? 1 : 0),
    excused: excused + (status == AttendanceStatus.excused ? 1 : 0),
    pending: pending + (status == null ? 1 : 0),
  );
}

/// `POST /school/attendance/mark` natijasi (repozitoriy). Boshqa xatolar — `ApiFailure` bo'lib otiladi.
@immutable
sealed class MarkOutcome {
  const MarkOutcome();
}

final class MarkApplied extends MarkOutcome {
  const MarkApplied(this.record);

  final AttendanceRecord record;
}

/// `409 STATUS_CHANGED`: ro'yxat ko'rsatgan holat oraliqda o'zgargan, hech narsa yozilmadi. [current] — joriy yozuv
/// (`null` — hali yozuv yo'q). Ekran shuni ko'rsatadi; xodim yangi holatdan qayta belgilashi mumkin.
final class MarkStatusChanged extends MarkOutcome {
  const MarkStatusChanged(this.current);

  final AttendanceRecord? current;
}

/// `POST /school/attendance/corrections` natijasi (repozitoriy).
@immutable
sealed class CorrectionOutcome {
  const CorrectionOutcome();
}

final class CorrectionApplied extends CorrectionOutcome {
  const CorrectionApplied(this.record);

  final AttendanceRecord record;
}

/// `403 MOBILE_DATE_LIMIT`: sana telefon oynasidan (bugun + [mobileCorrectionSchoolDays] o'quv kuni) eski — panelda.
final class CorrectionOutsideWindow extends CorrectionOutcome {
  const CorrectionOutsideWindow();
}
