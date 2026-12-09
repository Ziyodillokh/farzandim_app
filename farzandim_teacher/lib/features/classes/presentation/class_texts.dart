// «Sinflarim» ekranlari matnlari va belgilari (o'zbek, lotin): davomat holatlari (nomi, ikon, rang), fan nomlari,
// o'quvchi qatori izohi va amal natijasi xabarlari. Bir joyda — E16, E17, E18 va tuzatish varag'i bir xil gapirsin.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/class_day_controller.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:farzandim_teacher/features/attendance/domain/class_day.dart';
import 'package:farzandim_teacher/features/attendance/domain/teacher_class.dart';
import 'package:farzandim_teacher/features/homework/presentation/homework_texts.dart';
import 'package:flutter/widgets.dart';

/// Sinf rahbari belgilaydigan holatlar (E18 tugmalari va tuzatish varag'i). «Erta ketdi» — erta ketish oqimida.
const List<AttendanceStatus> markableStatuses = [
  AttendanceStatus.present,
  AttendanceStatus.late,
  AttendanceStatus.absent,
  AttendanceStatus.excused,
];

/// «Kutilmoqda» (bugun hali yozuv yo'q).
const String waitingLabel = 'Kutilmoqda';
const GIconData waitingIcon = GIcons.hourglassMedium;

extension AttendanceStatusLook on AttendanceStatus {
  /// Tugma va belgi: «Keldi».
  String get label => switch (this) {
    AttendanceStatus.present => 'Keldi',
    AttendanceStatus.late => 'Kechikdi',
    AttendanceStatus.absent => 'Kelmadi',
    AttendanceStatus.excused => 'Sababli',
    AttendanceStatus.leftEarly => 'Erta ketdi',
  };

  /// Sanoq belgisi: «26 keldi».
  String countLabel(int count) => '$count ${label.toLowerCase()}';

  GIconData get icon => switch (this) {
    AttendanceStatus.present => GIcons.checkCircle,
    AttendanceStatus.late => GIcons.clock,
    AttendanceStatus.absent => GIcons.xCircle,
    AttendanceStatus.excused => GIcons.sealCheck,
    AttendanceStatus.leftEarly => GIcons.doorOpen,
  };

  GHue get hue => switch (this) {
    AttendanceStatus.present => GHue.green,
    AttendanceStatus.late => GHue.orange,
    AttendanceStatus.absent => GHue.rose,
    AttendanceStatus.excused => GHue.sky,
    AttendanceStatus.leftEarly => GHue.gold,
  };

  GChipKind get chipKind => switch (this) {
    AttendanceStatus.present => GChipKind.ok,
    AttendanceStatus.late || AttendanceStatus.leftEarly => GChipKind.warn,
    AttendanceStatus.absent => GChipKind.sos,
    AttendanceStatus.excused => GChipKind.info,
  };
}

/// O'quvchi holati belgisi; [status] `null` — «Kutilmoqda».
GChip statusChip(AttendanceStatus? status) => status == null
    ? const GChip(label: waitingLabel, icon: waitingIcon)
    : GChip(label: status.label, icon: status.icon, kind: status.chipKind);

/// E18 tepasidagi sanoq belgilari: faqat noldan katta holatlar, «Kutilmoqda» oxirida.
List<GChip> dayCountChips(DayCounts counts) => [
  for (final (status, count) in [
    (AttendanceStatus.present, counts.present),
    (AttendanceStatus.late, counts.late),
    (AttendanceStatus.absent, counts.absent),
    (AttendanceStatus.excused, counts.excused),
    (AttendanceStatus.leftEarly, counts.leftEarly),
  ])
    if (count > 0) GChip(label: status.countLabel(count), icon: status.icon, kind: status.chipKind),
  if (counts.pending > 0) GChip(label: '${counts.pending} kutilmoqda', icon: waitingIcon),
];

/// Kelganlar: «27 / 30 keldi».
String cameLabel(DayCounts counts) => '${counts.came} / ${counts.total} keldi';

/// Sinfdagi fanlar: «Matematika, Fizika» (nomlar — «Uy ishi» bilan bir lug'at).
String subjectsText(TeacherClass item) => item.subjects.map(subjectLabel).join(', ');

/// Sinfdagi vazifa (rahbarlikdan tashqari): fanlar yoki «Fan o'qituvchisi»; faqat rahbar bo'lsa — bo'sh.
String teachingText(TeacherClass item) {
  final subjects = subjectsText(item);
  if (subjects.isNotEmpty) return subjects;
  return item.isTeaching ? "Fan o'qituvchisi" : '';
}

const String homeroomLabel = 'Sinf rahbari';

/// «Familiya Ism» → «FI» (harf emas, grafema — «Oʻ» ham bitta belgi).
String initialsOf(String name) {
  final letters = name.split(' ').where((part) => part.isNotEmpty).take(2).map((part) => part.characters.first);
  final text = letters.join().toUpperCase();
  return text.isEmpty ? '•' : text;
}

/// Avatar rangi o'quvchiga bog'liq va doimiy (ro'yxat yangilanganda almashib ketmaydi).
GHue avatarHueOf(String studentId) {
  const hues = [GHue.blue, GHue.teal, GHue.gold];
  final sum = studentId.codeUnits.fold<int>(0, (total, unit) => total + unit);
  return hues[sum % hues.length];
}

/// Kutilayotgan o'quvchi izohi.
const String waitingSubtitle = 'Eshikdan kirmagan';
const String savingSubtitle = 'Saqlanmoqda…';

/// Belgilangan o'quvchi izohi: «Kirdi 07:48», «Kirdi 08:04 · qo'lda», «Chiqdi 12:05 · tuzatilgan».
String recordSubtitle(AttendanceRecord record) {
  final parts = [
    if (record.inAt != null) 'kirdi ${record.inAt}',
    if (record.outAt != null) 'chiqdi ${record.outAt}',
    if (record.source == AttendanceSource.manual) "qo'lda",
    if (record.source == AttendanceSource.system) 'avtomatik',
    if (record.corrections.isNotEmpty) 'tuzatilgan',
  ];
  if (parts.isEmpty) return record.status.label;
  final text = parts.join(' · ');
  return '${text.characters.first.toUpperCase()}${text.characters.skip(1)}';
}

/// Ro'yxat qatori izohi: yuborilayotgan belgi, yozuv yoki «Eshikdan kirmagan».
String entrySubtitle(ClassDayEntry entry) {
  if (entry.isSaving) return savingSubtitle;
  final record = entry.student.record;
  return record == null ? waitingSubtitle : recordSubtitle(record);
}

/// `YYYY-MM-DD` → «09.12.2026».
String dayText(String dayKey) {
  final parts = dayKey.split('-');
  return parts.length == 3 ? '${parts[2]}.${parts[1]}.${parts[0]}' : dayKey;
}

/// 409 `STATUS_CHANGED`: ro'yxat ko'rsatgan holat oraliqda o'zgargan (karta tegildi yoki boshqa xodim belgiladi).
String staleMarkText(String name, AttendanceRecord? current) {
  if (current == null) return "Yangilandi: $name hali belgilanmagan. Kerak bo'lsa qayta belgilang.";
  final door = current.source.isDoor ? ' (eshikdan)' : '';
  return "Yangilandi: $name — «${current.status.label}»$door. Kerak bo'lsa qayta belgilang.";
}

/// Telefonda tuzatish muddati o'tgan (`403 MOBILE_DATE_LIMIT`).
const String outsideWindowText =
    "Bu kunni telefonda tuzatib bo'lmaydi — telefondan faqat bugun va oldingi 3 o'quv kuni. Maktab panelida tuzating.";
