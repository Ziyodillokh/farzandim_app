// «Sababli» ariza (E24, U35) — ota-ona yuboradi, sinf rahbari ko'radi: `GET /school/attendance/absence-notices`
// (telefonda — kutilayotganlar va so'nggi 14 kunda tugaganlar; kutilayotganlar birinchi), `POST …/:id/decision`
// (tasdiq — 1 bosish; rad etish — sabab bilan), `POST …/:id/certificate` («ma'lumotnoma ko'rildi»). Backend
// `absence-notices.service.ts`, `absence-notice-view.ts`. Ota-ona izohi faqat shu sinf rahbariga keladi.

import 'package:farzandim_teacher/features/attendance/common/json_fields.dart';
import 'package:flutter/foundation.dart';

/// Kasallik, oilaviy, boshqa.
enum AbsenceNoticeReason { illness, family, other }

enum AbsenceNoticeStatus { pending, confirmed, rejected }

enum NoticeHistoryKind { submitted, confirmed, rejected, certificateSeen }

/// Kim: ota-ona, sinf rahbari yoki boshqa xodim (admin — «Maktab»).
enum NoticeActor { parent, homeroom, school }

/// Rad etish sababi chegarasi (server `ABSENCE_REJECT_REASON_MAX`).
const int absenceRejectReasonMaxLength = 200;

@immutable
final class NoticeHistoryEntry {
  const NoticeHistoryEntry({required this.kind, required this.at, this.by});

  factory NoticeHistoryEntry.fromJson(Map<String, Object?> json) => NoticeHistoryEntry(
    kind: json.wireEnum('kind', NoticeHistoryKind.values),
    at: json.instant('at'),
    by: json.optionalWireEnum('by', NoticeActor.values),
  );

  final NoticeHistoryKind kind;
  final DateTime at;
  final NoticeActor? by;
}

@immutable
final class AbsenceNotice {
  const AbsenceNotice({
    required this.id,
    required this.studentId,
    required this.studentName,
    required this.className,
    required this.fromDate,
    required this.toDate,
    required this.reason,
    required this.status,
    required this.submittedAt,
    required this.history,
    this.classId,
    this.decidedAt,
    this.rejectReason,
    this.certificateSeenAt,
    this.note,
    this.guardianName,
    this.decidedByName,
    this.certificateSeenByName,
  });

  factory AbsenceNotice.fromJson(Map<String, Object?> json) => AbsenceNotice(
    id: json.text('id'),
    studentId: json.text('studentId'),
    studentName: json.text('studentName'),
    classId: json.optionalText('classId'),
    className: json.textOrEmpty('className'),
    fromDate: json.dayKey('fromDate'),
    toDate: json.dayKey('toDate'),
    reason: json.wireEnum('reason', AbsenceNoticeReason.values),
    status: json.wireEnum('status', AbsenceNoticeStatus.values),
    submittedAt: json.instant('submittedAt'),
    decidedAt: json.optionalInstant('decidedAt'),
    rejectReason: json.optionalText('rejectReason'),
    certificateSeenAt: json.optionalInstant('certificateSeenAt'),
    note: json.optionalText('note'),
    guardianName: json.optionalText('guardianName'),
    decidedByName: json.optionalText('decidedByName'),
    certificateSeenByName: json.optionalText('certificateSeenByName'),
    history: jsonItems(json['history'], 'history', NoticeHistoryEntry.fromJson),
  );

  final String id;
  final String studentId;
  final String studentName;
  final String? classId;
  final String className;

  /// O'quv kunlari oralig'i `YYYY-MM-DD` (bir kun — ikkalasi teng).
  final String fromDate;
  final String toDate;
  final AbsenceNoticeReason reason;
  final AbsenceNoticeStatus status;

  /// Sarlavhadagi «07:40».
  final DateTime submittedAt;
  final DateTime? decidedAt;
  final String? rejectReason;
  final DateTime? certificateSeenAt;

  /// Ota-ona izohi — faqat shu sinf rahbariga («Faqat sinf rahbari ko'radi»); boshqalarga `null`.
  final String? note;

  /// Yuborgan vasiy («onasi yubordi»).
  final String? guardianName;
  final String? decidedByName;
  final String? certificateSeenByName;
  final List<NoticeHistoryEntry> history;

  bool get isPending => status == AbsenceNoticeStatus.pending;

  /// Faol (kutilmoqda yoki tasdiqlangan) — shu kunlarga «kelmadi» ketmaydi («Kelmadi» xabari to'xtatilgan).
  bool get isActive => status != AbsenceNoticeStatus.rejected;

  bool get isSingleDay => fromDate == toDate;
  bool get certificateSeen => certificateSeenAt != null;

  /// [day] (`YYYY-MM-DD`) shu ariza oralig'ida.
  bool covers(String day) => fromDate.compareTo(day) <= 0 && toDate.compareTo(day) >= 0;
}

/// Sinf rahbari qarori.
@immutable
sealed class AbsenceNoticeDecision {
  const AbsenceNoticeDecision();

  const factory AbsenceNoticeDecision.approve() = AbsenceNoticeApprove;
  const factory AbsenceNoticeDecision.reject(String reason) = AbsenceNoticeReject;

  Map<String, Object?> toJson() => switch (this) {
    AbsenceNoticeApprove() => const {'approve': true},
    AbsenceNoticeReject(:final reason) => {'approve': false, 'rejectReason': reason.trim()},
  };
}

final class AbsenceNoticeApprove extends AbsenceNoticeDecision {
  const AbsenceNoticeApprove();
}

/// Sabab ota-ona ilovasida ko'rinadi (≤ [absenceRejectReasonMaxLength]).
final class AbsenceNoticeReject extends AbsenceNoticeDecision {
  const AbsenceNoticeReject(this.reason);

  final String reason;
}
