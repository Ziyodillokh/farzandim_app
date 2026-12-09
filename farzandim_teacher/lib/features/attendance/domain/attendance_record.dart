// Bugungi (yoki o'tgan kun) davomat yozuvi — backend `toRecordView` (attendance-view.ts). Holat (`status`) mantiq uchun
// muhim — noma'lum qiymat xato; manba (`source`) faqat ko'rsatish uchun — server yangi manba qo'shsa ham ro'yxat ochiladi.

import 'package:farzandim_teacher/features/attendance/common/json_fields.dart';
import 'package:farzandim_teacher/features/attendance/common/wire_enum.dart';
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Server `AttendanceStatus`. Ekranda: Keldi, Kechikdi, Kelmadi, Erta ketdi, Sababli.
enum AttendanceStatus { present, late, absent, leftEarly, excused }

extension AttendanceStatusFacts on AttendanceStatus {
  /// Maktabga kelgan (kelgan, kechikkan yoki keyin erta ketgan) — server `attendedRate` bilan bir xil.
  bool get came => switch (this) {
    AttendanceStatus.present || AttendanceStatus.late || AttendanceStatus.leftEarly => true,
    AttendanceStatus.absent || AttendanceStatus.excused => false,
  };
}

/// Yozuv qayerdan: karta, kiosk, QR (eshik), qo'lda yoki tizim («kelmadi» cron'i). [other] — eski ilova bilmaydigan
/// yangi manba (faqat ko'rsatishda «boshqa»; mantiq unga tayanmaydi).
enum AttendanceSource { qr, kiosk, manual, system, card, other }

extension AttendanceSourceFacts on AttendanceSource {
  /// Eshikdan kirish (karta, kiosk yoki QR) — «Sinflarim» halqasi.
  bool get isDoor => switch (this) {
    AttendanceSource.card || AttendanceSource.kiosk || AttendanceSource.qr => true,
    AttendanceSource.manual || AttendanceSource.system || AttendanceSource.other => false,
  };
}

/// Tuzatish tarixi qatori. Sabab ([reason]) va kim tuzatgani ([byStaffId]) faqat tuzatish huquqi bor sinfda keladi —
/// fan o'qituvchisi telefonida `null` (oilaning sababi ko'rinmaydi).
@immutable
final class AttendanceCorrection {
  const AttendanceCorrection({required this.at, required this.from, required this.to, this.reason, this.byStaffId});

  factory AttendanceCorrection.fromJson(Map<String, Object?> json) => AttendanceCorrection(
    at: json.instant('at'),
    from: json.wireEnum('from', AttendanceStatus.values),
    to: json.wireEnum('to', AttendanceStatus.values),
    reason: json.optionalText('reason'),
    byStaffId: json.optionalText('byStaffId'),
  );

  final DateTime at;
  final AttendanceStatus from;
  final AttendanceStatus to;
  final String? reason;
  final String? byStaffId;
}

@immutable
final class AttendanceRecord {
  const AttendanceRecord({
    required this.id,
    required this.date,
    required this.studentId,
    required this.classId,
    required this.status,
    required this.source,
    required this.corrections,
    required this.parentNotified,
    this.inAt,
    this.outAt,
  });

  /// Buzuq javob — [ProtocolFailure].
  factory AttendanceRecord.fromJson(Map<String, Object?> json) => AttendanceRecord(
    id: json.text('id'),
    date: json.dayKey('date'),
    studentId: json.text('studentId'),
    classId: json.textOrEmpty('classId'),
    status: json.wireEnum('status', AttendanceStatus.values),
    source: _source(json['source']),
    corrections: jsonItems(json['corrections'], 'corrections', AttendanceCorrection.fromJson),
    parentNotified: json.flag('parentNotified'),
    inAt: json.optionalHhmm('inAt'),
    outAt: json.optionalHhmm('outAt'),
  );

  final String id;

  /// `YYYY-MM-DD` (Toshkent).
  final String date;
  final String studentId;

  /// Sinfsiz o'quvchida — bo'sh satr.
  final String classId;
  final AttendanceStatus status;
  final AttendanceSource source;

  /// Eng eskisi birinchi.
  final List<AttendanceCorrection> corrections;

  /// Ota-onaga xabar ketganmi.
  final bool parentNotified;

  /// Kirgan / chiqqan vaqti `HH:MM` («Kirdi 07:48»).
  final String? inAt;
  final String? outAt;

  /// Eshikdan kirib kelgan (karta / kiosk / QR) va hali maktabga kelgan deb hisoblanadi.
  bool get enteredByDoor => source.isDoor && status.came;

  static AttendanceSource _source(Object? wire) {
    if (wire is! String || wire.isEmpty) throw const ProtocolFailure('source: string expected');
    return enumFromWire(AttendanceSource.values, wire) ?? AttendanceSource.other;
  }
}
