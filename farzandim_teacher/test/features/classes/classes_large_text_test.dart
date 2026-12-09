// Katta shrift (egasi qoidasi): 1.6× va 2.0× da «Sinflarim» ekranlari va tuzatish varag'i — toshib ketish (RenderFlex
// overflow) yo'q, uzun ismlar so'z o'rtasidan uzilmaydi. Ilova shriftlari bilan (Onest, Unbounded).

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/readable_text.dart';
import '../attendance/support.dart';
import 'support.dart';

/// Uzun ismlar va ko'p fanli rahbarlik sinfi.
RecordingServer _longNamesServer() => classesServer()
  ..on(
    'GET',
    classesMe,
    () => (
      status: 200,
      body: {
        ...meJson(),
        'classes': [
          {
            'id': 'c-6b',
            'name': '6-B',
            'hats': ['HOMEROOM', 'TEACHER'],
            'subjects': ['MATH', 'GEOMETRY', 'PHYSICS'],
          },
          {
            'id': 'c-7a',
            'name': '7-A',
            'hats': ['TEACHER'],
            'subjects': ['LITERATURE'],
          },
        ],
      },
    ),
  )
  ..on(
    'GET',
    todayPath('c-6b'),
    () => (
      status: 200,
      body: classDayJson([
        rowJson('s1', 'Abdurahmonova Mohinur Baxtiyor qizi'),
        rowJson('s2', 'Xudoyberdiyev Muhammadamin', record: recordJson('s2', source: 'MANUAL')),
        rowJson(
          's3',
          'Karimov Sardor',
          record: recordJson('s3', status: 'LATE', inAt: '08:12'),
        ),
        rowJson('s4', 'Nurmuhammedova Shahrizoda', record: recordJson('s4', status: 'ABSENT', inAt: null)),
      ]),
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
    testWidgets("$scale× shrift: E16 → E17 → E18 va tuzatish varag'i toshmaydi, ismlar butun", (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = scale;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      final server = _longNamesServer();
      await pumpTeacherApp(tester, server);

      await openClasses(tester);
      expect(find.byKey(const Key('classes.card.c-6b')), findsOneWidget);
      await _checkWholeScreen(tester);

      await tester.tap(find.byKey(const Key('classes.card.c-6b')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('class.attendance')), findsOneWidget);
      await _checkWholeScreen(tester);

      await tester.tap(find.byKey(const Key('class.attendance')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('mark.s1.present')), findsOneWidget);
      // Katta shriftda tugmalar 2 × 2: «Keldi» va «Kelmadi» bir ustunda.
      expect(
        tester.getTopLeft(find.byKey(const Key('mark.s1.absent'))).dx,
        tester.getTopLeft(find.byKey(const Key('mark.s1.present'))).dx,
      );
      await _checkWholeScreen(tester);

      final row = find.byKey(const Key('attendance.student.s2'));
      await tester.ensureVisible(row);
      await tester.pumpAndSettle();
      await tester.tap(row);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('correction.name')), findsOneWidget);
      _expectReadable(tester);

      final save = find.byKey(const Key('correction.save'));
      await tester.ensureVisible(find.byKey(const Key('correction.late')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('correction.late')));
      await tester.pumpAndSettle();
      await tester.ensureVisible(save);
      await tester.pumpAndSettle();
      await tester.tap(save);
      await tester.pumpAndSettle();
      expect(find.text('Sababni yozing.'), findsOneWidget);
      _expectReadable(tester);
      expect(tester.takeException(), isNull);
    });
  }
}
