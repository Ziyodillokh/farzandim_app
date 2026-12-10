// «Hisobotlar» (D17) va «Audit jurnali» (D18): davr tanlovi, e'tibor talab sinflar, kayfiyat (10 dan kam javobda
// raqamsiz), xato / qayta urinish; audit — kanal filtri, kunlar bo'yicha guruh, sahifalash, bo'sh holat.

import 'package:farzandim_teacher/app/routes.dart';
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

void main() {
  group('Hisobotlar', () {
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

      fail = false;
      await tapVisible(tester, 'reports.retry');
      expect(find.byKey(const Key('reports.attendance')), findsOneWidget);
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
