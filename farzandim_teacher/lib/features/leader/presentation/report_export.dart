// «Hisobotlar» (D17) → «Excel»: ekrandagi joriy ko'rinish (tanlangan davr — davomat va oldingi davrga nisbatan, hafta
// kunlari, e'tibor talab sinflar, kayfiyat — ekranda ko'rsatilganidek) bitta varaqli `.xlsx` bo'lib. «Ustoz kafolati»:
// o'qituvchi bo'yicha son yo'q — hisobot sinf va maktab darajasida. Matn o'zbek (lotin); foizlar — son (Excel o'zi
// ko'rsatadi), sana va vaqt — Toshkent bo'yicha. Bo'linmas belgilar (U+00A0, U+2060) faylga oddiy bo'shliq bo'lib tushadi.

import 'package:farzandim_teacher/core/export/xlsx_writer.dart';
import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart' show tashkentDayKey;
import 'package:farzandim_teacher/features/leader/domain/leader_report.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show tashkentClock;
import 'package:farzandim_teacher/features/leader/presentation/manage_texts.dart';

const _weekdays = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba'];

/// «Hisobot_2026-12-07_2026-12-13.xlsx».
String reportFileName(LeaderReport report) => 'Hisobot_${report.first}_${report.last}.xlsx';

/// Joriy ko'rinish varag'i.
XlsxSheet reportSheet(LeaderReport report, {DateTime? now}) {
  final rows = <List<Object?>>[];
  final bold = <int>{};
  void title(String text) {
    bold.add(rows.length);
    rows.add([text]);
  }

  title('Parvoz · Hisobot — ${periodLabel(report.period)}');
  rows
    ..add(['Davr', '${_plain(periodRangeText(report, now: now))} (${report.first} — ${report.last})'])
    ..add(['Hisob', _plain(reportBasisText(report, now: now))])
    ..add(['Yaratildi', _moment(report.generatedAt, now)]);

  final attendance = report.attendance;
  if (attendance != null) {
    rows.add(const []);
    title('Davomat');
    if (attendance.isEmpty) {
      rows.add(['Bu davrda davomat belgilanmagan — foiz hisoblanmaydi.']);
    } else {
      _attendance(rows, report, attendance, title);
      rows.add(const []);
      _attention(rows, report.attentionClasses, title, bold);
    }
  }

  final care = report.care;
  if (care != null) {
    rows.add(const []);
    title('Kayfiyat · umumiy');
    _care(rows, care);
  }

  rows
    ..add(const [])
    ..add(["Sinf va maktab darajasida; o'qituvchi bo'yicha ko'rsatkich yo'q."]);
  return XlsxSheet(name: 'Hisobot', rows: rows, boldRows: bold, columnWidths: const [38, 22, 22, 44]);
}

void _attendance(
  List<List<Object?>> rows,
  LeaderReport report,
  ReportAttendance attendance,
  void Function(String) title,
) {
  final trend = report.trend;
  final delta = trend?.delta;
  final previous = trend?.previousRate;
  rows.add(["O'rtacha davomat, %", trend?.rate ?? attendance.rate]);
  if (delta != null) rows.add(['${_capital(comparedToText(report.period))}, foiz punkti', delta]);
  if (previous != null) {
    final range = trend?.previousFirst == null ? '' : ' (${trend?.previousFirst} — ${trend?.previousLast})';
    rows.add(["Oldingi davr o'rtachasi, %$range", previous]);
  }
  rows
    ..add(['Kechikish', attendance.late])
    ..add(['Kelmagan', attendance.absent])
    ..add(['Sababli', attendance.excused]);
  if (attendance.byWeekday.isEmpty) return;
  rows.add(const []);
  title('Hafta kunlari');
  rows.add(['Kun', 'Davomat, %']);
  for (final day in attendance.byWeekday) {
    rows.add([if (day.weekday >= 1 && day.weekday <= 7) _weekdays[day.weekday - 1] else '${day.weekday}', day.rate]);
  }
}

void _attention(List<List<Object?>> rows, List<AttentionClass> classes, void Function(String) title, Set<int> bold) {
  title(classes.isEmpty ? "E'tibor talab sinflar" : "E'tibor talab sinflar · ${classes.length}");
  if (classes.isEmpty) {
    rows.add(["Davomati past yoki ota-onalari kam ulangan sinf yo'q."]);
    return;
  }
  bold.add(rows.length);
  rows.add(['Sinf', 'Davomat, %', 'Ota-ona ulanishi, %', 'Sabab']);
  for (final item in classes) {
    rows.add([item.className, item.attendanceRate, item.parentLinkRate, _plain(attentionReasonText(item))]);
  }
}

void _care(List<List<Object?>> rows, ReportCare care) {
  if (care.surveys == 0) {
    rows.add(["Bu davrda so'rovnoma o'tkazilmagan."]);
    return;
  }
  if (care.tooFewAnswers) {
    rows.add(["Javoblar kam (10 tadan kam) — ismsizlik saqlansin deb kayfiyat ko'rsatilmaydi."]);
    return;
  }
  rows.add(["Ko'rsatkich (100 dan)", care.wellbeing ?? "yo'q"]);
  if (care.respondents != null) rows.add(['Javoblar', care.respondents]);
  if (care.participation != null) rows.add(['Ishtirok, %', care.participation]);
  rows.add(["Ismsiz — faqat maktab bo'yicha umumiy."]);
}

String _moment(DateTime at, DateTime? now) =>
    '${_plain(dayMonthText(tashkentDayKey(at), now: now))}, ${tashkentClock(at)} (Toshkent)';

String _capital(String text) => text.isEmpty ? text : '${text[0].toUpperCase()}${text.substring(1)}';

/// Ekran uchun bo'linmas belgilar — faylda oddiy matn.
String _plain(String text) => text.replaceAll('⁠', '').replaceAll(' ', ' ');
