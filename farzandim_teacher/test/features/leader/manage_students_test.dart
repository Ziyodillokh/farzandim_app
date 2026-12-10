// O'quvchilar ro'yxati (D05 → «O'quvchilar») va qidiruv («Boshqaruv» → O'quvchilar, «Maktab» → Karta / Qidirish):
// sinf ro'yxati sahifalab, «karta yo'q» belgisi, 2 belgidan kam — so'rov yo'q (izoh), yozish to'xtagach ~300 ms, matn
// o'zgarsa eski javob tashlanadi, sinf topilmasa (404) — tushunarli izoh, 1.6× va 2.0× shrift.

import 'dart:async';

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/features/leader/presentation/class_detail_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/class_students_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/leader_student_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/student_search_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../../support/readable_text.dart';
import '../attendance/support.dart';
import 'manage_support.dart';
import 'support.dart';

const _studentsPath = '/school/leader/students';
const _nb = ' ';
const _wj = '⁠';

Map<String, Object?> _student(
  String id,
  String name, {
  String? classId = 'c-6b',
  String? className = '6-B',
  bool card = true,
}) => {'id': id, 'fullName': name, 'classId': classId, 'className': className, 'hasActiveCard': card};

Reply _page(List<Map<String, Object?>> items, {int page = 1, int totalPages = 1}) =>
    (status: 200, body: pageJson(items, page: page, totalPages: totalPages, limit: 30));

/// `GET /school/leader/students` so'rovlari parametrlari, tartib bilan.
List<Map<String, Object?>> _queries(RecordingServer server) => [
  for (final (index, call) in server.calls.indexed)
    if (call == 'GET $_studentsPath') server.queries[index],
];

final Finder _search = find.descendant(
  of: find.byKey(const Key('students.search'), skipOffstage: false),
  matching: find.byType(EditableText, skipOffstage: false),
);

Finder _key(String key) => find.byKey(Key(key));

/// So'rov javobigacha bir necha kadr (kutish belgisi aylanayotganda `pumpAndSettle` tugamaydi).
Future<void> _frames(WidgetTester tester) async {
  for (var i = 0; i < 5; i++) {
    await tester.pump(const Duration(milliseconds: 10));
  }
}

Future<void> _openClass(WidgetTester tester, RecordingServer server) async {
  await pumpLeaderApp(tester, server);
  await openTab(tester, 'Davomat');
  await tapKey(tester, 'attendance.class.c-6b');
  expect(find.byType(LeaderClassPage), findsOneWidget);
}

Future<void> _openSearch(WidgetTester tester, RecordingServer server) async {
  await openManage(tester, server);
  await tapKey(tester, 'manage.tile.students');
  expect(find.byType(StudentSearchPage), findsOneWidget);
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group("Sinf o'quvchilari", () {
    testWidgets("butun ro'yxat sahifalab, «karta yo'q» belgisi; qator — o'quvchi kartasi", (tester) async {
      final server = manageServer();
      replySequence(server, 'GET', _studentsPath, [
        () => _page([_student('s1', 'Aliyev Ali'), _student('s7', 'Boboyev Bekzod', card: false)], totalPages: 2),
        () => _page([_student('s9', 'Valiyeva Zarina')], page: 2, totalPages: 2),
      ]);
      await _openClass(tester, server);

      expect(find.text("28${_nb}o'quvchi$_nb· karta holati"), findsOneWidget);
      await tapKey(tester, 'class.roster');
      expect(find.byType(LeaderClassStudentsPage), findsOneWidget);
      expect(find.text('6$_wj-${_wj}B'), findsOneWidget);
      expect(_queries(server), [
        {'classId': 'c-6b', 'page': '1', 'limit': '30'},
      ]);
      expect(_key('roster.student.s1'), findsOneWidget);
      expect(_key('noCard.s7'), findsOneWidget);
      expect(_key('noCard.s1'), findsNothing);
      expect(find.text("Kioskdan o'tolmaydi"), findsOneWidget);

      await tapKey(tester, 'roster.more');
      expect(_key('roster.student.s9'), findsOneWidget);
      expect(_key('roster.student.s1'), findsOneWidget);
      expect(_queries(server).last, {'classId': 'c-6b', 'page': '2', 'limit': '30'});
      expect(_key('roster.more'), findsNothing);

      await tapKey(tester, 'roster.student.s1');
      expect(find.byType(LeaderStudentPage), findsOneWidget);
      expect(server.count('GET', studentPath('s1')), 1);
      await goBack(tester);
      expect(find.byType(LeaderClassStudentsPage), findsOneWidget);
      await goBack(tester);
      expect(find.byType(LeaderClassPage), findsOneWidget);
    });

    testWidgets('sinf topilmadi (404) — tushunarli izoh va «Qayta urinish»', (tester) async {
      final server = manageServer()
        ..on('GET', _studentsPath, () => (status: 404, body: {'statusCode': 404, 'message': 'c-6b'}));
      await _openClass(tester, server);
      await tapKey(tester, 'class.roster');

      expect(_key('roster.error'), findsOneWidget);
      expect(find.textContaining('Sinf topilmadi'), findsOneWidget);
      await tapKey(tester, 'roster.retry');
      expect(server.count('GET', _studentsPath), 2);
    });

    testWidgets("ruxsat yo'q — «O'quvchilar» ko'rinmaydi", (tester) async {
      await _openClass(tester, leaderServer());
      expect(_key('class.roster'), findsNothing);
    });
  });

  group('Qidiruv', () {
    testWidgets("2 belgidan kam — so'rov yo'q, izoh; yozish to'xtagach 300 ms dan keyin bitta so'rov", (tester) async {
      final server = manageServer()
        ..on(
          'GET',
          _studentsPath,
          () => _page([
            _student('s1', 'Aliyev Ali'),
            _student('s5', 'Alimova Dildora', classId: 'c-7a', className: '7-A', card: false),
          ]),
        );
      await _openSearch(tester, server);
      expect(_key('students.hint'), findsOneWidget);

      await tester.enterText(_search, '  a ');
      await tester.pump(const Duration(seconds: 1));
      expect(_key('students.hint'), findsOneWidget);
      expect(server.count('GET', _studentsPath), 0);

      await tester.enterText(_search, 'Al');
      await tester.pump(const Duration(milliseconds: 100));
      await tester.enterText(_search, 'Ali ');
      await tester.pump(const Duration(milliseconds: 250));
      expect(_key('students.hint'), findsNothing);
      expect(server.count('GET', _studentsPath), 0);

      await tester.pump(const Duration(milliseconds: 60));
      await settle(tester);
      expect(_queries(server), [
        {'search': 'Ali', 'page': '1', 'limit': '30'},
      ]);
      expect(_key('students.row.s1'), findsOneWidget);
      expect(find.text('7$_wj-${_wj}A'), findsOneWidget);
      expect(_key('noCard.s5'), findsOneWidget);

      // Yana qisqa — natija darhol yo'qoladi, so'rov ketmaydi.
      await tester.enterText(_search, 'A');
      await tester.pump();
      expect(_key('students.row.s1'), findsNothing);
      expect(_key('students.hint'), findsOneWidget);
      await tester.pump(const Duration(seconds: 1));
      expect(server.count('GET', _studentsPath), 1);
    });

    testWidgets("matn o'zgarsa — kech kelgan eski javob ko'rsatilmaydi", (tester) async {
      final slow = Completer<Reply>();
      var calls = 0;
      FutureOr<Reply> reply() {
        calls++;
        return calls == 1 ? slow.future : _page([_student('s2', 'Alimov Sanjar')]);
      }

      final server = manageServer()..on('GET', _studentsPath, reply);
      await _openSearch(tester, server);

      await tester.enterText(_search, 'Ali');
      await tester.pump(studentSearchDebounce);
      await _frames(tester);
      expect(calls, 1);

      await tester.enterText(_search, 'Alim');
      await tester.pump(studentSearchDebounce);
      await settle(tester);
      expect(_key('students.row.s2'), findsOneWidget);

      slow.complete(_page([_student('s1', 'Aliyev Ali')]));
      await settle(tester);
      expect(_key('students.row.s1'), findsNothing);
      expect(_key('students.row.s2'), findsOneWidget);
      expect([for (final query in _queries(server)) query['search']], ['Ali', 'Alim']);
    });

    testWidgets('«Maktab» → «Karta» va «Qidirish»; «Qidirish» tugmasi kutmaydi; topilgan — kartasi', (tester) async {
      final server = manageServer()
        ..on(
          'GET',
          _studentsPath,
          () => _page([_student('s1', 'Aliyev Ali'), _student('s3', 'Sinfsiz Ali', className: null)]),
        );
      await pumpLeaderApp(tester, server);

      await tapKey(tester, 'school.quick.card');
      expect(find.byType(StudentSearchPage), findsOneWidget);
      expect(_key('students.cardNote'), findsOneWidget);
      await goBack(tester);

      await openTab(tester, 'Maktab');
      await tapKey(tester, 'school.quick.search');
      expect(_key('students.cardNote'), findsNothing);

      await tester.enterText(_search, 'Ali');
      await tester.testTextInput.receiveAction(TextInputAction.search);
      await _frames(tester);
      expect(server.count('GET', _studentsPath), 1);
      await settle(tester);
      expect(find.text('Sinfsiz'), findsOneWidget);
      expect(server.count('GET', _studentsPath), 1);

      await tapKey(tester, 'students.row.s1');
      expect(find.byType(LeaderStudentPage), findsOneWidget);
      expect(server.count('GET', studentPath('s1')), 1);
      await goBack(tester);
      expect(find.byType(StudentSearchPage), findsOneWidget);
      expect(_key('students.row.s1'), findsOneWidget);
    });

    testWidgets("ruxsat yo'q — «O'quvchilar», «Karta», «Qidirish» ko'rinmaydi", (tester) async {
      final server = manageServer()
        ..on(
          'GET',
          mePath,
          () => (status: 200, body: manageMe(permissions: ['schoolMode.view', 'staff.view'])),
        );
      await pumpLeaderApp(tester, server);
      expect(find.byKey(const Key('school.quick.search'), skipOffstage: false), findsNothing);
      expect(find.byKey(const Key('school.quick.card'), skipOffstage: false), findsNothing);
      await openTab(tester, 'Boshqaruv');
      expect(_key('manage.tile.students'), findsNothing);
    });
  });

  group('Katta shrift', () {
    setUpAll(loadAppFonts);

    for (final scale in [1.6, 2.0]) {
      testWidgets("$scale×: sinf o'quvchilari va qidiruv natijasi toshmaydi, ism so'z o'rtasidan uzilmaydi", (
        tester,
      ) async {
        tester.platformDispatcher.textScaleFactorTestValue = scale;
        addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
        final rows = [
          _student('s1', "Nurmuhammedova Shahrizoda Abdug'aniyevna", card: false),
          _student('s2', 'Xudoyberdiyev Muhammadamin Baxtiyor o‘g‘li', className: '10-A'),
        ];
        final server = manageServer()..on('GET', _studentsPath, () => _page(rows, totalPages: 2));

        await _openClass(tester, server);
        expectNoMidWordBreaks(tester);
        expectNoClippedText(tester);
        await tapKey(tester, 'class.roster');
        expect(_key('roster.student.s1'), findsOneWidget);
        expectNoMidWordBreaks(tester);
        expectNoClippedText(tester);

        await goToManagePage(tester, AppRoutes.leaderStudents);
        await tester.enterText(_search, 'Nur');
        await tester.pump(studentSearchDebounce);
        await settle(tester);
        expect(_key('students.row.s2'), findsOneWidget);
        expectNoMidWordBreaks(tester);
        expectNoClippedText(tester);
        expect(tester.takeException(), isNull);
      });
    }
  });
}
