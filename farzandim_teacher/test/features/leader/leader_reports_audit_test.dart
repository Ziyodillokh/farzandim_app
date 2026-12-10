// «Hisobotlar» (D17) va «Audit jurnali» (D18): davr tanlovi, oldingi davrga nisbatan farq, «Excel» (joriy ko'rinish
// `.xlsx` bo'lib ulashiladi), e'tibor talab sinflar, kayfiyat (10 dan kam javobda raqamsiz), xato / qayta urinish;
// audit — «Sezgir» va kanal filtri, kunlar bo'yicha guruh, sahifalash, bo'sh holat.

import 'dart:convert';

import 'package:archive/archive.dart';
import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/export/xlsx_writer.dart' show xlsxMimeType;
import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../attendance/support.dart';
import 'announce_support.dart' show tapVisible;
import 'manage_support.dart';
import 'support.dart';

RecordingServer _reportServer({Reply Function()? report}) =>
    leaderServer()..on('GET', reportsPath, report ?? () => (status: 200, body: reportJson()));

RecordingServer _auditServer({Reply Function()? audit}) {
  final now = DateTime.now();
  return leaderServer()..on(
    'GET',
    auditPath,
    audit ??
        () => (
          status: 200,
          body: pageJson([
            auditEntryJson(
              'a1',
              at: now,
              actor: 'Karimova Dilnoza',
              module: 'MESSAGES',
              summary: "Butun maktabga e'lon",
            ),
            auditEntryJson('a2', at: now, actor: "O'qituvchi", module: 'MESSAGES', summary: 'Suhbat rahbariyatga'),
            auditEntryJson(
              'a3',
              at: now.subtract(const Duration(days: 1)),
              actor: 'Tizim',
              module: 'SCHOOL_MODE',
              summary: 'School Mode yoqildi',
              channel: 'SYSTEM',
            ),
          ]),
        ),
  );
}

/// Varaq katakchalari: «A7» → matn yoki son (XML belgilari ochilgan).
Map<String, String> _cells(String sheetXml) {
  final cell = RegExp('<c r="([A-Z]+[0-9]+)"[^>]*>(?:<is><t[^>]*>(.*?)</t></is>|<v>(.*?)</v>)</c>');
  String unescape(String text) => text
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&quot;', '"')
      .replaceAll('&apos;', "'")
      .replaceAll('&amp;', '&');
  return {for (final match in cell.allMatches(sheetXml)) match.group(1)!: unescape(match.group(2) ?? match.group(3)!)};
}

/// A ustunida [label] turgan qatordagi keyingi katakcha.
String? _valueOf(Map<String, String> cells, String label, {String column = 'B'}) {
  final ref = cells.entries.where((cell) => cell.key.startsWith('A') && cell.value == label).firstOrNull?.key;
  return ref == null ? null : cells['$column${ref.substring(1)}'];
}

GChip _delta(WidgetTester tester) => tester.widget<GChip>(find.byKey(const Key('reports.delta')));

void main() {
  group('Hisobotlar', () {
    testWidgets("o'rtacha 94,3% va «+1,2%» — yashil, oldingi haftaga nisbatan", (tester) async {
      await openManagePage(
        tester,
        _reportServer(report: () => (status: 200, body: reportJson(trend: trendJson()))),
        AppRoutes.leaderReports,
      );
      expect(
        find.descendant(of: find.byKey(const Key('reports.rate')), matching: find.text('94,3%')),
        findsOneWidget,
      );
      expect(_delta(tester).label, '+1,2%');
      expect(_delta(tester).kind, GChipKind.ok);
      expect(find.bySemanticsLabel(RegExp(r'\+1,2% oldingi haftaga nisbatan')), findsOneWidget);
    });

    testWidgets("pasayish — «−0,8%» to'q sariq; oy — oldingi oyga nisbatan", (tester) async {
      await openManagePage(
        tester,
        _reportServer(
          report: () => (
            status: 200,
            body: reportJson(period: 'MONTH', trend: trendJson(rate: 92.4, previousRate: 93.2, delta: -0.8)),
          ),
        ),
        AppRoutes.leaderReports,
      );
      expect(find.text('92,4%'), findsOneWidget);
      expect(_delta(tester).label, '\u22120,8%');
      expect(_delta(tester).kind, GChipKind.warn);
      expect(find.bySemanticsLabel(RegExp('\u22120,8% oldingi oyga nisbatan')), findsOneWidget);
    });

    testWidgets("solishtirib bo'lmasa belgi yo'q: oldingi davr yo'q yoki eski server", (tester) async {
      var trend = trendJson(previous: false, delta: null);
      await openManagePage(
        tester,
        _reportServer(report: () => (status: 200, body: reportJson(trend: trend))),
        AppRoutes.leaderReports,
      );
      expect(find.text('94,3%'), findsOneWidget);
      expect(find.byKey(const Key('reports.delta')), findsNothing);

      trend = trendJson(previousRate: null, delta: null);
      await tapVisible(tester, 'segment.month');
      expect(find.byKey(const Key('reports.attendance')), findsOneWidget);
      expect(find.byKey(const Key('reports.delta')), findsNothing, reason: "oldingi oyda yozuv yo'q");

      await openManagePage(tester, _reportServer(), AppRoutes.leaderReports);
      expect(find.descendant(of: find.byKey(const Key('reports.rate')), matching: find.text('94%')), findsOneWidget);
      expect(find.byKey(const Key('reports.delta')), findsNothing);
    });

    testWidgets("«Excel» — joriy ko'rinish .xlsx bo'lib ulashiladi (sinf va maktab darajasida)", (tester) async {
      final sharer = FakeFileSharer();
      await openManagePage(
        tester,
        _reportServer(report: () => (status: 200, body: reportJson(trend: trendJson()))),
        AppRoutes.leaderReports,
        sharer: sharer,
      );
      await tapVisible(tester, 'reports.excel');

      expect(sharer.shared, hasLength(1));
      final file = sharer.shared.single;
      expect(file.fileName, 'Hisobot_2026-12-07_2026-12-13.xlsx');
      expect(file.mimeType, xlsxMimeType);
      expect(file.origin, isNotNull, reason: "iPad'da oyna tugmaga bog'lanadi");
      final archive = ZipDecoder().decodeBytes(file.bytes);
      for (final part in [
        '[Content_Types].xml',
        '_rels/.rels',
        'xl/workbook.xml',
        'xl/_rels/workbook.xml.rels',
        'xl/styles.xml',
      ]) {
        expect(archive.findFile(part), isNotNull, reason: part);
      }
      final xml = utf8.decode(archive.findFile('xl/worksheets/sheet1.xml')!.content);
      final cells = _cells(xml);

      expect(cells['A1'], 'Parvoz · Hisobot — Hafta');
      expect(xml, contains('<c r="A1" t="inlineStr" s="1">'), reason: 'sarlavha qalin');
      expect(_valueOf(cells, "O'rtacha davomat, %"), '94.3');
      expect(_valueOf(cells, 'Oldingi haftaga nisbatan, foiz punkti'), '1.2');
      expect(_valueOf(cells, "Oldingi davr o'rtachasi, % (2026-11-30 — 2026-12-06)"), '93.1');
      expect(_valueOf(cells, 'Kechikish'), '12');
      expect(_valueOf(cells, 'Kelmagan'), '30');
      expect(_valueOf(cells, 'Sababli'), '8');
      expect(_valueOf(cells, 'Dushanba'), '94');
      expect(_valueOf(cells, 'Chorshanba'), '87');
      expect(_valueOf(cells, 'Payshanba'), '95');
      expect(_valueOf(cells, '9-A'), '86');
      expect(_valueOf(cells, '9-A', column: 'C'), '40');
      expect(_valueOf(cells, '9-A', column: 'D'), 'Davomat past · Ota-onalar kam ulangan · 40%');
      expect(_valueOf(cells, '5-V', column: 'C'), isNull, reason: "ulanish foizi yo'q — bo'sh katakcha");
      expect(cells.values, contains("E'tibor talab sinflar · 2"));
      expect(cells.values, contains('Kayfiyat · umumiy'));
      expect(_valueOf(cells, "Ko'rsatkich (100 dan)"), '74');
      expect(_valueOf(cells, 'Javoblar'), '412');
      expect(_valueOf(cells, 'Ishtirok, %'), '63');
      expect(cells.values, contains("Sinf va maktab darajasida; o'qituvchi bo'yicha ko'rsatkich yo'q."));
      expect(xml, isNot(contains('\u00a0')));
      expect(xml, isNot(contains('\u2060')));
      expect(find.byKey(const Key('reports.export.error')), findsNothing);
    });

    testWidgets("kam javob — Excel'da ham kayfiyat raqamsiz", (tester) async {
      final sharer = FakeFileSharer();
      await openManagePage(
        tester,
        _reportServer(report: () => (status: 200, body: reportJson(care: fewAnswersCareJson()))),
        AppRoutes.leaderReports,
        sharer: sharer,
      );
      await tapVisible(tester, 'reports.excel');
      final archive = ZipDecoder().decodeBytes(sharer.shared.single.bytes);
      final cells = _cells(utf8.decode(archive.findFile('xl/worksheets/sheet1.xml')!.content));
      expect(cells.values, contains(startsWith('Javoblar kam (10 tadan kam)')));
      expect(_valueOf(cells, "Ko'rsatkich (100 dan)"), isNull);
      expect(_valueOf(cells, "O'rtacha davomat, %"), '94', reason: "aniq foiz yo'q — butun foiz");
      expect(_valueOf(cells, 'Oldingi haftaga nisbatan, foiz punkti'), isNull);
    });

    testWidgets("«Ulashish» ochilmadi — sahifada izoh (SnackBar emas); davr almashsa yoki o'xshasa yo'qoladi", (
      tester,
    ) async {
      final sharer = FakeFileSharer()..fails = true;
      await openManagePage(tester, _reportServer(), AppRoutes.leaderReports, sharer: sharer);
      await tapVisible(tester, 'reports.excel');
      expect(find.byKey(const Key('reports.export.error')), findsOneWidget);
      expect(find.byType(SnackBar), findsNothing);

      sharer.fails = false;
      await tapVisible(tester, 'reports.excel');
      expect(find.byKey(const Key('reports.export.error')), findsNothing);
      expect(sharer.shared, hasLength(1));

      sharer.fails = true;
      await tapVisible(tester, 'reports.excel');
      expect(find.byKey(const Key('reports.export.error')), findsOneWidget);
      await tapVisible(tester, 'segment.month');
      expect(find.byKey(const Key('reports.export.error')), findsNothing);
    });

    testWidgets("hafta: davomat, kunlar, e'tibor talab sinflar va umumiy kayfiyat", (tester) async {
      final server = _reportServer();
      await openManagePage(tester, server, AppRoutes.leaderReports);

      expect(server.queries[server.calls.lastIndexOf('GET $reportsPath')]['period'], 'WEEK');
      expect(find.byKey(const Key('reports.attendance')), findsOneWidget);
      expect(find.text('94%'), findsWidgets);
      expect(find.byKey(const Key('reports.weekdays')), findsOneWidget);
      await scrollTo(tester, find.byKey(const Key('reports.attention')));
      expect(find.byKey(const Key('reports.class.c-9a')), findsOneWidget);
      expect(find.textContaining('Davomat past · Ota-onalar kam ulangan'), findsOneWidget);
      await scrollTo(tester, find.byKey(const Key('reports.care')));
      expect(find.textContaining('74 / 100'), findsOneWidget);
      expect(find.textContaining('412 javob'), findsOneWidget);
      expect(find.text('Ismsiz'), findsOneWidget);
    });

    testWidgets('javob 10 tadan kam — kayfiyat raqamsiz, «kam javob»', (tester) async {
      await openManagePage(
        tester,
        _reportServer(report: () => (status: 200, body: reportJson(care: fewAnswersCareJson()))),
        AppRoutes.leaderReports,
      );
      await scrollTo(tester, find.byKey(const Key('reports.care.few')));
      expect(find.byKey(const Key('reports.care.few')), findsOneWidget);
      expect(find.byKey(const Key('reports.care')), findsNothing);
      expect(find.textContaining('/ 100'), findsNothing);
      expect(find.textContaining('javob ·'), findsNothing);
    });

    testWidgets("so'rovnoma o'tkazilmagan va e'tibor talab sinf yo'q", (tester) async {
      await openManagePage(
        tester,
        _reportServer(
          report: () => (status: 200, body: reportJson(care: careJson(surveys: 0, respondents: null), attention: [])),
        ),
        AppRoutes.leaderReports,
      );
      await scrollTo(tester, find.byKey(const Key('reports.care.none')));
      expect(find.byKey(const Key('reports.attention.empty')), findsOneWidget);
      expect(find.byKey(const Key('reports.care.none')), findsOneWidget);
    });

    testWidgets('davr tanlovi serverga boradi', (tester) async {
      final server = _reportServer();
      await openManagePage(tester, server, AppRoutes.leaderReports);
      await tapVisible(tester, 'segment.quarter');
      expect(server.queries[server.calls.lastIndexOf('GET $reportsPath')]['period'], 'QUARTER');
    });

    testWidgets('yuklanmadi — xato va «Qayta urinish»', (tester) async {
      var fail = true;
      await openManagePage(
        tester,
        _reportServer(report: () => fail ? FakeServer.error(503, 'UNAVAILABLE') : (status: 200, body: reportJson())),
        AppRoutes.leaderReports,
      );
      expect(find.byKey(const Key('reports.error')), findsOneWidget);
      GButton excel() => tester.widget<GButton>(find.byKey(const Key('reports.excel')));
      expect(excel().onPressed, isNull, reason: "hisobot yo'q — ulashadigan narsa yo'q");

      fail = false;
      await tapVisible(tester, 'reports.retry');
      expect(find.byKey(const Key('reports.attendance')), findsOneWidget);
      expect(excel().onPressed, isNotNull);
    });
  });

  group('Audit', () {
    testWidgets("kunlar bo'yicha: o'zi — «Siz», oddiy xodim — roli, tizim", (tester) async {
      await openManagePage(tester, _auditServer(), AppRoutes.leaderAudit);

      expect(find.text('BUGUN'), findsOneWidget);
      expect(find.text('KECHA'), findsOneWidget);
      expect(find.byKey(const Key('audit.a1')), findsOneWidget);
      expect(find.textContaining('Siz · '), findsOneWidget);
      expect(find.textContaining("O'qituvchi · "), findsOneWidget);
      expect(find.textContaining('Karimova'), findsNothing);
      await scrollTo(tester, find.byKey(const Key('audit.footer')));
      expect(find.text("Yozuvni hech kim o'chira olmaydi"), findsOneWidget);
    });

    testWidgets("kanal filtri va «Yana ko'rsatish»", (tester) async {
      final server = _auditServer(
        audit: () => (
          status: 200,
          body: pageJson([auditEntryJson('a1', at: DateTime.now())], totalPages: 2, limit: 30),
        ),
      );
      await openManagePage(tester, server, AppRoutes.leaderAudit);

      await tapVisible(tester, 'filter.panel');
      expect(server.queries[server.calls.lastIndexOf('GET $auditPath')]['channel'], 'PANEL');

      server.on(
        'GET',
        auditPath,
        () => (
          status: 200,
          body: pageJson([auditEntryJson('a2', at: DateTime.now())], page: 2, totalPages: 2, limit: 30),
        ),
      );
      await tapVisible(tester, 'audit.more');
      final query = server.queries[server.calls.lastIndexOf('GET $auditPath')];
      expect(query['page'], '2');
      expect(query['channel'], 'PANEL');
      expect(find.byKey(const Key('audit.a2')), findsOneWidget);
      expect(find.byKey(const Key('audit.more')), findsNothing);
    });

    testWidgets("«Sezgir» — ikkinchi chip; serverga sensitive=true (kanalsiz), bo'sh — o'z izohi", (tester) async {
      final server = _auditServer();
      await openManagePage(tester, server, AppRoutes.leaderAudit);

      const order = ['all', 'sensitive', 'mobile', 'panel', 'system'];
      const labels = ['Hammasi', 'Sezgir', 'Telefondan', 'Paneldan', 'Tizim'];
      for (final (index, key) in order.indexed) {
        expect(
          find.descendant(of: find.byKey(Key('filter.$key')), matching: find.text(labels[index])),
          findsOneWidget,
        );
      }
      final shown = [...order]
        ..sort((a, b) {
          final first = tester.getTopLeft(find.byKey(Key('filter.$a')));
          final second = tester.getTopLeft(find.byKey(Key('filter.$b')));
          return first.dy != second.dy ? first.dy.compareTo(second.dy) : first.dx.compareTo(second.dx);
        });
      expect(shown, order, reason: 'Hammasi · Sezgir · Telefondan · Paneldan · Tizim');
      expect(server.queries[server.calls.lastIndexOf('GET $auditPath')].containsKey('sensitive'), isFalse);

      server.on('GET', auditPath, () => (status: 200, body: pageJson([])));
      await tapVisible(tester, 'filter.sensitive');
      var query = server.queries[server.calls.lastIndexOf('GET $auditPath')];
      expect(query['sensitive'], 'true');
      expect(query.containsKey('channel'), isFalse);
      expect(find.byKey(const Key('audit.empty')), findsOneWidget);
      expect(find.textContaining("Sezgir amal yo'q"), findsOneWidget);

      await tapVisible(tester, 'filter.mobile');
      query = server.queries[server.calls.lastIndexOf('GET $auditPath')];
      expect(query['channel'], 'MOBILE');
      expect(query.containsKey('sensitive'), isFalse);
      expect(find.text("Bu bo'limda yozuv yo'q."), findsOneWidget);
    });

    testWidgets("bo'sh jurnal", (tester) async {
      await openManagePage(
        tester,
        _auditServer(audit: () => (status: 200, body: pageJson([]))),
        AppRoutes.leaderAudit,
      );
      expect(find.byKey(const Key('audit.empty')), findsOneWidget);
    });

    testWidgets('yuklanmadi — xato va «Qayta urinish»', (tester) async {
      var fail = true;
      await openManagePage(
        tester,
        _auditServer(
          audit: () => fail
              ? FakeServer.error(500, 'INTERNAL')
              : (status: 200, body: pageJson([auditEntryJson('a1', at: DateTime.now())])),
        ),
        AppRoutes.leaderAudit,
      );
      expect(find.byKey(const Key('audit.error')), findsOneWidget);

      fail = false;
      await tapVisible(tester, 'audit.retry');
      expect(find.byKey(const Key('audit.a1')), findsOneWidget);
    });
  });
}
