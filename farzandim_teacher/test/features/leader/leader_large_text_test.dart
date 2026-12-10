// Katta shrift (egasi qoidasi): 1.6× va 2.0× da rahbar ekranlari — Maktab, rejim varag'i, Davomat, sinf ichida va vasiylar
// varag'i — toshib ketish yo'q, uzun ismlar so'z o'rtasidan uzilmaydi, qisqa yorliqlar kesilmaydi. Ilova shriftlari bilan.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/readable_text.dart';
import '../attendance/support.dart';
import 'support.dart';

/// Uzun ismlar: xodim, o'quvchilar va vasiylar; ko'p «Diqqat» bandlari va uzun sinf nomlari.
RecordingServer _longNamesServer() => leaderServer(shells: ['TEACHER', 'LEADER'])
  ..on(
    'GET',
    mePath,
    () => (
      status: 200,
      body: leaderMe(['TEACHER', 'LEADER'], name: 'Abdurahmonova Muxlisaxon Baxtiyor qizi'),
    ),
  )
  ..on(
    'GET',
    homePath,
    () => (
      status: 200,
      body: homeJson(
        counts: countsJson(present: 1180, late: 64, absent: 121, leftEarly: 12, excused: 39, pending: 210),
        rate: 89,
        attention: [
          attentionJson('EMERGENCY', classIds: ['c-5a']),
          attentionJson('EARLY_EXIT_PENDING', count: 12, classIds: ['c-5a', 'c-6b', 'c-7a', 'c-9b']),
          attentionJson('ROLLCALL_LATE', count: 4, classIds: ['c-5a', 'c-6b', 'c-7a', 'c-9b']),
        ],
      ),
    ),
  )
  ..on(
    'GET',
    classDayPath('c-6b'),
    () => (
      status: 200,
      body: leaderClassDayJson(
        missing: [
          missingJson(
            's1',
            'Abdurahmonova Mohinur Baxtiyor qizi',
            status: 'ABSENT',
            reason: 'Ota-onasi bilan viloyatga ketgan, dushanba kuni qaytadi',
            guardians: [guardianJson('Abdurahmonova Gulchehra Ismoilovna', 'MOTHER', '+998901234567')],
          ),
          missingJson(
            's2',
            'Xudoyberdiyev Muhammadamin',
            status: 'EXCUSED',
            reason: 'Kasal',
            guardians: [guardianJson('Xudoyberdiyev Anvar', 'FATHER', '+998935551122')],
          ),
          missingJson(
            's3',
            'Nurmuhammedova Shahrizoda',
            status: 'LEFT_EARLY',
            outAt: '11:20',
            reason: 'Shifokorga',
            guardians: [
              guardianJson("Nurmuhammedova Zulfiyaxon Abdug'aniyevna", 'MOTHER', '+998971112233'),
              guardianJson('Nurmuhammedov Bobur', 'GRANDPARENT', '+998974445566'),
            ],
          ),
          missingJson('s4', 'Davronov Jasur'),
        ],
      ),
    ),
  );

/// Ekran bo'ylab pastga aylantirib, har qadamda matnlarni tekshiradi (ro'yxat faqat ko'ringan qismini chizadi).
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

void _expectReadable(WidgetTester tester) {
  expectNoMidWordBreaks(tester);
  expectNoClippedText(tester);
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(loadAppFonts);

  for (final scale in [1.6, 2.0]) {
    testWidgets("$scale× shrift: D02, D03, D04, D05 va vasiylar varag'i toshmaydi, ismlar butun", (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = scale;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await pumpLeaderApp(tester, _longNamesServer());

      // D03 Maktab.
      expect(find.byKey(const Key('school.now')), findsOneWidget);
      expect(find.byKey(const Key('school.attention.rollcallLate')), findsOneWidget);
      await _checkWholeScreen(tester);

      // D02 rejim varag'i.
      await tester.tap(find.byKey(const Key('school.avatar')));
      await settle(tester);
      expect(find.byKey(const Key('shellMode.sheet')), findsOneWidget);
      _expectReadable(tester);
      await tester.tapAt(const Offset(20, 20));
      await settle(tester);

      // D04 Davomat.
      await openTab(tester, 'Davomat');
      expect(find.byKey(const Key('attendance.summary')), findsOneWidget);
      await _checkWholeScreen(tester);

      // D05 sinf ichida.
      final row = find.byKey(const Key('attendance.class.c-6b'));
      await tester.ensureVisible(row);
      await tester.pumpAndSettle();
      await tester.tap(row);
      await settle(tester);
      expect(find.byKey(const Key('class.header')), findsOneWidget);
      await _checkWholeScreen(tester);

      // Vasiylar varag'i.
      final call = find.byKey(const Key('class.call.s3'));
      await tester.scrollUntilVisible(call, 200, scrollable: find.byType(Scrollable).first);
      await tester.pumpAndSettle();
      await tester.tap(call);
      await settle(tester);
      expect(find.byKey(const Key('class.guardians')), findsOneWidget);
      _expectReadable(tester);

      expect(tester.takeException(), isNull);
    });
  }
}
