// «Davomat» (D04): maktab bo'yicha yig'ma, sinflar server tartibida (kechikkan yo'qlama → eng past foiz), foizsiz sinf «—»;
// sinf ichida (D05): kelmagan / erta ketgan / belgilanmagan bo'limlari, «Sababli» belgisi, vasiyga bir bosishda qo'ng'iroq.

import 'package:farzandim_teacher/features/leader/presentation/attendance_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/class_detail_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../classes/support.dart' show backButton;
import 'support.dart';

Finder _in(String key, Finder matching) => find.descendant(of: find.byKey(Key(key)), matching: matching);

Future<void> _openAttendance(WidgetTester tester) => openTab(tester, 'Davomat');

Future<void> _openClass(WidgetTester tester, String classId) async {
  await _openAttendance(tester);
  final row = find.byKey(Key('attendance.class.$classId'));
  await tester.ensureVisible(row);
  await tester.pumpAndSettle();
  await tester.tap(row);
  await settle(tester);
}

Future<void> _tapVisible(WidgetTester tester, Finder finder) async {
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
  await tester.tap(finder);
  await settle(tester);
}

void main() {
  group('Davomat (D04)', () {
    testWidgets("maktab yig'masi va sinflar server tartibida; kechikkan yo'qlama — vaqtsiz, ismsiz", (tester) async {
      await pumpLeaderApp(tester, leaderServer());
      await _openAttendance(tester);

      expect(find.byType(LeaderAttendancePage), findsOneWidget);
      expect(
        tester.widget<Text>(find.byKey(const Key('attendance.summary.came'))).data,
        'Maktab · ${ofTotal(618, 648)}',
      );
      expect(_in('attendance.summary', find.text('95%')), findsOneWidget);
      expect(find.text('SINFLAR · 4'), findsOneWidget);

      final tops = [
        for (final id in ['c-5a', 'c-6b', 'c-7a', 'c-9b'])
          tester.getTopLeft(find.byKey(Key('attendance.class.$id'))).dy,
      ];
      expect(tops, [...tops]..sort());

      // Yo'qlama kechikkan sinf: sariq yozuv, foiz yo'q («—»), vaqt va o'qituvchi ismi yo'q.
      expect(_in('attendance.class.c-5a', find.text("Yo'qlama kutilmoqda")), findsOneWidget);
      expect(_in('attendance.class.c-5a', find.text("28 o'quvchi")), findsOneWidget);
      expect(_in('attendance.class.c-5a', find.text('—')), findsOneWidget);
      for (final text in tester.widgetList<Text>(_in('attendance.class.c-5a', find.byType(Text)))) {
        expect(RegExp(r'\d{1,2}:\d{2}').hasMatch(text.data ?? ''), isFalse, reason: text.data);
      }

      expect(_in('attendance.class.c-6b', find.text('${ofTotal(24, 29)} keldi')), findsOneWidget);
      expect(_in('attendance.class.c-6b', find.text('4 kelmadi · 1 sababli · 2 kechikdi')), findsOneWidget);
      expect(_in('attendance.class.c-6b', find.text('83%')), findsOneWidget);
      expect(_in('attendance.class.c-9b', find.text('Hamma vaqtida keldi')), findsOneWidget);
    });

    testWidgets("foizi yo'q (hali belgilanmagan) sinf — «—»", (tester) async {
      final server = leaderServer()
        ..on(
          'GET',
          attendancePath,
          () => (
            status: 200,
            body: attendanceJson(
              classes: [classRowJson('c-8a', '8-A', counts: countsJson(pending: 31), rate: null)],
            ),
          ),
        );
      await pumpLeaderApp(tester, server);
      await _openAttendance(tester);

      expect(_in('attendance.class.c-8a', find.text('Hali belgilanmagan')), findsOneWidget);
      expect(_in('attendance.class.c-8a', find.text('—')), findsOneWidget);
    });

    testWidgets("sinf yo'q (dam olish kuni) — izoh", (tester) async {
      final server = leaderServer()..on('GET', attendancePath, () => (status: 200, body: attendanceJson(classes: [])));
      await pumpLeaderApp(tester, server);
      await _openAttendance(tester);

      expect(find.byKey(const Key('attendance.dayOff')), findsOneWidget);
    });
  });

  group('Sinf ichida (D05)', () {
    testWidgets("bo'limlar, izohlar, «Sababli»; orqaga — sinflar ro'yxati", (tester) async {
      await pumpLeaderApp(tester, leaderServer());
      await _openClass(tester, 'c-6b');

      expect(find.byType(LeaderClassPage), findsOneWidget);
      expect(find.text('6-B'), findsWidgets);
      expect(_in('class.header', find.text("${ofTotal(25, 28)} o'quvchi")), findsOneWidget);

      expect(_in('class.section.absent', find.text('KELMADI · 2')), findsOneWidget);
      expect(_in('class.section.absent', find.byKey(const Key('class.student.s1'))), findsOneWidget);
      expect(_in('class.section.absent', find.byKey(const Key('class.student.s2'))), findsOneWidget);
      expect(_in('class.student.s1', find.text('Sababsiz')), findsOneWidget);
      expect(_in('class.student.s2', find.text('Kasal')), findsOneWidget);
      expect(_in('class.student.s2', find.text('Sababli')), findsOneWidget);
      // Sababli — qo'ng'iroq tugmasi o'rnida belgi.
      expect(find.byKey(const Key('class.call.s2')), findsNothing);

      final leftEarly = find.byKey(const Key('class.section.leftEarly'));
      await tester.ensureVisible(leftEarly);
      await tester.pumpAndSettle();
      expect(_in('class.section.leftEarly', find.text('ERTA KETDI · 1')), findsOneWidget);
      expect(_in('class.student.s3', find.text('11:20 da ketdi')), findsOneWidget);

      final pending = find.byKey(const Key('class.section.pending'));
      await tester.ensureVisible(pending);
      await tester.pumpAndSettle();
      expect(_in('class.section.pending', find.text('BELGILANMAGAN · 1')), findsOneWidget);
      expect(_in('class.student.s4', find.text('Hali belgilanmagan')), findsOneWidget);
      // Raqami yo'q — qo'ng'iroq tugmasi yo'q.
      expect(find.byKey(const Key('class.call.s4')), findsNothing);
      expect(find.text('Belgilashni sinf rahbari yoki admin qiladi.'), findsOneWidget);

      await tester.tap(backButton.first);
      await settle(tester);
      expect(find.byType(LeaderClassPage), findsNothing);
      expect(find.byType(LeaderAttendancePage), findsOneWidget);
    });

    testWidgets("bitta vasiy — darhol qo'ng'iroq", (tester) async {
      final dialer = FakeDialer();
      await pumpLeaderApp(tester, leaderServer(), dialer: dialer);
      await _openClass(tester, 'c-6b');

      await _tapVisible(tester, find.byKey(const Key('class.call.s1')));
      expect(dialer.calls, ['+998901234567']);
      expect(find.byKey(const Key('class.guardians')), findsNothing);
    });

    testWidgets("ikki vasiy — kimga ekanini so'raydi; tanlangani teriladi", (tester) async {
      final dialer = FakeDialer();
      await pumpLeaderApp(tester, leaderServer(), dialer: dialer);
      await _openClass(tester, 'c-6b');

      await _tapVisible(tester, find.byKey(const Key('class.call.s3')));
      expect(find.byKey(const Key('class.guardians')), findsOneWidget);
      expect(find.text("Kimga qo'ng'iroq qilasiz?"), findsOneWidget);
      expect(_in('class.guardian.0', find.text('Karimova Zulfiya')), findsOneWidget);
      expect(_in('class.guardian.0', find.text('Onasi · ${phoneText('+998971112233')}')), findsOneWidget);
      expect(_in('class.guardian.1', find.text('Otasi · ${phoneText('+998974445566')}')), findsOneWidget);

      await tester.tap(find.byKey(const Key('class.guardian.1')));
      await settle(tester);
      expect(dialer.calls, ['+998974445566']);
      expect(find.byKey(const Key('class.guardians')), findsNothing);
    });

    testWidgets('telefon ilovasi ochilmasa — raqam xabarda', (tester) async {
      await pumpLeaderApp(tester, leaderServer(), dialer: FakeDialer(succeeds: false));
      await _openClass(tester, 'c-6b');

      await _tapVisible(tester, find.byKey(const Key('class.call.s1')));
      expect(find.text("Qo'ng'iroqni boshlab bo'lmadi. Raqam: ${phoneText('+998901234567')}"), findsOneWidget);
    });

    testWidgets("hamma maktabda — kelmagan yo'q; dam olish kuni — izoh", (tester) async {
      final server = leaderServer()
        ..on('GET', classDayPath('c-6b'), () => (status: 200, body: leaderClassDayJson(missing: [])));
      await pumpLeaderApp(tester, server);
      await _openClass(tester, 'c-6b');
      expect(find.byKey(const Key('class.allHere')), findsOneWidget);
      expect(find.byKey(const Key('class.section.absent')), findsNothing);

      await tester.pumpWidget(const SizedBox());
      final dayOff = leaderServer()
        ..on('GET', classDayPath('c-6b'), () => (status: 200, body: leaderClassDayJson(schoolDay: false, missing: [])));
      await pumpLeaderApp(tester, dayOff);
      await _openClass(tester, 'c-6b');
      expect(find.byKey(const Key('class.dayOff')), findsOneWidget);
      expect(find.byKey(const Key('class.header')), findsNothing);
    });
  });
}
