// «Boshqaruv» matnlari va eksport: davomat farqi (vergul, U+2212, rang), oy sarlavhasi va halqa (summasiz, TZ 4.5),
// audit filtrlari tartibi, `attendanceTrend` o'qilishi (buzuq / yo'q — `null`) va Hisobot varag'i holatlari.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_audit.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_payments.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_report.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart'
    show decimalPercentText, deltaKind, signedPercentText;
import 'package:farzandim_teacher/features/leader/presentation/manage_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/report_export.dart';
import 'package:flutter_test/flutter_test.dart';

import 'manage_support.dart';

PaymentSummary _summary({int families = 648, int overdue = 117, String? nearest = '2026-12-05'}) => PaymentSummary(
  families: families,
  dueSoon: 0,
  overdue: overdue,
  prepaid: 0,
  paused: 0,
  dueSoonDays: 7,
  openVerifications: 0,
  nearestDate: nearest,
);

LeaderReport _report(Map<String, Object?> json) => LeaderReport.fromJson(json, ReportPeriod.week);

/// A ustunidagi matnlar (bo'sh qatorlar tashlab).
List<String> _labels(LeaderReport report) => [
  for (final row in reportSheet(report, now: DateTime.utc(2026, 12, 10)).rows)
    if (row.isNotEmpty && row.first is String) row.first! as String,
];

void main() {
  final now = DateTime.utc(2026, 12, 10, 6);

  group('davomat farqi', () {
    test('foiz — 0,1 aniqlikda, vergul bilan; butun — kasrsiz («Maktabda hozir» belgisi bilan bir xil)', () {
      expect(decimalPercentText(94.3), '94,3%');
      expect(decimalPercentText(94), '94%');
      expect(decimalPercentText(66.66), '66,7%');
      expect(decimalPercentText(99.96), '100%');
    });

    test("o'sish «+», pasayish U+2212, teng — belgisiz; rang shunga mos", () {
      expect(signedPercentText(1.2), '+1,2%');
      expect(signedPercentText(-0.8), '\u22120,8%');
      expect(signedPercentText(2), '+2%');
      expect(signedPercentText(0), '0%');
      expect(signedPercentText(-0.04), '0%', reason: 'yaxlitlanganda 0 — «−0%» emas');
      expect(deltaKind(1.2), GChipKind.ok);
      expect(deltaKind(-0.8), GChipKind.warn);
      expect(deltaKind(0), GChipKind.neutral);
      expect(deltaKind(-0.04), GChipKind.neutral);
    });

    test('nima bilan solishtirilgani — davrga mos', () {
      expect(comparedToText(ReportPeriod.week), 'oldingi haftaga nisbatan');
      expect(comparedToText(ReportPeriod.month), 'oldingi oyga nisbatan');
      expect(comparedToText(ReportPeriod.quarter), 'oldingi chorakka nisbatan');
    });

    test("attendanceTrend: to'liq, oldingi davrsiz, buzuq va yo'q", () {
      final full = ReportAttendanceTrend.fromJson(trendJson())!;
      expect(full.rate, 94.3);
      expect(full.previousRate, 93.1);
      expect(full.previousFirst, '2026-11-30');
      expect(full.previousLast, '2026-12-06');
      expect(full.delta, 1.2);

      final first = ReportAttendanceTrend.fromJson(trendJson(previous: false, delta: null))!;
      expect(first.previousRate, isNull);
      expect(first.previousFirst, isNull);
      expect(first.delta, isNull);

      expect(ReportAttendanceTrend.fromJson({'rate': 94, 'previous': null, 'delta': -1})!.delta, -1.0);
      expect(ReportAttendanceTrend.fromJson({'rate': '94,3', 'delta': 1}), isNull);
      expect(ReportAttendanceTrend.fromJson('94.3'), isNull);
      expect(ReportAttendanceTrend.fromJson(null), isNull);

      expect(_report(reportJson(trend: trendJson())).trend?.delta, 1.2);
      expect(_report(reportJson()).trend, isNull, reason: 'eski server');
    });
  });

  group("To'lovlar", () {
    test("oy sarlavhasi — Toshkent bo'yicha", () {
      expect(monthTitle(DateTime.utc(2026, 12, 10)), 'Dekabr');
      expect(monthTitle(DateTime.utc(2026, 11, 30, 19, 30)), 'Dekabr', reason: 'Toshkentda 1-dekabr 00:30');
      expect(monthTitle(DateTime.utc(2027, 1, 15)), 'Yanvar');
    });

    test("halqa: (oilalar − sanasi o'tgan) / oilalar; oila yo'q — halqa yo'q", () {
      expect(onTimeShare(_summary()), 82);
      expect(onTimeShare(_summary(families: 42, overdue: 3)), 93);
      expect(onTimeShare(_summary(families: 10, overdue: 0)), 100);
      expect(onTimeShare(_summary(families: 5, overdue: 9)), 0, reason: 'nomuvofiq javob — manfiy emas');
      expect(onTimeShare(_summary(families: 0, overdue: 0)), isNull);
    });

    test("matnlar — summasiz, «to'ladi» / «qarzdor» so'zlarisiz, bo'linmaydi", () {
      final onTime = onTimeLine(_summary());
      final overdue = overdueLine(_summary(), now: now);
      expect(onTime, '531 / 648 oila muddatida');
      expect(overdue, "117 sanasi o'tgan · eslatma 5⁠-⁠dekabr");
      expect(overdueLine(_summary(nearest: null), now: now), "117 sanasi o'tgan");
      for (final text in [onTime, overdue]) {
        expect(text, isNot(contains("to'la")));
        expect(text, isNot(contains('qarz')));
        expect(text, isNot(contains("so'm")));
      }
    });
  });

  test('audit filtrlari: Hammasi · Sezgir · Telefondan · Paneldan · Tizim', () {
    expect(AuditFilter.values.map(auditFilterLabel), ['Hammasi', 'Sezgir', 'Telefondan', 'Paneldan', 'Tizim']);
    expect(AuditFilter.sensitive.isSensitive, isTrue);
    expect(AuditFilter.sensitive.channel, isNull);
    expect(AuditFilter.all.channel, isNull);
    expect(AuditFilter.mobile.channel, AuditChannel.mobile);
    expect(AuditFilter.panel.channel, AuditChannel.panel);
    expect(AuditFilter.system.channel, AuditChannel.system);
    expect(AuditFilter.values.where((filter) => filter.isSensitive), [AuditFilter.sensitive]);
  });

  group("Hisobot varag'i", () {
    test('fayl nomi — davr chegaralari bilan', () {
      expect(reportFileName(_report(reportJson())), 'Hisobot_2026-12-07_2026-12-13.xlsx');
    });

    test('sarlavha, davr, hisob va yaratilgan vaqt (Toshkent); oxirida «Ustoz kafolati»', () {
      final sheet = reportSheet(_report(reportJson(period: 'MONTH')), now: DateTime.utc(2026, 12, 10));
      expect(sheet.name, 'Hisobot');
      expect(sheet.rows.first, ['Parvoz · Hisobot — Oy']);
      expect(sheet.boldRows, contains(0));
      expect(sheet.rows[1], ['Davr', '7–13-dekabr (2026-12-07 — 2026-12-13)']);
      expect(sheet.rows[2], ['Hisob', "Hisob 8-dekabr kuni bilan · 2 o'quv kuni"]);
      expect(sheet.rows[3], ['Yaratildi', '9-dekabr, 08:40 (Toshkent)']);
      expect(sheet.rows.last, ["Sinf va maktab darajasida; o'qituvchi bo'yicha ko'rsatkich yo'q."]);
    });

    test("davomat vakolatga kirmasa — davomat ham, e'tibor talab sinflar ham yo'q", () {
      final json = reportJson()..['attendance'] = null;
      final labels = _labels(_report(json));
      expect(labels, isNot(contains('Davomat')));
      expect(labels.where((label) => label.startsWith("E'tibor talab")), isEmpty);
      expect(labels, contains('Kayfiyat · umumiy'));
    });

    test("davrda davomat belgilanmagan — foizsiz izoh, sinflar yo'q", () {
      final labels = _labels(_report(reportJson(byWeekday: [], attention: [])));
      expect(labels, contains('Bu davrda davomat belgilanmagan — foiz hisoblanmaydi.'));
      expect(labels, isNot(contains("O'rtacha davomat, %")));
      expect(labels.where((label) => label.startsWith("E'tibor talab")), isEmpty);
    });

    test("e'tibor talab sinf yo'q va so'rovnoma o'tkazilmagan — ekrandagidek izoh", () {
      final labels = _labels(_report(reportJson(attention: [], care: careJson(surveys: 0, respondents: null))));
      expect(labels, contains("E'tibor talab sinflar"));
      expect(labels, contains("Davomati past yoki ota-onalari kam ulangan sinf yo'q."));
      expect(labels, contains("Bu davrda so'rovnoma o'tkazilmagan."));
      expect(labels, isNot(contains("Ko'rsatkich (100 dan)")));
    });

    test("kayfiyat bo'limi umuman yo'q (vakolat) — varaqda ham yo'q", () {
      final json = reportJson()..['care'] = null;
      expect(_labels(_report(json)), isNot(contains('Kayfiyat · umumiy')));
    });
  });
}
