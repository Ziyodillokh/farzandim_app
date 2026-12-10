// «Davomat» (D04): maktab bo'yicha yig'ma, sinflar server tartibida (kechikkan yo'qlama → eng past foiz), foizsiz sinf «—»;
// sinf ichida (D05): kelmagan / erta ketgan / belgilanmagan bo'limlari, «Sababli» belgisi, vasiyga bir bosishda qo'ng'iroq.

import 'package:farzandim_teacher/features/leader/presentation/attendance_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/class_detail_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart' show RenderParagraph;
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
      expect(find.text(classLabel('6-B')), findsWidgets);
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
      expect(_in('class.guardian.0', find.text('Onasi')), findsOneWidget);
      expect(_in('class.guardian.0', find.text(phoneText('+998971112233'))), findsOneWidget);
      expect(_in('class.guardian.1', find.text('Otasi')), findsOneWidget);
      expect(_in('class.guardian.1', find.text(phoneText('+998974445566'))), findsOneWidget);

      await tester.tap(find.byKey(const Key('class.guardian.1')));
      await settle(tester);
      expect(dialer.calls, ['+998974445566']);
      expect(find.byKey(const Key('class.guardians')), findsNothing);
    });

    testWidgets("tor ekran: vasiy raqami o'z qatorida, kesilmaydi (kichrayadi); ismsiz vasiy — qarindoshligi", (
      tester,
    ) async {
      final server = leaderServer()
        ..on(
          'GET',
          classDayPath('c-6b'),
          () => (
            status: 200,
            body: leaderClassDayJson(
              missing: [
                missingJson(
                  's5',
                  'Abdurahmonova Mohinur',
                  status: 'ABSENT',
                  guardians: [
                    guardianJson('Abdurahmonova Gulchehra Ismoilovna', 'GRANDPARENT', '+998901234567'),
                    {'name': '', 'relation': 'MOTHER', 'phone': '+998935551122'},
                  ],
                ),
              ],
            ),
          ),
        );
      final dialer = FakeDialer();
      await pumpLeaderApp(tester, server, dialer: dialer);
      tester.view.physicalSize = const Size(960, 2340); // 320 dp
      await tester.pumpAndSettle();
      await _openClass(tester, 'c-6b');
      await _tapVisible(tester, find.byKey(const Key('class.call.s5')));

      for (final index in [0, 1]) {
        final phone = tester.widget<Text>(_in('class.guardian.$index', find.byKey(const Key('class.guardian.phone'))));
        expect(phone.maxLines, 1);
        expect(phone.softWrap, isFalse);
        expect(phone.overflow, isNot(TextOverflow.ellipsis));
        final paragraph = tester.renderObject<RenderParagraph>(
          find.descendant(
            of: _in('class.guardian.$index', find.byKey(const Key('class.guardian.phone'))),
            matching: find.byType(RichText),
          ),
        );
        expect(paragraph.didExceedMaxLines, isFalse);
      }
      expect(_in('class.guardian.0', find.text('Buvisi / bobosi')), findsOneWidget);
      // Ismsiz vasiy: sarlavhada «Onasi», qarindoshlik qatori takrorlanmaydi.
      expect(_in('class.guardian.1', find.text('Onasi')), findsOneWidget);
      expect(_in('class.guardian.1', find.byKey(const Key('class.guardian.relation'))), findsNothing);

      await tester.tap(find.byKey(const Key('class.guardian.1')));
      await settle(tester);
      expect(dialer.calls, ['+998935551122']);
    });

    testWidgets("buzilgan qatorlar tashlab ketiladi: id'siz o'quvchi, raqamli ism, ismsiz o'quvchi ko'rinadi", (
      tester,
    ) async {
      final server = leaderServer()
        ..on(
          'GET',
          classDayPath('c-6b'),
          () => (
            status: 200,
            body: leaderClassDayJson(
              missing: [
                {...missingJson('x', 'Idsiz Bola', status: 'ABSENT'), 'studentId': null},
                missingJson(
                  's1',
                  'Aliyev Ali',
                  status: 'ABSENT',
                  guardians: [
                    {'name': 'Buzilgan', 'relation': 'MOTHER', 'phone': 998901234567},
                    guardianJson('Aliyev Vali', 'FATHER', '+998901112233'),
                  ],
                ),
                {...missingJson('s6', '', status: 'ABSENT'), 'name': null},
              ],
            ),
          ),
        )
        ..on(
          'GET',
          attendancePath,
          () => (
            status: 200,
            body: attendanceJson(
              classes: [
                {...classRowJson('c-1a', '1-A', counts: countsJson(present: 1), rate: 100), 'counts': null},
                classRowJson('c-6b', '6-B', counts: countsJson(present: 22, late: 2, absent: 4, excused: 1), rate: 83),
              ],
            ),
          ),
        );
      final dialer = FakeDialer();
      await pumpLeaderApp(tester, server, dialer: dialer);
      await _openAttendance(tester);
      expect(find.byKey(const Key('attendance.error')), findsNothing);
      expect(find.text('SINFLAR · 1'), findsOneWidget);
      expect(find.byKey(const Key('attendance.class.c-1a')), findsNothing);

      await _openClass(tester, 'c-6b');
      expect(find.byKey(const Key('class.error')), findsNothing);
      expect(find.text('KELMADI · 2'), findsOneWidget);
      expect(_in('class.student.s6', find.text("Ism ko'rsatilmagan")), findsOneWidget);
      // Buzilgan vasiy tashlab ketildi — qolgan bittasiga darhol qo'ng'iroq.
      await _tapVisible(tester, find.byKey(const Key('class.call.s1')));
      expect(dialer.calls, ['+998901112233']);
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
