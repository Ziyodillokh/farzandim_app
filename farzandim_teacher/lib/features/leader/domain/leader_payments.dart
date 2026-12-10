// Rahbar «To'lovlar»i (TZ U60, dizayn D16): oy holati, oilalar va ota-ona yuborgan cheklar. Shakl — backend
// `leader-views.ts` (oq ro'yxat). Summa yo'q: platforma to'lov qabul qilmaydi va qarz hisoblamaydi (TZ 4.5) — faqat
// maktab tasdiqlagan eslatma sanalari. Ilova faqat server bergan maydonlarni ko'rsatadi.

import 'package:farzandim_teacher/features/leader/domain/leader_home.dart' show lenientList;
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Oilalar ro'yxati filtri (panel bilan bir xil).
enum PaymentFilter {
  // Dart 3.11 va 3.12 formatterlari oxirgi qiymatdagi `;` ni turlicha qo'yadi (CI — 3.12) — qo'lda.
  // dart format off
  all('ALL'),
  overdue('OVERDUE'),
  dueSoon('DUE_SOON'),
  prepaid('PREPAID'),
  paused('PAUSED');
  // dart format on

  const PaymentFilter(this.wire);

  final String wire;
}

/// Chek so'rovi holati.
enum VerificationStatus {
  // Dart 3.11 va 3.12 formatterlari oxirgi qiymatdagi `;` ni turlicha qo'yadi (CI — 3.12) — qo'lda.
  // dart format off
  open('OPEN'),
  answered('ANSWERED'),
  closed('CLOSED');
  // dart format on

  const VerificationStatus(this.wire);

  final String wire;

  /// Noma'lum qiymat — ochiq (server ham shunday qiladi: `toVerificationStatus`).
  static VerificationStatus parse(Object? value) =>
      values.firstWhere((status) => status.wire == value, orElse: () => VerificationStatus.open);
}

/// Oila farzandi: ism va sinf.
@immutable
final class PaymentChild {
  const PaymentChild({required this.name, required this.className});

  factory PaymentChild.fromJson(Map<String, Object?> json) =>
      PaymentChild(name: json.optionalString('name') ?? '', className: json.optionalString('className') ?? '');

  final String name;
  final String className;
}

List<PaymentChild> _children(Map<String, Object?> json) => lenientList(json, 'children', PaymentChild.fromJson);

/// Oy holati: eslatmalar ko'rsatkichlari va javob kutayotgan cheklar.
@immutable
final class PaymentSummary {
  const PaymentSummary({
    required this.families,
    required this.dueSoon,
    required this.overdue,
    required this.prepaid,
    required this.paused,
    required this.dueSoonDays,
    required this.openVerifications,
    this.nearestDate,
  });

  factory PaymentSummary.fromJson(Map<String, Object?> json) => PaymentSummary(
    families: json.requireInt('families'),
    dueSoon: json.requireInt('dueSoon'),
    overdue: json.requireInt('overdue'),
    prepaid: json.requireInt('prepaid'),
    paused: json.requireInt('paused'),
    dueSoonDays: json.optionalInt('dueSoonDays') ?? 30,
    openVerifications: json.optionalInt('openVerifications') ?? 0,
    nearestDate: json.optionalString('nearestDate'),
  );

  /// Eslatma jadvalidagi oilalar.
  final int families;
  final int dueSoon;
  final int overdue;
  final int prepaid;
  final int paused;

  /// «Yaqinda» — shuncha kun ichida.
  final int dueSoonDays;
  final int openVerifications;

  /// Eng yaqin (bugun yoki keyin) eslatma kuni, `YYYY-MM-DD`.
  final String? nearestDate;

  int countOf(PaymentFilter filter) => switch (filter) {
    PaymentFilter.all => families,
    PaymentFilter.overdue => overdue,
    PaymentFilter.dueSoon => dueSoon,
    PaymentFilter.prepaid => prepaid,
    PaymentFilter.paused => paused,
  };
}

/// Oila (eslatma) qatori.
@immutable
final class PaymentFamily {
  const PaymentFamily({
    required this.id,
    required this.guardianName,
    required this.children,
    required this.nextDate,
    required this.prepaidMonths,
    required this.paused,
    required this.dueSoon,
    required this.overdue,
    required this.openVerifications,
  });

  factory PaymentFamily.fromJson(Map<String, Object?> json) => PaymentFamily(
    id: json.requireString('id'),
    guardianName: json.optionalString('guardianName') ?? '',
    children: _children(json),
    nextDate: json.requireString('nextDate'),
    prepaidMonths: json.optionalInt('prepaidMonths') ?? 0,
    paused: json['paused'] == true,
    dueSoon: json['dueSoon'] == true,
    overdue: json['overdue'] == true,
    openVerifications: json.optionalInt('openVerifications') ?? 0,
  );

  final String id;
  final String guardianName;
  final List<PaymentChild> children;

  /// Keyingi eslatma kuni, `YYYY-MM-DD`.
  final String nextDate;
  final int prepaidMonths;
  final bool paused;
  final bool dueSoon;
  final bool overdue;
  final int openVerifications;
}

/// Ota-ona yuborgan chek («to'ladim, tekshiring»).
@immutable
final class PaymentVerification {
  const PaymentVerification({
    required this.id,
    required this.guardianName,
    required this.children,
    required this.message,
    required this.createdAt,
    required this.status,
    required this.hasReceipt,
    required this.nextDate,
    required this.prepaidMonths,
    required this.paused,
    this.answer,
    this.answeredByName,
    this.answeredAt,
  });

  factory PaymentVerification.fromJson(Map<String, Object?> json) {
    final payment = json.requireObject('payment');
    return PaymentVerification(
      id: json.requireString('id'),
      guardianName: json.optionalString('guardianName') ?? '',
      children: _children(json),
      message: json.optionalString('message') ?? '',
      createdAt: json.requireDateTime('createdAt'),
      status: VerificationStatus.parse(json['status']),
      answer: json.optionalString('answer'),
      answeredByName: json.optionalString('answeredByName'),
      answeredAt: json.optionalDateTime('answeredAt'),
      hasReceipt: json['hasReceipt'] == true,
      nextDate: payment.requireString('nextDate'),
      prepaidMonths: payment.optionalInt('prepaidMonths') ?? 0,
      paused: payment['paused'] == true,
    );
  }

  final String id;
  final String guardianName;
  final List<PaymentChild> children;
  final String message;
  final DateTime createdAt;
  final VerificationStatus status;
  final String? answer;
  final String? answeredByName;
  final DateTime? answeredAt;

  /// Chek rasmi bor — faqat backend orqali (`.../verifications/:id/receipt`), saqlash havolasi telefonga chiqmaydi.
  final bool hasReceipt;

  /// Bog'liq eslatma: keyingi kun (`YYYY-MM-DD`), oldindan to'langan oylar, to'xtatilganmi.
  final String nextDate;
  final int prepaidMonths;
  final bool paused;

  bool get canAnswer => status != VerificationStatus.closed;
}

/// Direktor javobi: matn va ixtiyoriy yangi eslatma sanasi (to'lov tasdig'i).
@immutable
final class VerificationAnswer {
  const VerificationAnswer({required this.text, this.newDate});

  final String text;

  /// `YYYY-MM-DD`; `null` — sana o'zgarmaydi.
  final String? newDate;

  Map<String, Object?> toJson() => {'text': text, 'newDate': newDate};

  @override
  bool operator ==(Object other) => other is VerificationAnswer && other.text == text && other.newDate == newDate;

  @override
  int get hashCode => Object.hash(text, newDate);
}
