// Rahbar qobig'i matnlari (o'zbek, lotin). «Ustoz kafolati»: hech bir matnda o'qituvchi ismi, faollik soni yoki
// kechikkan yo'qlama vaqti yo'q — yo'qlama faqat sinf darajasida.
//
// Bo'linmaydigan bo'laklar: «25 / 29» (U+00A0 — qator «25 /» va «29» ga bo'linmaydi).

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:farzandim_teacher/features/attendance/domain/class_day.dart';
import 'package:farzandim_teacher/features/homework/presentation/homework_texts.dart' show weekdayName;
import 'package:farzandim_teacher/features/leader/domain/leader_attendance.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_home.dart';
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart' show GuardianRelation;
import 'package:farzandim_teacher/features/messages/presentation/thread_texts.dart' show relationLabel;
import 'package:flutter/painting.dart';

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

/// Toshkent soati bo'yicha: «Payshanba, 3-dekabr».
String leaderDateLine(DateTime instant) => '${weekdayName(tashkentWallClock(instant))}, ${leaderDayMonth(instant)}';

/// Toshkent soati bo'yicha: «3-dekabr».
String leaderDayMonth(DateTime instant) {
  final wall = tashkentWallClock(instant);
  return '${wall.day}-${_months[wall.month - 1]}';
}

/// «Xayrli tong» (05–11), «Xayrli kun» (11–17), «Xayrli kech».
String leaderGreeting(DateTime instant) {
  final hour = tashkentWallClock(instant).hour;
  if (hour >= 5 && hour < 11) return 'Xayrli tong';
  if (hour >= 11 && hour < 17) return 'Xayrli kun';
  return 'Xayrli kech';
}

String _two(int value) => value.toString().padLeft(2, '0');

/// Toshkent vaqti «10:13».
String tashkentClock(DateTime instant) {
  final wall = tashkentWallClock(instant);
  return '${_two(wall.hour)}:${_two(wall.minute)}';
}

/// Bo'linmas bo'shliq (U+00A0): son va birlik, «·» oldi.
const nbsp = ' ';

/// « · » — nuqta oldidagi so'z bilan qoladi (U+00A0); qator faqat nuqtadan keyin bo'linadi.
const dot = '$nbsp· ';

/// «618 telefon» — son va birlik bir qatorda.
String countOf(int count, String unit) => '$count$nbsp$unit';

/// «618 / 648» — bo'linmaydi.
String ofTotal(int part, int total) => '$part / $total';

/// «95%»; hech kim belgilanmagan — «—».
String rateText(int? rate) => rate == null ? '—' : '$rate%';

/// 90% dan past — ogohlantiruvchi rang (D04).
const int lowRate = 90;

// ─── Davomat hisoblagichlari (rang + yorliq) ──────────────────────────

const Color presentColor = GColors.success;
final Color lateColor = GHue.orange.icon;
final Color absentColor = GHue.rose.icon;
const Color excusedColor = GColors.sky;
final Color leftEarlyColor = GHue.gold.icon;
const Color pendingColor = Color(0x47FFFFFF);

typedef CountPart = ({int count, String label, Color color});

/// «Maktabda hozir» belgilari (D03): vaqtida, kechikdi, kelmadi, sababli — doim; erta ketgan va belgilanmagan — bor bo'lsa.
List<CountPart> schoolLegend(DayCounts counts) => [
  (count: counts.present, label: 'vaqtida', color: presentColor),
  (count: counts.late, label: 'kechikdi', color: lateColor),
  if (counts.leftEarly > 0) (count: counts.leftEarly, label: 'erta ketdi', color: leftEarlyColor),
  (count: counts.absent, label: 'kelmadi', color: absentColor),
  (count: counts.excused, label: 'sababli', color: excusedColor),
  if (counts.pending > 0) (count: counts.pending, label: 'belgilanmagan', color: pendingColor),
];

/// Sinf yoki maktab qatoridagi izoh: «3 kelmadi · 1 kechikdi»; hamma vaqtida — «Hamma vaqtida keldi».
String countsSummary(DayCounts counts) {
  final parts = [
    if (counts.absent > 0) '${counts.absent} kelmadi',
    if (counts.excused > 0) '${counts.excused} sababli',
    if (counts.late > 0) '${counts.late} kechikdi',
    if (counts.leftEarly > 0) '${counts.leftEarly} erta ketdi',
    if (counts.pending > 0) '${counts.pending} belgilanmagan',
  ];
  return parts.isEmpty ? 'Hamma vaqtida keldi' : parts.join(' · ');
}

// ─── «Diqqat» bandlari (D03) ───────────────────────────────────────────

String attentionTitle(AttentionKind kind) => switch (kind) {
  AttentionKind.emergency => 'Favqulodda rejim yoqilgan',
  AttentionKind.earlyExitPending => "Erta ketish so'rovi",
  AttentionKind.attendanceConflict => 'Davomat ziddiyati',
  AttentionKind.rollcallLate => "Yo'qlama kutilmoqda",
};

GIconData attentionIcon(AttentionKind kind) => switch (kind) {
  AttentionKind.emergency => GIcons.siren,
  AttentionKind.earlyExitPending => GIcons.doorOpen,
  AttentionKind.attendanceConflict => GIcons.warningCircle,
  AttentionKind.rollcallLate => GIcons.listChecks,
};

GHue attentionHue(AttentionKind kind) => switch (kind) {
  AttentionKind.emergency => GHue.rose,
  AttentionKind.earlyExitPending => GHue.gold,
  AttentionKind.attendanceConflict => GHue.orange,
  AttentionKind.rollcallLate => GHue.gold,
};

/// Sinf nomi («7-A») chiziqcha yonida qatorga bo'linmaydi (U+2060 — vaqt oralig'idagi kabi).
String classLabel(String name) => name.replaceAll('-', '\u2060-\u2060');

/// Ko'pi bilan shuncha sinf nomi yoziladi, qolgani «+2».
const int _namedClasses = 3;

/// «2 ta so'rov javob kutmoqda · 7-A, 9-B». Sinf nomlari — bugungi sinflar ro'yxatidan (topilmasa — faqat son).
String attentionSubtitle(AttentionItem item, Map<String, String> classNames) {
  final count = switch (item.kind) {
    AttentionKind.emergency => item.classIds.isEmpty ? 'Butun maktab' : '${item.classIds.length} ta sinf',
    AttentionKind.earlyExitPending => "${item.count} ta so'rov javob kutmoqda",
    AttentionKind.attendanceConflict => '${item.count} ta hal qilinmagan',
    AttentionKind.rollcallLate => '${item.count} ta sinf',
  };
  final names = [
    for (final id in item.classIds)
      if (classNames[id] case final name?) classLabel(name),
  ];
  if (names.isEmpty) return count;
  final shown = names.take(_namedClasses).join(', ');
  final more = names.length > _namedClasses ? ' +${names.length - _namedClasses}' : '';
  return '$count · $shown$more';
}

// ─── Sinf ichida (D05) ────────────────────────────────────────────────

/// Kim yo'q — izoh: sabab yoki holat («Sababsiz», «10:40 da ketdi · Shifokorga»); kelmaganda — oilaga xabar
/// («Sababsiz · ota-onaga xabar ketdi · 08:45», «Sababsiz · ilovasiz oila»).
String missingSubtitle(MissingStudent student) {
  final reason = student.reason;
  return switch (student.status) {
    AttendanceStatus.absent => [reason ?? 'Sababsiz', ?parentReachText(student)].join(dot),
    AttendanceStatus.excused => reason ?? "Sabab ko'rsatilmagan",
    AttendanceStatus.leftEarly => [
      if (student.outAt case final out?) '$out da ketdi' else 'Erta ketdi',
      ?reason,
    ].join(' · '),
    _ => 'Hali belgilanmagan',
  };
}

/// «ota-onaga» chiziqchasi yonida qatorga bo'linmaydi (U+2060, [classLabel] dagi kabi).
const _otaOnaga = 'ota⁠-⁠onaga';

/// Kelmaganning oilasi: xabar yetgan bo'lsa — «ota-onaga xabar ketdi · 08:45» (Toshkent vaqti); hech bir vasiy ilovada
/// bo'lmasa — «ilovasiz oila»; aks holda (ilovada, xabar hali yetmagan yoki eski server) — `null`, hech narsa deyilmaydi.
String? parentReachText(ParentReach student) {
  if (student.parentNotifiedAt case final at?) return '$_otaOnaga xabar ketdi$dot${tashkentClock(at)}';
  if (student.parentApp == false) return 'ilovasiz oila';
  return null;
}

/// Kechikib kelgan (D05): «08:41 da keldi»; vaqt yozilmagan — «Kechikib keldi».
String lateSubtitle(String? inAt) => inAt == null ? 'Kechikib keldi' : '$inAt${nbsp}da keldi';

/// «Davomat» ro'yxati qatori (D04): sinf va holatga qarab — kelgan vaqti yoki oilaga xabar («7-A · 08:41 da keldi»,
/// «7-A · ota-onaga xabar ketdi · 08:45»).
String attendanceRowSubtitle(AttendanceListRow row, AttendanceListStatus status) {
  final detail = switch (status) {
    AttendanceListStatus.late => lateSubtitle(row.inAt),
    AttendanceListStatus.absent => parentReachText(row),
  };
  return [if (row.className.isNotEmpty) classLabel(row.className), ?detail].join(dot);
}

/// O'quvchi ismi; server bo'sh bersa — betaraf yozuv (qator yashirilmaydi).
String nameText(String name) => name.isEmpty ? "Ism ko'rsatilmagan" : name;

/// O'quvchi ismi; server bo'sh bersa — betaraf yozuv (qator yashirilmaydi).
String studentTitle(MissingStudent student) => nameText(student.name);

// ─── «Maktabda hozir» o'zgarishi (D03) ────────────────────────────────

/// O'nlik ulushlar (server bir kasr xonasigacha yaxlitlaydi).
int _tenths(double delta) => (delta * 10).round();

/// Manfiy bo'lmagan foiz 0,1 aniqlikda: «94,3%», butun bo'lsa — kasrsiz («94%»). Kasr — vergul bilan.
String decimalPercentText(double value) {
  final tenths = _tenths(value).abs();
  final fraction = tenths % 10;
  return fraction == 0 ? '${tenths ~/ 10}%' : '${tenths ~/ 10},$fraction%';
}

/// Farq (foiz punkti): «+1,2%», «−3,3%» (U+2212), butun bo'lsa — kasrsiz («+2%»), o'zgarishsiz — «0%». «Maktabda
/// hozir» (D03) va Hisobotlar (D17) belgisi — bir xil ko'rinish.
String signedPercentText(double delta) {
  final tenths = _tenths(delta);
  final sign = tenths > 0
      ? '+'
      : tenths < 0
      ? '−'
      : '';
  return '$sign${decimalPercentText(delta.abs())}';
}

/// Ko'paydi — yashil, kamaydi — to'q sariq, o'zgarmadi — betaraf.
GChipKind deltaKind(double delta) {
  final tenths = _tenths(delta);
  return tenths > 0
      ? GChipKind.ok
      : tenths < 0
      ? GChipKind.warn
      : GChipKind.neutral;
}

/// Kechagi shu soatga nisbatan: «+1,2%», «−3,3%», «+2%», «0%».
String trendText(AttendanceTrend trend) => signedPercentText(trend.delta);

GChipKind trendKind(AttendanceTrend trend) => deltaKind(trend.delta);

/// Ekran o'quvchi uchun: «Kechaga nisbatan 1,2 foiz ko'p». Oldingi o'quv kuni kecha bo'lmasa (dushanba, bayramdan
/// keyin) — «Oldingi o'quv kuniga nisbatan …». [today] — `YYYY-MM-DD`.
String trendSemantics(AttendanceTrend trend, String today) {
  final base = trend.previousDate == _dayBefore(today) ? 'Kechaga nisbatan' : "Oldingi o'quv kuniga nisbatan";
  final tenths = _tenths(trend.delta);
  if (tenths == 0) return "$base o'zgarishsiz";
  final amount = trendText(trend).replaceAll(RegExp('[+−%]'), '');
  return "$base $amount foiz ${tenths > 0 ? "ko'p" : 'kam'}";
}

/// `YYYY-MM-DD` dan bir kun oldingi kun; o'qib bo'lmasa — `null`.
String? _dayBefore(String day) {
  final parsed = DateTime.tryParse('${day}T00:00:00Z');
  if (parsed == null) return null;
  final previous = parsed.subtract(const Duration(days: 1));
  return '${previous.year}-${_two(previous.month)}-${_two(previous.day)}';
}

/// Vasiy: ism; ismi yozilmagan bo'lsa — qarindoshligi («Onasi», «Vasiysi»).
String guardianTitle(GuardianContact guardian) =>
    guardian.name.isEmpty ? relationTitle(guardian.relation) : guardian.name;

/// «Onasi», «Otasi».
String relationTitle(GuardianRelation relation) {
  final label = relationLabel(relation);
  return label.isEmpty ? label : '${label[0].toUpperCase()}${label.substring(1)}';
}

final RegExp _uzMobile = RegExp(r'^\+?998(\d{2})(\d{3})(\d{2})(\d{2})$');

/// «+998 90 123 45 67» (boshqa shakl — o'zgarishsiz). Bo'shliqlar U+00A0 — raqam qatorga bo'linmaydi.
String phoneText(String phone) {
  final match = _uzMobile.firstMatch(phone.replaceAll(RegExp(r'[\s-]'), ''));
  if (match == null) return phone;
  return ['+998', match[1], match[2], match[3], match[4]].join(' ');
}
