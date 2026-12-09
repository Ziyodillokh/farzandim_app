// Erta ketish so'rovi (E20, U32) — `GET /school/attendance/early-exits` (telefonda faqat bugungilar va faqat sinf
// rahbari sinflari; eng yangisi birinchi) va `POST …/early-exits/:id/decision` (backend `attendance-early-exit.service.ts`).
// Qaror javobida ismlar yo'q (`toEarlyExitView`) — ro'yxatdagi yozuvga qo'shiladi ([EarlyExit.withDecision]).

import 'package:farzandim_teacher/features/attendance/common/json_fields.dart';
import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart';
import 'package:farzandim_teacher/features/attendance/common/wire_enum.dart';
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

enum EarlyExitStatus { pending, approved, rejected }

/// Rad etishning tayyor sabablari (ota-onaga ikkinchi qator bo'lib boradi): olib ketuvchi tasdiqlanmadi, maktabga
/// qo'ng'iroq qiling, muhim dars, vaqt mos emas.
enum EarlyExitRejectReason { pickupUnverified, callSchool, importantLesson, timeUnsuitable }

@immutable
final class EarlyExit {
  const EarlyExit({
    required this.id,
    required this.studentId,
    required this.studentName,
    required this.classId,
    required this.className,
    required this.date,
    required this.time,
    required this.reason,
    required this.pickupBy,
    required this.status,
    required this.requestedAt,
    this.decidedAt,
    this.decidedByStaffId,
    this.decidedByName,
    this.rejectReason,
  });

  /// Ro'yxat qatori. Buzuq javob — `ProtocolFailure`.
  factory EarlyExit.fromJson(Map<String, Object?> json) => EarlyExit(
    id: json.text('id'),
    studentId: json.text('studentId'),
    studentName: json.text('studentName'),
    classId: json.textOrEmpty('classId'),
    className: json.textOrEmpty('className'),
    date: json.dayKey('date'),
    time: json.hhmm('time'),
    reason: json.textOrEmpty('reason'),
    pickupBy: json.textOrEmpty('pickupBy'),
    status: json.wireEnum('status', EarlyExitStatus.values),
    requestedAt: json.instant('requestedAt'),
    decidedAt: json.optionalInstant('decidedAt'),
    decidedByStaffId: json.optionalText('decidedByStaffId'),
    decidedByName: json.optionalText('decidedByName'),
    rejectReason: json.optionalWireEnum('rejectReason', EarlyExitRejectReason.values),
  );

  final String id;
  final String studentId;
  final String studentName;
  final String classId;
  final String className;

  /// `YYYY-MM-DD` — telefonda doim bugun.
  final String date;

  /// Ketish vaqti `HH:MM` — «Ketish vaqti 12:00 · 45 daq qoldi».
  final String time;

  /// «Shifokor qabuli».
  final String reason;

  /// «Olib ketadi: Karimov Akmal · otasi».
  final String pickupBy;
  final EarlyExitStatus status;
  final DateTime requestedAt;
  final DateTime? decidedAt;
  final String? decidedByStaffId;
  final String? decidedByName;

  /// Panelda sababsiz rad etilgan bo'lishi mumkin — `null`.
  final EarlyExitRejectReason? rejectReason;

  bool get isPending => status == EarlyExitStatus.pending;

  /// Ketishgacha qolgan daqiqalar (o'tgan — 0).
  int minutesUntilLeave(DateTime now) => minutesLeftUntil(time, now);

  /// Qaror javobi (`toEarlyExitView`, ismlarsiz) bilan yangilangan nusxa. Boshqa yozuv javobi — `ProtocolFailure`.
  EarlyExit withDecision(Map<String, Object?> json) {
    if (json.text('id') != id) throw const ProtocolFailure('early exit decision: id mismatch');
    return EarlyExit(
      id: id,
      studentId: studentId,
      studentName: studentName,
      classId: classId,
      className: className,
      date: date,
      time: time,
      reason: reason,
      pickupBy: pickupBy,
      requestedAt: requestedAt,
      status: json.wireEnum('status', EarlyExitStatus.values),
      decidedAt: json.optionalInstant('decidedAt'),
      decidedByStaffId: json.optionalText('decidedByStaffId'),
      decidedByName: decidedByName,
      rejectReason: json.optionalWireEnum('rejectReason', EarlyExitRejectReason.values),
    );
  }
}

/// Xodim qarori. Telefonda tasdiq — PIN / barmoq izidan keyingi qayta tasdiq imzosi; rad etish — faqat tayyor sabab bilan.
@immutable
sealed class EarlyExitDecision {
  const EarlyExitDecision();

  const factory EarlyExitDecision.approve() = EarlyExitApprove;
  const factory EarlyExitDecision.reject(EarlyExitRejectReason reason) = EarlyExitReject;

  /// `confirm: true` — eski shartnoma (P21a); endi imzoning o'zi tasdiq, maydon zararsiz.
  Map<String, Object?> toJson() => switch (this) {
    EarlyExitApprove() => const {'approve': true, 'confirm': true},
    EarlyExitReject(:final reason) => {'approve': false, 'confirm': true, 'rejectReason': reason.wire},
  };
}

final class EarlyExitApprove extends EarlyExitDecision {
  const EarlyExitApprove();
}

final class EarlyExitReject extends EarlyExitDecision {
  const EarlyExitReject(this.reason);

  final EarlyExitRejectReason reason;
}
