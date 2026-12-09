// Katta shrift (egasi qoidasi): 1.6× va 2.0× da erta ketish (E20 ro'yxati, varag'i, rad etish sabablari), «Sababli»
// arizalar (E24 ro'yxati, ariza sahifasi, rad etish varag'i) va sinf varag'i kartalari — toshib ketish yo'q, uzun ismlar
// so'z o'rtasidan uzilmaydi, matn qirqilmaydi. Ilova shriftlari bilan (Onest, Unbounded).

import 'package:farzandim_teacher/app/routes.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/readable_text.dart';
import '../attendance/support.dart';
import 'requests_support.dart';
import 'support.dart';

const _longName = 'Abdurahmonova Mohinur Baxtiyor qizi';

RecordingServer _longNamesServer() => requestsServer()
  ..on(
    'GET',
    earlyExits,
    () => (
      status: 200,
      body: [
        {
          ...earlyExitJson('e1'),
          'studentName': _longName,
          'pickupBy': 'Xudoyberdiyev Muhammadamin · bobosi',
          'reason': "Oilaviy marosim — tushlikdan keyin ota-onasi bilan viloyatga jo'nab ketishadi",
        },
        {...earlyExitJson('e2', time: '09:10'), 'studentName': 'Nurmuhammedova Shahrizoda'},
        {
          ...earlyExitJson('e3', status: 'REJECTED', time: '10:30', rejectReason: 'IMPORTANT_LESSON'),
          'studentName': 'Xudoyberdiyev Muhammadamin',
          'decidedByName': 'Abdurahmonova Mohinur',
        },
      ],
    ),
  )
  ..on(
    'GET',
    noticesPath,
    () => (
      status: 200,
      body: [
        {
          ...noticeJson('n1', toDate: '2026-12-11'),
          'studentName': _longName,
          'guardianName': 'Abdurahmonova Dilafruz Baxtiyorovna',
          'reason': 'FAMILY',
        },
        {...noticeJson('n3', status: 'REJECTED'), 'studentName': 'Nurmuhammedova Shahrizoda'},
      ],
    ),
  );

void _expectReadable(WidgetTester tester) {
  expectNoMidWordBreaks(tester);
  expectNoClippedText(tester);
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
  await tester.drag(scrollable, const Offset(0, 4000));
  await tester.pumpAndSettle();
}

/// Varaqni pastigacha ko'rib chiqadi va yopadi.
Future<void> _checkSheet(WidgetTester tester, {required String top, required String bottom}) async {
  _expectReadable(tester);
  await tester.ensureVisible(find.byKey(Key(bottom)));
  await tester.pumpAndSettle();
  _expectReadable(tester);
  await tester.ensureVisible(find.byKey(Key(top)));
  await tester.pumpAndSettle();
}

Future<void> _closeSheet(WidgetTester tester, String anyKey) async {
  Navigator.of(tester.element(find.byKey(Key(anyKey)))).pop();
  await tester.pumpAndSettle();
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(loadAppFonts);

  for (final scale in [1.6, 2.0]) {
    testWidgets("$scale× shrift: E20 ro'yxati va varag'i, E24 ro'yxati, ariza va rad etish, sinf kartalari", (
      tester,
    ) async {
      tester.platformDispatcher.textScaleFactorTestValue = scale;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await pumpTeacherApp(tester, _longNamesServer());

      // E20 ro'yxati va varaqlari.
      await goTo(tester, AppRoutes.earlyExits);
      expect(find.byKey(const Key('exits.item.e1')), findsOneWidget);
      await _checkWholeScreen(tester);

      await tester.tap(find.byKey(const Key('exits.item.e1')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('exit.name')), findsOneWidget);
      await _checkSheet(tester, top: 'exit.name', bottom: 'exit.reject');
      // Katta shriftda tugmalar ustma-ust: asosiy amal yuqorida.
      expect(
        tester.getTopLeft(find.byKey(const Key('exit.approve'))).dy,
        lessThan(tester.getTopLeft(find.byKey(const Key('exit.reject'))).dy),
      );

      await tester.ensureVisible(find.byKey(const Key('exit.reject')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('exit.reject')));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.byKey(const Key('exit.reason.pickupUnverified')));
      await tester.pumpAndSettle();
      _expectReadable(tester);
      await _checkSheet(tester, top: 'exit.reason.pickupUnverified', bottom: 'exit.rejectSend');
      await _closeSheet(tester, 'exit.name');

      await tester.ensureVisible(find.byKey(const Key('exits.item.e3')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('exits.item.e3')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('exit.decision')), findsOneWidget);
      await _checkSheet(tester, top: 'exit.name', bottom: 'exit.close');
      await _closeSheet(tester, 'exit.name');

      // E24 ro'yxati, ariza sahifasi va rad etish varag'i.
      await goTo(tester, AppRoutes.absenceNotices);
      expect(find.byKey(const Key('notices.item.n1')), findsOneWidget);
      await _checkWholeScreen(tester);

      await goTo(tester, AppRoutes.absenceNotice('n1'));
      expect(find.byKey(const Key('notice.name')), findsOneWidget);
      await _checkWholeScreen(tester);

      await tester.tap(find.byKey(const Key('notice.reject')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('noticeReject.reason')), findsOneWidget);
      await _checkSheet(tester, top: 'noticeReject.name', bottom: 'noticeReject.cancel');
      await _closeSheet(tester, 'noticeReject.name');

      await goTo(tester, AppRoutes.absenceNotice('n3'));
      expect(find.byKey(const Key('notice.decision')), findsOneWidget);
      await _checkWholeScreen(tester);

      // Sinf varag'i: kartalar katta shriftda ustma-ust.
      await goTo(tester, AppRoutes.classPage('c-6b'));
      await tester.ensureVisible(find.byKey(const Key('class.notices')));
      await tester.pumpAndSettle();
      expect(
        tester.getTopLeft(find.byKey(const Key('class.exits'))).dx,
        tester.getTopLeft(find.byKey(const Key('class.notices'))).dx,
      );
      await _checkWholeScreen(tester);
      expect(tester.takeException(), isNull);
    });
  }
}
