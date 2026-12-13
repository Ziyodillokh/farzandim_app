// «Haftalik jadval» (har qanday xodim): «Bugun» dan kirish, bugun oldindan tanlangan, o'rinbosarlik darsi belgili,
// bayram kuni izohi, keyingi / oldingi hafta (so'rovda hafta sanasi), bugungi darsni bosish — «Dars varag'i».

import 'package:farzandim_teacher/features/timetable/presentation/my_week_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../leader/manage_support.dart';
import '../leader/support.dart';
import 'timetable_support.dart';

const _nb = ' ';
const _dot = '$_nb· ';

Finder _inLesson(String date, int periodNo, String text) =>
    find.descendant(of: find.byKey(Key('myWeek.lesson.$date.$periodNo')), matching: find.text(text));

Future<void> _openWeek(WidgetTester tester) async {
  final server = weekServer();
  await pumpLeaderApp(tester, server);
  await tapKey(tester, 'home.week');
  expect(find.byType(MyWeekPage), findsOneWidget);
}

void main() {
  testWidgets("bugun tanlangan: darslar, «Hozir», o'rinbosarlik belgisi; bayram va bo'sh kun", (tester) async {
    final server = weekServer();
    await pumpLeaderApp(tester, server);
    await tapKey(tester, 'home.week');

    expect(find.text('Haftalik jadval'), findsOneWidget);
    expect(find.text('7–12⁠-⁠dekabr'), findsOneWidget);
    expect(server.last('GET', myWeekPath)?.uri.queryParameters['date'], '2026-12-07');
    expect(find.text('Bugun${_dot}9⁠-⁠dekabr'), findsOneWidget);
    expect(_inLesson('2026-12-09', 1, '5-A${_dot}Matematika'), findsOneWidget);
    expect(_inLesson('2026-12-09', 1, '204${_nb}xona'), findsOneWidget);
    expect(_inLesson('2026-12-09', 1, 'Hozir'), findsOneWidget);
    expect(_inLesson('2026-12-09', 2, '7-B${_dot}Robototexnika'), findsOneWidget);
    expect(find.byKey(const Key('myWeek.sub.2026-12-09.2')), findsOneWidget);
    expect(_inLesson('2026-12-09', 2, "Xona ko'rsatilmagan${_dot}boshqa ustoz o'rniga"), findsOneWidget);
    expect(find.byKey(const Key('myWeek.current')), findsOneWidget);

    await tapKey(tester, 'myWeek.day.2026-12-10');
    expect(find.text("Bayram: Konstitutsiya kuni — dars yo'q."), findsOneWidget);

    await tapKey(tester, 'myWeek.day.2026-12-08');
    expect(find.byKey(const Key('myWeek.free.2026-12-08')), findsOneWidget);

    await tapKey(tester, 'myWeek.day.2026-12-07');
    expect(_inLesson('2026-12-07', 2, '6-A${_dot}Matematika'), findsOneWidget);
    expect(_inLesson('2026-12-07', 1, 'Hozir'), findsNothing, reason: 'holat faqat bugungi darslarda');
  });

  testWidgets('keyingi hafta va «Bu haftaga qaytish»', (tester) async {
    await _openWeek(tester);

    await tapKey(tester, 'myWeek.next');
    expect(find.text('14–19⁠-⁠dekabr'), findsOneWidget);
    expect(find.byKey(const Key('myWeek.free.2026-12-16')), findsOneWidget, reason: 'xuddi shu hafta kuni tanlangan');
    await tapKey(tester, 'myWeek.day.2026-12-14');
    expect(_inLesson('2026-12-14', 3, '8-V${_dot}Fizika'), findsOneWidget);

    await tapKey(tester, 'myWeek.today');
    expect(find.text('7–12⁠-⁠dekabr'), findsOneWidget);
    expect(find.text('Bugun${_dot}9⁠-⁠dekabr'), findsOneWidget);

    await tapKey(tester, 'myWeek.prev');
    expect(find.text('30⁠-⁠noyabr – 5⁠-⁠dekabr'), findsOneWidget);
  });

  testWidgets("bugungi darsni bosish — «Dars varag'i»", (tester) async {
    await _openWeek(tester);

    await tapShown(tester, find.byKey(const Key('myWeek.lesson.2026-12-09.1')));
    expect(find.byKey(const Key('lessonSheet')), findsOneWidget);
    expect(find.text('5-A · Matematika'), findsWidgets);
  });
}
