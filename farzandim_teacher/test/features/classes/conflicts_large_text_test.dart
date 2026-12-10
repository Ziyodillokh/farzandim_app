// Katta shrift (egasi qoidasi): 1.6× va 2.0× da davomat ziddiyatlari (E23·c ro'yxati va har turdagi varaq) va sinf
// varag'idagi uchta karta — toshib ketish yo'q, uzun ismlar so'z o'rtasidan uzilmaydi, matn qirqilmaydi, tugmalar
// ustma-ust (asosiysi tepada). Har shriftda (1.0× ham) tugma yozuvi «…» bilan qisqarmaydi va sinf nomi («6-B»)
// chiziqchada uzilmaydi. Ilova shriftlari bilan (Onest, Unbounded).

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/readable_text.dart';
import '../attendance/support.dart';
import 'requests_support.dart';
import 'support.dart';

const _longName = 'Abdurahmonova Mohinur Baxtiyor qizi';

RecordingServer _longNamesServer() => requestsServer()
  ..on(
    'GET',
    conflictsPath,
    () => (
      status: 200,
      body: [
        conflictItem('k3', kind: 'EXCUSED_ARRIVAL', time: '08:12', name: _longName, status: 'EXCUSED', inAt: '08:12'),
        conflictItem('k2', kind: 'STEPPED_OUT', time: '08:20', name: 'Xudoyberdiyev Muhammadamin', inAt: '07:48'),
        conflictItem('k4', kind: 'ABSENT_ARRIVAL', time: '08:25', name: 'Nurmuhammedova Shahrizoda', status: 'LATE'),
        conflictItem('k1', kind: 'NOT_IN_CLASS', time: '08:31', name: _longName),
      ],
    ),
  );

void _expectReadable(WidgetTester tester) {
  expectNoMidWordBreaks(tester);
  expectNoClippedText(tester);
}

/// Varaq tugmalarining yozuvi to'liq (bir qatorga sig'adi) va sarlavhadagi «· 6-B» bir qatorda.
void _expectWholeLabels(WidgetTester tester) {
  final labels = find.descendant(of: find.byType(GButton), matching: find.byType(RichText));
  expect(labels, findsWidgets);
  for (final paragraph in tester.renderObjectList<RenderParagraph>(labels)) {
    expect(paragraph.didExceedMaxLines, isFalse, reason: '«${paragraph.text.toPlainText()}» qisqarib qoldi');
  }
  final eyebrow = tester.renderObject<RenderParagraph>(
    find.descendant(of: find.textContaining('DAVOMAT ZIDDIYATI'), matching: find.byType(RichText)),
  );
  final text = eyebrow.text.toPlainText();
  double lineOf(int offset) => eyebrow.getOffsetForCaret(TextPosition(offset: offset), Rect.zero).dy;
  expect(lineOf(text.length - 1), lineOf(text.lastIndexOf('-') - 1), reason: '«$text» sinf nomida uzildi');
}

/// Ziddiyat varag'ini ochadi, tugmalar yozuvini tekshiradi va yopadi.
Future<void> _checkLabels(WidgetTester tester, String id, {required String last}) async {
  final row = find.byKey(Key('conflicts.item.$id'));
  await tester.ensureVisible(row);
  await tester.pumpAndSettle();
  await tester.tap(row);
  await tester.pumpAndSettle();
  await tester.ensureVisible(find.byKey(Key('conflict.choice.$last')));
  await tester.pumpAndSettle();
  _expectWholeLabels(tester);
  Navigator.of(tester.element(find.byKey(const Key('conflict.name')))).pop();
  await tester.pumpAndSettle();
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

/// Ziddiyat varag'ini ochadi, tepadan pastgacha tekshiradi (tugmalar ustma-ust) va yopadi.
Future<void> _checkSheet(WidgetTester tester, String id, {required String primary, required String secondary}) async {
  final row = find.byKey(Key('conflicts.item.$id'));
  await tester.ensureVisible(row);
  await tester.pumpAndSettle();
  await tester.tap(row);
  await tester.pumpAndSettle();
  expect(find.byKey(const Key('conflict.name')), findsOneWidget);
  _expectReadable(tester);

  final primaryButton = find.byKey(Key('conflict.choice.$primary'));
  final secondaryButton = find.byKey(Key('conflict.choice.$secondary'));
  await tester.ensureVisible(secondaryButton);
  await tester.pumpAndSettle();
  _expectReadable(tester);
  _expectWholeLabels(tester);
  expect(tester.getTopLeft(primaryButton).dy, lessThan(tester.getTopLeft(secondaryButton).dy));
  expect(tester.getTopLeft(primaryButton).dx, tester.getTopLeft(secondaryButton).dx);

  Navigator.of(tester.element(find.byKey(const Key('conflict.name')))).pop();
  await tester.pumpAndSettle();
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(loadAppFonts);

  testWidgets("1.0× shrift: to'rt turdagi varaq tugmalari to'liq; sig'maganlari ustma-ust", (tester) async {
    await pumpTeacherApp(tester, _longNamesServer());
    await goTo(tester, AppRoutes.conflicts);

    await _checkLabels(tester, 'k1', last: 'excused');
    await _checkLabels(tester, 'k2', last: 'wentOutAllowed');
    await _checkLabels(tester, 'k3', last: 'keepExcused');
    await _checkLabels(tester, 'k4', last: 'absent');
    expect(tester.takeException(), isNull);
  });

  for (final scale in [1.6, 2.0]) {
    testWidgets("$scale× shrift: E23·c ro'yxati, to'rt turdagi varaq va sinf varag'idagi kartalar", (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = scale;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await pumpTeacherApp(tester, _longNamesServer());

      await goTo(tester, AppRoutes.conflicts);
      expect(find.byKey(const Key('conflicts.item.k1')), findsOneWidget);
      await _checkWholeScreen(tester);

      await _checkSheet(tester, 'k1', primary: 'foundInSchool', secondary: 'excused');
      expect(find.text('Ota-onaga 13\u00A0daq'), findsNothing, reason: 'varaq yopilgan');
      await _checkSheet(tester, 'k2', primary: 'leftEarly', secondary: 'wentOutAllowed');
      await _checkSheet(tester, 'k3', primary: 'present', secondary: 'keepExcused');
      await _checkSheet(tester, 'k4', primary: 'confirmArrived', secondary: 'absent');

      // Sinf varag'i: uchta karta katta shriftda ustma-ust.
      await goTo(tester, AppRoutes.classPage('c-6b'));
      await tester.ensureVisible(find.byKey(const Key('class.conflicts')));
      await tester.pumpAndSettle();
      expect(
        tester.getTopLeft(find.byKey(const Key('class.exits'))).dx,
        tester.getTopLeft(find.byKey(const Key('class.conflicts'))).dx,
      );
      await _checkWholeScreen(tester);
      expect(tester.takeException(), isNull);
    });
  }
}
