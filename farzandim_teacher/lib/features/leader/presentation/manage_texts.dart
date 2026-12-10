// «Boshqaruv» → To'lovlar (D16), Hisobotlar (D17), Audit (D18) matnlari (o'zbek, lotin). «Ustoz kafolati»: o'qituvchi
// bo'yicha son, reyting yoki faollik yo'q — hisobot sinf va maktab darajasida, auditda oddiy xodim — roli.
//
// Bo'linmaydigan bo'laklar: «5-dekabr», «6-B» (U+2060 chiziqcha yonida), «2 oy», «74 / 100» (U+00A0).

import 'package:farzandim_teacher/core/text/person_name.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart';
import 'package:farzandim_teacher/features/leader/data/leader_messages_repository.dart' show idempotencyInProgress;
import 'package:farzandim_teacher/features/leader/domain/leader_audit.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_payments.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_report.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_message_texts.dart'
    show shortPersonName, tashkentMoment;
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show classLabel, ofTotal;
import 'package:parvoz_core/parvoz_core.dart';

const _nbsp = ' ';
const _wj = '⁠';

const _months = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentabr',
  'oktabr',
  'noyabr',
  'dekabr',
];

/// `YYYY-MM-DD` → «5-dekabr» (boshqa yil — «5-dekabr 2027»); buzuq qiymat — o'zi. Chiziqcha yonida bo'linmaydi.
String dayMonthText(String dayKey, {DateTime? now}) {
  final parts = dayKey.split('-').map(int.tryParse).toList();
  if (parts.length != 3 || parts.any((part) => part == null) || parts[1]! < 1 || parts[1]! > 12) return dayKey;
  final text = '${parts[2]}$_wj-$_wj${_months[parts[1]! - 1]}';
  final year = tashkentWallClock(now ?? DateTime.now()).year;
  return parts[0] == year ? text : '$text$_nbsp${parts[0]}';
}

/// Davr: «1–7-dekabr», «28-noyabr – 4-dekabr»; chorak — «2-chorak · …».
String periodRangeText(LeaderReport report, {DateTime? now}) {
  final first = report.first.split('-');
  final last = report.last.split('-');
  final sameMonth = first.length == 3 && last.length == 3 && first[0] == last[0] && first[1] == last[1];
  final range = sameMonth
      ? '${int.tryParse(first[2]) ?? first[2]}–${dayMonthText(report.last, now: now)}'
      : '${dayMonthText(report.first, now: now)} – ${dayMonthText(report.last, now: now)}';
  final quarter = report.quarterNo;
  return quarter == null ? range : '$quarter$_wj-${_wj}chorak · $range';
}

String periodLabel(ReportPeriod period) => switch (period) {
  ReportPeriod.week => 'Hafta',
  ReportPeriod.month => 'Oy',
  ReportPeriod.quarter => 'Chorak',
};

/// «Riana · 6-B, Doston · 8-B» — ism (familiyasiz) va sinf.
String childrenText(List<PaymentChild> children) => children
    .map((child) {
      final name = givenName(child.name);
      final shown = name.isEmpty ? child.name : name;
      if (child.className.isEmpty) return shown;
      return shown.isEmpty ? classLabel(child.className) : '$shown$_nbsp·$_nbsp${classLabel(child.className)}';
    })
    .where((text) => text.isNotEmpty)
    .join(', ');

/// Ota-ona ismi; server bo'sh bersa — betaraf yozuv.
String guardianTitle(String name) => name.trim().isEmpty ? "Ism ko'rsatilmagan" : name.trim();

/// «2 oy oldindan».
String prepaidText(int months) => '$months${_nbsp}oy oldindan';

// ─── To'lovlar (D16) ──────────────────────────────────────────────────

/// Toshkent bo'yicha joriy oy, bosh harf bilan: «Dekabr».
String monthTitle(DateTime now) {
  final name = _months[tashkentWallClock(now).month - 1];
  return '${name[0].toUpperCase()}${name.substring(1)}';
}

/// Eslatma sanasi o'tmagan oilalar ulushi (0–100): (oilalar − sanasi o'tgan) / oilalar. Oila yo'q — `null`. Bu to'lov
/// emas: platforma to'lov qabul qilmaydi va qarz hisoblamaydi (TZ 4.5) — faqat maktab kiritgan eslatma sanalari.
int? onTimeShare(PaymentSummary summary) {
  if (summary.families <= 0) return null;
  final onTime = (summary.families - summary.overdue).clamp(0, summary.families);
  return (onTime * 100 / summary.families).round();
}

/// «531 / 648 oila muddatida».
String onTimeLine(PaymentSummary summary) {
  final onTime = (summary.families - summary.overdue).clamp(0, summary.families);
  return '${ofTotal(onTime, summary.families)}${_nbsp}oila muddatida';
}

/// «117 sanasi o'tgan · eslatma 5-dekabr» (eng yaqin eslatma bo'lmasa — faqat birinchi qism).
String overdueLine(PaymentSummary summary, {DateTime? now}) {
  final nearest = summary.nearestDate;
  final overdue = "${summary.overdue}${_nbsp}sanasi o'tgan";
  return nearest == null ? overdue : '$overdue$_nbsp· eslatma ${dayMonthText(nearest, now: now)}';
}

String filterLabel(PaymentFilter filter) => switch (filter) {
  PaymentFilter.all => 'Hammasi',
  PaymentFilter.overdue => "Sanasi o'tgan",
  PaymentFilter.dueSoon => 'Yaqinda',
  PaymentFilter.prepaid => 'Oldindan',
  PaymentFilter.paused => "To'xtatilgan",
};

String verificationFilterLabel(VerificationStatus? status) => switch (status) {
  null => 'Hammasi',
  VerificationStatus.open => 'Ochiq',
  VerificationStatus.answered => 'Javob berilgan',
  VerificationStatus.closed => 'Yopilgan',
};

String verificationStatusLabel(VerificationStatus status) => switch (status) {
  VerificationStatus.open => 'Javob kutmoqda',
  VerificationStatus.answered => 'Javob berildi',
  VerificationStatus.closed => 'Yopilgan',
};

GChipKind verificationChipKind(VerificationStatus status) => switch (status) {
  VerificationStatus.open => GChipKind.warn,
  VerificationStatus.answered => GChipKind.info,
  VerificationStatus.closed => GChipKind.neutral,
};

/// Oila holati belgisi (panel bilan bir xil ma'no).
({String label, GChipKind kind}) familyStatus(PaymentFamily family) {
  if (family.paused) return (label: "To'xtatilgan", kind: GChipKind.neutral);
  if (family.overdue) return (label: "Sanasi o'tgan", kind: GChipKind.warn);
  if (family.dueSoon) return (label: 'Yaqinda', kind: GChipKind.info);
  if (family.prepaidMonths > 0) return (label: prepaidText(family.prepaidMonths), kind: GChipKind.ok);
  return (label: 'Faol', kind: GChipKind.neutral);
}

/// Bog'liq eslatma: «Keyingi eslatma: 5-dekabr · 2 oy oldindan» (to'xtatilgan bo'lsa — shuni aytadi).
String reminderLine({required String nextDate, required int prepaidMonths, required bool paused, DateTime? now}) {
  if (paused) return "Eslatma to'xtatilgan";
  final base = 'Keyingi eslatma: ${dayMonthText(nextDate, now: now)}';
  return prepaidMonths > 0 ? '$base · ${prepaidText(prepaidMonths)}' : base;
}

/// Javob kim tomonidan: «Karimova D. · 12.12 · 10:55».
String answeredByLine(PaymentVerification verification, DateTime now) {
  final at = verification.answeredAt;
  final name = verification.answeredByName;
  return [
    if (name != null) shortPersonName(name),
    if (at != null) tashkentMoment(at, now),
  ].join(' · ');
}

/// Javob yoki yopish xatosi — direktor tushunadigan qilib; boshqalari — umumiy matn ([fallback]).
String verificationFailureText(ApiFailure failure, String Function(ApiFailure) fallback) => switch (failure) {
  NetworkFailure() => "Javob kelmadi — amal bajarilgan bo'lishi mumkin. Qayta urinsangiz, ikki marta bajarilmaydi.",
  RequestFailure(code: idempotencyInProgress) => "Amal hali bajarilmoqda — birozdan so'ng ro'yxatni yangilang.",
  RequestFailure(statusCode: 409) => "Bu chek allaqachon yopilgan — ro'yxat yangilandi.",
  RequestFailure(statusCode: 404) => "Chek topilmadi — ro'yxat yangilandi.",
  RequestFailure(statusCode: 403) => 'Chekka javob berish va yopish faqat direktorga ruxsat etilgan.',
  ValidationFailure() => "Javobni tekshiring: matn bo'sh bo'lmasin, sana to'g'ri kiritilsin.",
  RequestFailure(:final isServerError) when isServerError =>
    "Server javob bermadi — amal bajarilgan bo'lishi mumkin. Qayta urinsangiz, ikki marta bajarilmaydi.",
  _ => fallback(failure),
};

/// Chek yana yuborilsa ham server o'sha kalit bilan ikkinchi marta bajarmaydi; natija noma'lum — ro'yxat yangilanadi.
bool verificationOutcomeUnknown(ApiFailure failure) => switch (failure) {
  NetworkFailure() => true,
  RequestFailure(code: idempotencyInProgress) => true,
  RequestFailure(:final isServerError) => isServerError,
  _ => false,
};

// ─── Hisobotlar (D17) ─────────────────────────────────────────────────

/// 0,1 aniqlik, vergul bilan: 94.3 → «94,3%».
String percentText(double value) => '${value.toStringAsFixed(1).replaceAll('.', ',')}%';

/// Oldingi davrga nisbatan farq (foiz punkti): «+1,2%», «−0,8%» (U+2212), teng — «0,0%».
String deltaText(double delta) {
  final rounded = (delta * 10).round() / 10;
  final sign = rounded > 0
      ? '+'
      : rounded < 0
      ? '\u2212'
      : '';
  return '$sign${percentText(rounded.abs())}';
}

/// O'sish — yashil, pasayish — to'q sariq, teng — betaraf.
GChipKind deltaChipKind(double delta) {
  final rounded = (delta * 10).round();
  if (rounded > 0) return GChipKind.ok;
  if (rounded < 0) return GChipKind.warn;
  return GChipKind.neutral;
}

/// Nima bilan solishtirilgani (belgi yonida o'qiladi): «oldingi haftaga nisbatan».
String comparedToText(ReportPeriod period) => switch (period) {
  ReportPeriod.week => 'oldingi haftaga nisbatan',
  ReportPeriod.month => 'oldingi oyga nisbatan',
  ReportPeriod.quarter => 'oldingi chorakka nisbatan',
};

const _weekdays = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];

/// 1 → «Du».
String weekdayShort(int weekday) => weekday >= 1 && weekday <= 7 ? _weekdays[weekday - 1] : '';

String attentionReasonText(AttentionClass item) {
  final parts = [
    for (final reason in item.reasons)
      switch (reason) {
        AttentionReason.lowAttendance => 'Davomat past',
        AttentionReason.lowParentLink =>
          item.parentLinkRate == null ? 'Ota-onalar kam ulangan' : 'Ota-onalar kam ulangan · ${item.parentLinkRate}%',
      },
  ];
  return parts.isEmpty ? "E'tibor talab" : parts.join(' · ');
}

/// Davr bo'yicha belgilar: «12 kechikish · 30 kelmagan · 8 sababli» (nollari tushib qoladi).
String attendanceMarksLine(ReportAttendance attendance) {
  final parts = [
    if (attendance.late > 0) '${attendance.late}${_nbsp}kechikish',
    if (attendance.absent > 0) '${attendance.absent}${_nbsp}kelmagan',
    if (attendance.excused > 0) '${attendance.excused}${_nbsp}sababli',
  ];
  return parts.isEmpty ? "Kechikish va kelmaganlar yo'q" : parts.join(' · ');
}

/// «74 / 100».
String wellbeingText(int value) => '$value$_nbsp/${_nbsp}100';

/// «412 javob · ishtirok 63%».
String careLine(ReportCare care) => [
  if (care.respondents != null) '${care.respondents}${_nbsp}javob',
  if (care.participation != null) 'ishtirok ${care.participation}%',
].join(' · ');

/// Hisob qaysi kungacha: «Hisob 8-dekabrgacha · 5 o'quv kuni».
String reportBasisText(LeaderReport report, {DateTime? now}) {
  final until = report.until;
  if (until == null) return "Bu davrda hali yakunlangan o'quv kuni yo'q.";
  return "Hisob ${dayMonthText(until, now: now)} kuni bilan · ${report.schoolDays}$_nbsp${"o'quv"}${_nbsp}kuni";
}

// ─── Audit (D18) ──────────────────────────────────────────────────────

String auditFilterLabel(AuditFilter filter) => switch (filter) {
  AuditFilter.all => 'Hammasi',
  AuditFilter.sensitive => 'Sezgir',
  AuditFilter.mobile => 'Telefondan',
  AuditFilter.panel => 'Paneldan',
  AuditFilter.system => 'Tizim',
};

GIconData channelIcon(AuditChannel channel) => switch (channel) {
  AuditChannel.mobile => GIcons.deviceMobile,
  AuditChannel.panel => GIcons.laptop,
  AuditChannel.system => GIcons.gearSix,
  AuditChannel.unknown => GIcons.clock,
};

String channelName(AuditChannel channel) => switch (channel) {
  AuditChannel.mobile => 'telefondan',
  AuditChannel.panel => 'paneldan',
  AuditChannel.system => 'tizim',
  AuditChannel.unknown => '',
};

/// Bo'lim belgisi va rangi (panel bo'limlari bilan bir xil nomlar).
({GIconData icon, GHue hue}) auditModuleLook(String module) => switch (module) {
  'MESSAGES' => (icon: GIcons.megaphoneSimple, hue: GHue.blue),
  'REMINDERS' => (icon: GIcons.bell, hue: GHue.gold),
  'ATTENDANCE' => (icon: GIcons.listChecks, hue: GHue.orange),
  'STUDENTS' => (icon: GIcons.student, hue: GHue.sky),
  'GUARDIANS' => (icon: GIcons.usersThree, hue: GHue.teal),
  'STAFF' => (icon: GIcons.users, hue: GHue.teal),
  'CLASSES' => (icon: GIcons.books, hue: GHue.blue),
  'SCHOOL_MODE' => (icon: GIcons.lockKey, hue: GHue.slate),
  'PAYMENTS' => (icon: GIcons.coins, hue: GHue.gold),
  'CARE' => (icon: GIcons.heart, hue: GHue.rose),
  'LEARNING' => (icon: GIcons.bookOpen, hue: GHue.green),
  'ASSESSMENTS' => (icon: GIcons.brain, hue: GHue.sky),
  'SETTINGS' => (icon: GIcons.gearSix, hue: GHue.slate),
  _ => (icon: GIcons.clipboardText, hue: GHue.slate),
};

/// Rol yozuvlari (server oddiy xodim o'rniga beradi) — qisqartirilmaydi.
const _roleLabels = {"O'qituvchi", 'Sinf rahbari', 'Navbatchi', 'Buxgalter', 'Psixolog', 'Xodim'};

/// Kim: o'zi — «Siz»; rahbar ismi — «Raximov J.»; rol va tizim — o'zgarishsiz.
String auditActorText(AuditEntry entry, {String? myName}) {
  final name = entry.actorName.trim();
  if (name.isEmpty) return entry.channel == AuditChannel.system ? 'Tizim' : '—';
  if (myName != null && name == myName.trim()) return 'Siz';
  if (_roleLabels.contains(name) || entry.channel == AuditChannel.system) return name;
  return shortPersonName(name);
}

/// Kun sarlavhasi: «Bugun», «Kecha», «5-dekabr».
String auditDayTitle(DateTime at, DateTime now) {
  final day = tashkentDayKey(at);
  if (day == tashkentDayKey(now)) return 'Bugun';
  if (day == tashkentDayKey(now.subtract(const Duration(days: 1)))) return 'Kecha';
  return dayMonthText(day, now: now);
}
