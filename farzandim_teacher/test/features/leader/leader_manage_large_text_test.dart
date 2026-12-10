// Katta shrift (egasi qoidasi): 1.6× va 2.0× da «To'lovlar» (D16), «Hisobotlar» (D17) va «Audit» (D18) — toshib ketish
// yo'q, uzun ismlar so'z o'rtasidan uzilmaydi, qisqa yorliqlar (foiz, sana, «6-B», oy, «+1,2%», «Excel», «Sezgir»)
// kesilmaydi; yuqori paneldagi amal sarlavha ostiga tushadi. Ilova shriftlari bilan.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/readable_text.dart';
import '../attendance/support.dart';
import 'manage_support.dart';
import 'support.dart';

RecordingServer _longNamesServer() {
  final now = DateTime.now();
  return leaderServer()
    ..on(
      'GET',
      paymentsSummaryPath,
      () => (status: 200, body: paymentSummaryJson(open: 12, families: 1648, overdue: 1117)),
    )
    ..on(
      'GET',
      verificationsPath,
      () => (
        status: 200,
        body: pageJson(
          [
            verificationJson(
              'v1',
              guardian: "Nurmuhammedova Zulfiyaxon Abdug'aniyevna",
              message: "Assalomu alaykum, dekabr oyi uchun to'lovni bugun ertalab bankdan o'tkazdim, tekshirib bering.",
            ),
            verificationJson('v2', status: 'ANSWERED', answer: "Tekshirdik, to'lovingiz tasdiqlandi. Rahmat!"),
          ],
          totalPages: 2,
          counts: {'OPEN': 12},
        ),
      ),
    )
    ..on(
      'GET',
      reportsPath,
      () => (status: 200, body: reportJson(trend: trendJson(rate: 100, previousRate: 88.8, delta: 11.2))),
    )
    ..on(
      'GET',
      auditPath,
      () => (
        status: 200,
        body: pageJson([
          auditEntryJson(
            'a1',
            at: now,
            actor: 'Abdurahmonova Muxlisaxon Baxtiyor qizi',
            summary: "11-V sinfining 3-dars davomati tuzatildi: ikki o'quvchi «kechikdi» deb belgilandi",
          ),
          auditEntryJson('a2', at: now, actor: 'Sinf rahbari', module: 'STUDENTS', channel: 'PANEL'),
        ]),
      ),
    );
}

/// Ekran bo'ylab pastga aylantirib, har qadamda matnlarni tekshiradi.
Future<void> _checkWholeScreen(WidgetTester tester) async {
  _expectReadable(tester);
  final scrollable = find.byType(Scrollable).first;
  for (var step = 0; step < 6; step++) {
    await tester.drag(scrollable, const Offset(0, -400));
    await tester.pumpAndSettle();
    _expectReadable(tester);
  }
}

void _expectReadable(WidgetTester tester) {
  expectNoMidWordBreaks(tester);
  expectNoClippedText(tester);
}

/// [key] ichidagi matn butun ko'rinadi (uch nuqta bilan qisqarmagan) va yuqori panel amali sarlavha ostida.
void _expectWhole(WidgetTester tester, String key) {
  final paragraphs = tester.renderObjectList<RenderParagraph>(
    find.descendant(of: find.byKey(Key(key)), matching: find.byType(RichText)),
  );
  expect(paragraphs, isNotEmpty, reason: key);
  for (final paragraph in paragraphs) {
    expect(paragraph.didExceedMaxLines, isFalse, reason: '$key: ${paragraph.text.toPlainText()}');
  }
}

void _expectActionBelowTitle(WidgetTester tester, String title, String action) {
  expect(
    tester.getRect(find.byKey(Key(action))).top,
    greaterThanOrEqualTo(tester.getRect(find.text(title)).bottom),
    reason: '$action — sarlavha ostida',
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(loadAppFonts);

  for (final scale in [1.6, 2.0]) {
    testWidgets("$scale× shrift: to'lovlar, hisobotlar va audit toshmaydi, ismlar butun", (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = scale;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      final server = _longNamesServer();

      await openManagePage(tester, server, AppRoutes.leaderPayments);
      expect(find.byKey(const Key('payments.summary')), findsOneWidget);
      expect(find.byKey(const Key('payments.ring')), findsOneWidget);
      _expectActionBelowTitle(tester, "To'lovlar", 'payments.month');
      for (final key in ['payments.month', 'payments.ring.rate', 'payments.onTime', 'payments.overdueLine']) {
        _expectWhole(tester, key);
      }
      await _checkWholeScreen(tester);

      await goToManagePage(tester, AppRoutes.leaderReports);
      expect(find.byKey(const Key('reports.attendance')), findsOneWidget);
      _expectActionBelowTitle(tester, 'Hisobotlar', 'reports.excel');
      for (final key in ['reports.excel', 'reports.rate', 'reports.delta']) {
        _expectWhole(tester, key);
      }
      expect(
        tester.getRect(find.byKey(const Key('reports.delta'))).top,
        greaterThanOrEqualTo(tester.getRect(find.byKey(const Key('reports.rate'))).bottom),
        reason: 'katta shriftda farq belgisi foiz ostida',
      );
      await _checkWholeScreen(tester);

      await goToManagePage(tester, AppRoutes.leaderAudit);
      expect(find.byKey(const Key('audit.a1')), findsOneWidget);
      for (final key in ['filter.all', 'filter.sensitive', 'filter.mobile', 'filter.panel', 'filter.system']) {
        _expectWhole(tester, key);
      }
      await _checkWholeScreen(tester);

      expect(tester.takeException(), isNull);
    });
  }
}
