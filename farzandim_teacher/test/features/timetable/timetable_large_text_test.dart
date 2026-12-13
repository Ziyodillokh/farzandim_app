// Katta shrift (egasi qoidasi «Matn buzilmaydi»): 1.6× va 2.0× da «Dars jadvali» ekranlari — sinf tanlovi, haftalik
// jadval (uzun ism va fan), tahrir varag'i, «Kunni nusxalash», o'rinbosarlar va tayinlash varag'i, «Haftalik jadval» —
// so'z o'rtasidan uzilmaydi, matn qirqilmaydi. Ilova shriftlari bilan.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/readable_text.dart';
import '../attendance/support.dart';
import '../leader/manage_support.dart';
import '../leader/support.dart';
import 'timetable_support.dart';

const _longTeacher = 'Abdurahmonova Muxlisaxon Baxtiyor qizi';
const _longSubject = "Chaqiruvgacha harbiy ta'lim asoslari";

RecordingServer _longServer() {
  final server = timetableServer()
    ..on(
      'GET',
      timetablePath('c-5a'),
      () => (
        status: 200,
        body: timetableJson(
          lessons: [
            ...defaultLessons(),
            lessonJson(
              'l7',
              3,
              4,
              _longSubject,
              room: '305-B',
              teacherName: _longTeacher,
              teacher: (staffId: 'st-long', fullName: _longTeacher, pinned: true),
            ),
          ],
        ),
      ),
    )
    ..on(
      'GET',
      substitutionsPath,
      () => (
        status: 200,
        body: substitutionsJson(
          items: [substitutionJson('sub-1', subject: _longSubject, staffId: 'st-long', staffName: _longTeacher)],
        ),
      ),
    );
  return server;
}

void _expectReadable(WidgetTester tester) {
  expectNoMidWordBreaks(tester);
  expectNoClippedText(tester);
}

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

Future<void> _closeSheet(WidgetTester tester, String key) async {
  Navigator.of(tester.element(find.byKey(Key(key)))).pop();
  await tester.pumpAndSettle();
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(loadAppFonts);

  for (final scale in [1.6, 2.0]) {
    testWidgets("$scale× shrift: sinf tanlovi, jadval, tahrir, nusxalash, o'rinbosarlar", (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = scale;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await openManage(tester, _longServer());

      await tapKey(tester, 'manage.tile.timetable');
      await _checkWholeScreen(tester);

      await tapKey(tester, 'timetableClasses.class.c-5a');
      await _checkWholeScreen(tester);

      await tapShown(tester, cellRow(3, 4));
      expect(find.byKey(const Key('lessonEditor')), findsOneWidget);
      _expectReadable(tester);
      await tapKey(tester, 'lessonEditor.allSubjects');
      _expectReadable(tester);
      await tapKey(tester, 'lessonEditor.room');
      await tester.enterText(find.byKey(const Key('lessonEditor.room')), '305-C');
      await tester.pump();
      await tapKey(tester, 'lessonEditor.done');
      // Saqlash paneli (katta shriftda tugmalar ustma-ust).
      expect(find.byKey(const Key('timetable.saveBar')), findsOneWidget);
      _expectReadable(tester);

      await tapKey(tester, 'timetable.copyDay');
      _expectReadable(tester);
      await _closeSheet(tester, 'copyDay');

      await tester.drag(find.byType(Scrollable).first, const Offset(0, 4000));
      await tester.pumpAndSettle();
      await tester.tap(find.text("O'rinbosarlar"));
      await tester.pumpAndSettle();
      await _checkWholeScreen(tester);

      await tapKey(tester, 'subs.add');
      _expectReadable(tester);
    });

    testWidgets('$scale× shrift: «Haftalik jadval»', (tester) async {
      tester.platformDispatcher.textScaleFactorTestValue = scale;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await pumpLeaderApp(tester, weekServer());

      await tapKey(tester, 'home.week');
      await _checkWholeScreen(tester);
      await tapKey(tester, 'myWeek.day.2026-12-10');
      _expectReadable(tester);
    });
  }
}
