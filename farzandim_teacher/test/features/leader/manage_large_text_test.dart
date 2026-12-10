// Katta shrift (egasi qoidasi «Matn buzilmaydi»): 1.6× va 2.0× da «Boshqaruv» ekranlari — hub, favqulodda, xodimlar,
// xodim varag'i (kod bilan), yangi xodim, o'quvchi kartasi va bloklash varag'i, «Maktab» tez amallari — toshib ketish
// yo'q, uzun ismlar so'z o'rtasidan uzilmaydi, matn qirqilmaydi. Ilova shriftlari bilan.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_lock.dart';
import '../../support/readable_text.dart';
import '../attendance/support.dart';
import 'manage_support.dart';
import 'support.dart';

const _longName = 'Abdurahmonova Muxlisaxon Baxtiyor qizi';

RecordingServer _longServer({bool emergency = false}) {
  final server = manageServer(emergency: emergency)
    ..on('GET', mePath, () => (status: 200, body: manageMe(name: _longName)))
    ..on(
      'GET',
      staffListPath,
      () => (
        status: 200,
        body: staffListJson(
          items: [
            staffItemJson(
              'st-hr',
              _longName,
              role: 'HOMEROOM',
              position: "Sinf rahbari, boshlang'ich ta'lim o'qituvchisi",
              classNames: const ['10-A', '10-B', '11-A', '11-B'],
            ),
            staffItemJson(
              'st-new',
              'Xudoyberdiyev Muhammadamin',
              position: 'Chaqiruvgacha tayyorgarlik',
              appConnected: false,
            ),
          ],
        ),
      ),
    )
    ..on('GET', staffCardPath('st-hr'), () => (status: 200, body: staffCardJson(name: _longName)))
    ..on('POST', appCodePath('st-hr'), () => (status: 200, body: activationJson(kind: 'RESET')))
    ..on(
      'GET',
      studentPath('s1'),
      () => (
        status: 200,
        body: {
          ...leaderStudentJson(),
          'fullName': "Nurmuhammedova Shahrizoda Abdug'aniyevna",
          'guardians': [
            {
              'id': 'g1',
              'fullName': "Nurmuhammedova Zulfiyaxon Abdug'aniyevna",
              'relation': 'MOTHER',
              'phone': '+998901234567',
            },
          ],
        },
      ),
    );
  return server;
}

void _expectReadable(WidgetTester tester) {
  expectNoMidWordBreaks(tester);
  expectNoClippedText(tester);
}

/// Ekran bo'ylab pastga aylantirib, har qadamda tekshiradi.
Future<void> _checkWholeScreen(WidgetTester tester) async {
  _expectReadable(tester);
  final scrollable = find.byType(Scrollable).first;
  for (var step = 0; step < 8; step++) {
    await tester.drag(scrollable, const Offset(0, -400));
    await tester.pumpAndSettle();
    _expectReadable(tester);
  }
  await tester.drag(scrollable, const Offset(0, 4000));
  await tester.pumpAndSettle();
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(loadAppFonts);

  for (final scale in [1.6, 2.0]) {
    testWidgets('$scale× shrift: D03 tez amallar, D10, D11, D12, D13 toshmaydi', (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = scale;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await pumpLeaderApp(tester, _longServer());

      // D03 tez amallar.
      await _checkWholeScreen(tester);

      // D10.
      await openTab(tester, 'Boshqaruv');
      expect(find.byKey(const Key('manage.mode')), findsOneWidget);
      await _checkWholeScreen(tester);

      // D11.
      await tapKey(tester, 'manage.emergency');
      await tapKey(tester, 'emergency.reason.other');
      await _checkWholeScreen(tester);
      await goBack(tester);

      // D12.
      await tapKey(tester, 'manage.tile.staff');
      await _checkWholeScreen(tester);

      // D13 kod bilan.
      await tapKey(tester, 'staff.row.st-hr');
      await tapKey(tester, 'staffCard.code');
      _expectReadable(tester);
      await tester.tap(find.byKey(const Key('code.confirm')));
      await settle(tester);
      await enterPin(tester, testPin);
      await settle(tester);
      expect(find.byKey(const Key('invite.panel')), findsOneWidget);
      await _checkWholeScreen(tester);

      // To'xtatish varag'i.
      await tapKey(tester, 'staffCard.suspend');
      _expectReadable(tester);

      expect(tester.takeException(), isNull);
    });

    testWidgets("$scale× shrift: favqulodda tasma, D14, D15 va bloklash varag'i toshmaydi", (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = scale;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await pumpLeaderApp(tester, _longServer(emergency: true));

      // Favqulodda tasma (D10).
      await openTab(tester, 'Boshqaruv');
      expect(find.byKey(const Key('emergency.band')), findsOneWidget);
      await _checkWholeScreen(tester);

      // D14.
      await tapKey(tester, 'manage.tile.staff');
      await tapKey(tester, 'staff.add');
      await tapKey(tester, 'newStaff.submit');
      await _checkWholeScreen(tester);
      await tapKey(tester, 'newStaff.role.HOMEROOM');
      await _checkWholeScreen(tester);
      await goBack(tester);
      await goBack(tester);

      // D15.
      await openTab(tester, 'Davomat');
      await tapKey(tester, 'attendance.class.c-6b');
      await tapKey(tester, 'class.student.s1');
      await _checkWholeScreen(tester);
      await tapKey(tester, 'student.block');
      _expectReadable(tester);

      expect(tester.takeException(), isNull);
    });
  }
}
