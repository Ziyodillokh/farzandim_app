// Katta shrift (egasi qoidasi): 1.6× va 2.0× da «To'lovlar» (D16), «Hisobotlar» (D17) va «Audit» (D18) — toshib ketish
// yo'q, uzun ismlar so'z o'rtasidan uzilmaydi, qisqa yorliqlar (foiz, sana, «6-B») kesilmaydi. Ilova shriftlari bilan.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/readable_text.dart';
import '../attendance/support.dart';
import 'manage_support.dart';
import 'support.dart';

RecordingServer _longNamesServer() {
  final now = DateTime.now();
  return leaderServer()
    ..on('GET', paymentsSummaryPath, () => (status: 200, body: paymentSummaryJson(open: 12)))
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
    ..on('GET', reportsPath, () => (status: 200, body: reportJson()))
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
      await _checkWholeScreen(tester);

      await goToManagePage(tester, AppRoutes.leaderReports);
      expect(find.byKey(const Key('reports.attendance')), findsOneWidget);
      await _checkWholeScreen(tester);

      await goToManagePage(tester, AppRoutes.leaderAudit);
      expect(find.byKey(const Key('audit.a1')), findsOneWidget);
      await _checkWholeScreen(tester);

      expect(tester.takeException(), isNull);
    });
  }
}
