// Davomat ziddiyati (E23·c, U31, U39) — `GET /school/attendance/conflicts` (bugungi ochiqlar, eng eskisi birinchi,
// joriy yozuv bilan) va `POST …/conflicts/:id/resolve` (backend `attendance-conflict.service.ts`). Faqat sinf rahbari
// (`attendance.correct`). Hal qilish javobida ism va yozuv yo'q — ro'yxatdagi qatorga qo'shiladi.

import 'package:farzandim_teacher/features/attendance/common/json_fields.dart';
import 'package:farzandim_teacher/features/attendance/common/wire_enum.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// `excusedArrival` — «Sababli», lekin kartani tegizdi; `absentArrival` — xodim «Kelmadi» qo'ygan, lekin keldi;
/// `steppedOut` — dars vaqtida maktabdan chiqib ketdi; `notInClass` — eshikdan kirgan, lekin 1-dars yo'qlamasida darsda yo'q.
enum ConflictKind { excusedArrival, absentArrival, steppedOut, notInClass }

enum ConflictStatus { open, resolved }

/// `confirmed` — yozuv shundayligicha; `changed` — holat tuzatildi; `returned` — o'quvchi qaytib kirdi (tizim).
enum ConflictResolutionKind { confirmed, changed, returned }

@immutable
final class AttendanceConflict {
  const AttendanceConflict({
    required this.id,
    required this.kind,
    required this.studentId,
    required this.studentName,
    required this.classId,
    required this.className,
    required this.date,
    required this.time,
    required this.at,
    required this.status,
    this.resolution,
    this.resolvedAt,
    this.parentNotifiedAt,
    this.record,
  });

  factory AttendanceConflict.fromJson(Map<String, Object?> json) {
    final record = json['record'];
    return AttendanceConflict(
      id: json.text('id'),
      kind: json.wireEnum('kind', ConflictKind.values),
      studentId: json.text('studentId'),
      studentName: json.text('studentName'),
      classId: json.textOrEmpty('classId'),
      className: json.textOrEmpty('className'),
      date: json.dayKey('date'),
      time: json.hhmm('time'),
      at: json.instant('at'),
      status: json.wireEnum('status', ConflictStatus.values),
      resolution: json.optionalWireEnum('resolution', ConflictResolutionKind.values),
      resolvedAt: json.optionalInstant('resolvedAt'),
      parentNotifiedAt: json.optionalInstant('parentNotifiedAt'),
      record: record == null ? null : AttendanceRecord.fromJson(jsonMap(record, 'conflict.record')),
    );
  }

  final String id;
  final ConflictKind kind;
  final String studentId;
  final String studentName;
  final String classId;
  final String className;
  final String date;

  /// Hodisa vaqti `HH:MM` — «07:52 da kirgan», «1-dars yo'qlamasi 08:34».
  final String time;
  final DateTime at;
  final ConflictStatus status;
  final ConflictResolutionKind? resolution;
  final DateTime? resolvedAt;

  /// «Darsda yo'q»: ota-onaga xabar ketgan payt (server yozgani); `null` — hali ketmagan yoki eski server bermaydi.
  final DateTime? parentNotifiedAt;

  /// O'quvchining bugungi yozuvi (hal qilishdan oldingi holat); yo'q — `null`.
  final AttendanceRecord? record;

  bool get isOpen => status == ConflictStatus.open;

  /// Hal qilish javobi (`toConflictView`) bilan yangilangan nusxa (ism va yozuv saqlanadi).
  AttendanceConflict withResolution(Map<String, Object?> json) {
    if (json.text('id') != id) throw const ProtocolFailure('conflict resolve: id mismatch');
    return AttendanceConflict(
      id: id,
      kind: kind,
      studentId: studentId,
      studentName: studentName,
      classId: classId,
      className: className,
      date: date,
      time: time,
      at: at,
      record: record,
      status: json.wireEnum('status', ConflictStatus.values),
      resolution: json.optionalWireEnum('resolution', ConflictResolutionKind.values),
      resolvedAt: json.optionalInstant('resolvedAt'),
      parentNotifiedAt: json.optionalInstant('parentNotifiedAt') ?? parentNotifiedAt,
    );
  }
}

/// Sinf rahbari qarori (1–2 bosish): yozuvni tasdiqlash («Topildi — maktabda») yoki holatni tuzatish («Erta ketdi»,
/// «Sababli»). Tuzatishda sabab berilmasa, server uni ziddiyatdan tuzadi.
@immutable
sealed class ConflictResolution {
  const ConflictResolution();

  const factory ConflictResolution.keep() = ConflictKeep;
  const factory ConflictResolution.change(AttendanceStatus status, {String? reason}) = ConflictChange;

  Map<String, Object?> toJson() => switch (this) {
    ConflictKeep() => const <String, Object?>{},
    ConflictChange(:final status, :final reason) => {
      'status': status.wire,
      if (reason != null && reason.trim().isNotEmpty) 'reason': reason.trim(),
    },
  };
}

final class ConflictKeep extends ConflictResolution {
  const ConflictKeep();
}

final class ConflictChange extends ConflictResolution {
  const ConflictChange(this.status, {this.reason});

  final AttendanceStatus status;
  final String? reason;
}
