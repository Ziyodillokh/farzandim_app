// «Dars jadvali» va «Haftalik jadval» matnlari (o'zbek, lotin): hafta kunlari, katak xatolari, saqlash natijasi,
// o'rinbosar xatolari (server `maydon: errors.substitution.*` — panel `i18n/uz/errors.ts` bilan bir xil).
//
// Bo'linmaydigan bo'laklar: «09:00–09:45» (U+2060 — so'z bog'lovchi), «3 ta» (U+00A0).

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show dot, nbsp;
import 'package:farzandim_teacher/features/leader/presentation/manage_texts.dart' show dayMonthText;
import 'package:farzandim_teacher/features/timetable/domain/class_timetable.dart';
import 'package:farzandim_teacher/features/timetable/domain/school_dates.dart';
import 'package:farzandim_teacher/features/timetable/domain/substitution.dart';
import 'package:farzandim_teacher/features/timetable/domain/timetable_grid.dart';
import 'package:farzandim_teacher/features/timetable/domain/timetable_subjects.dart';
import 'package:parvoz_core/parvoz_core.dart';

const _wj = '⁠';

const _short = ['Du', 'Se', 'Cho', 'Pa', 'Ju', 'Sha', 'Ya'];
const _full = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba'];

/// «Du», «Cho» (ISO 1–7).
String weekdayShort(int weekday) => weekday >= 1 && weekday <= 7 ? _short[weekday - 1] : '$weekday';

/// «Dushanba».
String weekdayFull(int weekday) => weekday >= 1 && weekday <= 7 ? _full[weekday - 1] : '$weekday';

/// «09:00–09:45» — bitta qatorda.
String timeRange(String start, String end) => '$start$_wj–$_wj$end';

/// «3-dars».
String periodLabel(int no) => '$no-dars';

/// «3 ta dars» / «Dars yo'q».
String lessonCountText(int count) => count == 0 ? "Dars yo'q" : '$count${nbsp}ta dars';

/// «3 ta o'zgarish».
String changesText(int count) => "$count${nbsp}ta o'zgarish";

/// Katak izohi: «Karimova Dilnoza · 204-xona»; o'qituvchi belgilanmagan bo'lsa — shuni aytadi.
String cellSubtitle({required String teacher, required String room}) {
  final who = teacher.trim().isEmpty ? "O'qituvchi belgilanmagan" : teacher.trim();
  return room.trim().isEmpty ? who : '$who$dot${room.trim()}${nbsp}xona';
}

/// Katak sarlavhasi: fan nomi yoki «Bo'sh dars».
String cellTitle(CellValue? cell) => cell == null ? "Bo'sh dars" : timetableSubjectLabel(cell.subject);

String cellErrorText(CellError error) => switch (error) {
  CellError.subjectRequired => 'Fanni tanlang',
  CellError.subjectTooShort => 'Fan nomi juda qisqa',
  CellError.subjectTooLong => 'Fan nomi juda uzun — qisqartiring',
  CellError.subjectLimit => "Maktab fanlari ko'payib ketgan — yangisi qo'shilmadi. Ro'yxatdagi fanni tanlang",
  CellError.roomTooLong => 'Xona $roomMaxLength belgidan oshmasin',
  CellError.teacherTooLong => "O'qituvchi ismi $teacherNameMaxLength belgidan oshmasin",
  CellError.teacherInvalid => "Bu o'qituvchini tanlab bo'lmaydi",
  CellError.duplicate => 'Bu vaqtda dars takrorlangan',
  CellError.invalidSlot => "Bu dars smena jadvalida yo'q",
  CellError.invalid => "Ma'lumot noto'g'ri",
};

/// Saqlandi: «Jadval saqlandi» (+ dars yuklamasi o'zgargan bo'lsa — nechta qo'shildi / tugatildi).
String saveDoneText(TeachingSync sync) {
  final parts = [
    if (sync.created > 0) "${sync.created}${nbsp}ta qo'shildi",
    if (sync.ended > 0) '${sync.ended}${nbsp}ta tugatildi',
  ];
  return parts.isEmpty ? 'Jadval saqlandi' : 'Jadval saqlandi. Dars yuklamasi: ${parts.join(', ')}.';
}

String timetableFailureText(ApiFailure failure) => switch (failure) {
  RequestFailure(statusCode: 403) => "Jadvalni o'zgartirishga huquqingiz yo'q.",
  RequestFailure(statusCode: 404) => "Sinf topilmadi — ro'yxatni yangilang.",
  _ => failureText(failure),
};

/// O'rinbosar tayinlash xatosi.
String substitutionFailureText(ApiFailure failure) => switch (failure) {
  ValidationFailure(:final message) when message.contains('outOfRange') =>
    "Sana bugundan $substitutionDaysAhead kungacha bo'lishi kerak.",
  ValidationFailure(:final message) when message.contains('notSchoolDay') =>
    "Bu kuni dars yo'q (dam olish yoki bayram).",
  ValidationFailure(:final message) when message.contains('noLesson') =>
    "Jadvalda bu kuni bunday dars yo'q. Jadvalni saqlab, qayta urining.",
  ValidationFailure(:final field) when field == 'staffId' => "Bu xodim o'rinbosar bo'la olmaydi.",
  RequestFailure(statusCode: 409) => "Bu darsga o'rinbosar allaqachon tayinlangan.",
  RequestFailure(statusCode: 403) => "O'rinbosar tayinlashga huquqingiz yo'q.",
  RequestFailure(statusCode: 404) => "Sinf topilmadi — ro'yxatni yangilang.",
  _ => failureText(failure),
};

/// O'rinbosarni olib tashlash xatosi.
String substitutionRemoveFailureText(ApiFailure failure) => switch (failure) {
  RequestFailure(statusCode: 409) => "O'tgan kunning o'rinbosari o'chirilmaydi — tarixda qoladi.",
  RequestFailure(statusCode: 404) => "O'rinbosar allaqachon olib tashlangan.",
  RequestFailure(statusCode: 403) => "O'rinbosarni olib tashlashga huquqingiz yo'q.",
  _ => failureText(failure),
};

/// Kun sarlavhasi: «Bugun · 14-dekabr», «Ertaga · 15-dekabr», «Chorshanba · 16-dekabr».
String dayTitle(String date, {required String today}) {
  final diff = daysBetween(today, date);
  final head = diff == 0 ? 'Bugun' : (diff == 1 ? 'Ertaga' : weekdayFull(isoWeekdayOf(date)));
  return '$head$dot${dayMonthText(date, now: parseDayKey(today))}';
}

/// Hafta oralig'i: «14–19-dekabr», «29-dekabr – 3-yanvar».
String weekRangeText(String first, String last, {required String today}) {
  final a = parseDayKey(first);
  final b = parseDayKey(last);
  final now = parseDayKey(today);
  if (a == null || b == null) return '$first – $last';
  final end = dayMonthText(last, now: now);
  return a.month == b.month && a.year == b.year ? '${a.day}–$end' : '${dayMonthText(first, now: now)} – $end';
}
