// «Uy ishi» matnlari — panel bilan bir xil (`school-panel/src/i18n/uz/enums.ts`, `learning.ts`).

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/homework/domain/assignment.dart';
import 'package:farzandim_teacher/features/homework/domain/submission.dart';
import 'package:parvoz_core/parvoz_core.dart';

const _subjects = <String, String>{
  'PRIMARY': "Boshlang'ich ta'lim",
  'NATIVE': 'Ona tili',
  'LITERATURE': 'Adabiyot',
  'UZBEK': "O'zbek tili",
  'RUSSIAN': 'Rus tili',
  'ENGLISH': 'Ingliz tili',
  'FOREIGN_OTHER': 'Boshqa chet tili',
  'MATH': 'Matematika',
  'ALGEBRA': 'Algebra',
  'GEOMETRY': 'Geometriya',
  'PHYSICS': 'Fizika',
  'CHEMISTRY': 'Kimyo',
  'BIOLOGY': 'Biologiya',
  'GEOGRAPHY': 'Geografiya',
  'HISTORY': 'Tarix',
  'LAW': 'Huquq',
  'EDUCATION': 'Tarbiya',
  'INFORMATICS': 'Informatika',
  'TECHNOLOGY': 'Texnologiya',
  'MUSIC': 'Musiqa',
  'ART': "Tasviriy san'at",
  'DRAWING': 'Chizmachilik',
  'PHYSICAL_EDUCATION': 'Jismoniy tarbiya',
  'DEFENSE': 'Chaqiruvgacha tayyorgarlik',
  'ECONOMICS': 'Iqtisodiyot',
  'OTHER': 'Boshqa',
};

/// Noma'lum kalit (yangi server, eski ilova) — kalitning o'zi.
String subjectLabel(String key) => _subjects[key] ?? key;

/// Jadvaldagi fan matni («Matematika», «MATH») [options] dagi qaysi fanga to'g'ri keladi — faqat bittasiga aniq mos
/// kelsa; aks holda `null` (o'qituvchi o'zi tanlaydi, taxmin qilinmaydi).
String? subjectFromLessonText(String lessonSubject, List<String> options) {
  final wanted = _normalized(lessonSubject);
  if (wanted.isEmpty) return null;
  final matches = options.where((key) => _normalized(key) == wanted || _normalized(subjectLabel(key)) == wanted);
  return matches.length == 1 ? matches.single : null;
}

/// Katta-kichik harf, bo'shliqlar va o'zbekcha apostrof turlari (ʻ ʼ ‘ ’ `) farq qilmasin.
String _normalized(String text) =>
    text.trim().toLowerCase().replaceAll(RegExp('[ʻʼ‘’`]'), "'").replaceAll(RegExp(r'\s+'), ' ');

/// «7-A · Matematika» (fan bo'lmasa — faqat sinflar).
String assignmentLine(MyAssignment assignment) {
  final subject = assignment.subjectKey;
  final classes = assignment.classNames.join(', ');
  return subject == null ? classes : '$classes · ${subjectLabel(subject)}';
}

const _weekdays = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba'];

String weekdayName(DateTime day) => _weekdays[day.weekday - 1];

String _two(int value) => value.toString().padLeft(2, '0');

String shortDate(DateTime day) => '${_two(day.day)}.${_two(day.month)}';

DateTime dayOf(DateTime moment) => DateTime(moment.year, moment.month, moment.day);

/// Muddat: «Bugun», «Ertaga», hafta ichida — kun nomi, keyin — sana; o'tgan bo'lsa «Muddati o'tgan».
String dueText(DateTime due, DateTime today) {
  final days = dayOf(due).difference(dayOf(today)).inDays;
  if (days < 0) return "Muddati o'tgan";
  if (days == 0) return 'Bugun';
  if (days == 1) return 'Ertaga';
  if (days < 7) return weekdayName(due);
  return shortDate(due);
}

GChipKind dueChipKind(DateTime due, DateTime today) {
  final days = dayOf(due).difference(dayOf(today)).inDays;
  if (days < 0) return GChipKind.neutral;
  return days <= 1 ? GChipKind.warn : GChipKind.info;
}

String submissionStatusLabel(SubmissionStatus? status) => switch (status) {
  null => 'Topshirmagan',
  SubmissionStatus.submitted => 'Tekshirilmagan',
  SubmissionStatus.accepted => 'Qabul qilindi',
  SubmissionStatus.returned => 'Qaytarildi',
};

GChipKind submissionChipKind(SubmissionStatus? status) => switch (status) {
  null => GChipKind.neutral,
  SubmissionStatus.submitted => GChipKind.info,
  SubmissionStatus.accepted => GChipKind.ok,
  SubmissionStatus.returned => GChipKind.warn,
};

/// Qaytarish sabablari (dizayn E14b) — bolaga ko'rinadi; izoh bilan birga yuboriladi.
const returnReasons = ["To'liq emas", 'Xato bor', "O'qib bo'lmaydi", 'Boshqa topshiriq'];

/// «To'liq emas. 5-misol yechilmagan» — sabab va ixtiyoriy izoh bitta matnda.
String returnNote(String? reason, String comment) {
  final parts = [?reason, if (comment.trim().isNotEmpty) comment.trim()];
  return parts.join('. ');
}

/// Uy ishi amallari xatosi: maktab sozlamasi va qayta yuborilgan ish — alohida matn, qolgani umumiy.
String homeworkFailureText(ApiFailure failure) => switch (failure) {
  RequestFailure(code: HomeworkErrorCode.primaryHomeworkOff) =>
    "Maktabingizda 1–4-sinflarga yozma uy ishi berish o'chirilgan.",
  RequestFailure(statusCode: 403) => 'Bu sinfga bu fandan uy ishi bera olmaysiz — dars yuklamangizni tekshiring.',
  _ when isResubmitted(failure) => "O'quvchi ishni qayta yubordi — ro'yxat yangilandi, ishni qayta oching.",
  _ => failureText(failure),
};
