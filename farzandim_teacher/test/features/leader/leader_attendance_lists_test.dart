// «Davomat» bo'limlari (D04 «Kechikdi · 18» / «Kelmadi · 21») va sinf ichida (D05) kechikkanlar va oilaga xabar:
// `GET /leader/attendance/students?status=` sahifalab, qator → o'quvchi kartasi; «ota-onaga xabar ketdi · 08:45»
// (Toshkent vaqti), «ilovasiz oila». «Maktabda hozir» o'zgarishi (D03) matnlari. «Ustoz kafolati»: kim belgilagani va
// sinf rahbari ismi yo'q.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_attendance.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_home.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/leader_student_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../attendance/support.dart';
import 'manage_support.dart' show manageServer, tapKey;
import 'support.dart';

Finder _in(String key, Finder matching) => find.descendant(of: find.byKey(Key(key)), matching: matching);

/// «ota-onaga» — chiziqcha yonida bo'linmaydi.
const _otaOnaga = 'ota⁠-⁠onaga';

/// Holatga qarab javob; [totalPages] — «Kelmadi» sahifalari soni.
RecordingServer _listServer({int totalPages = 1}) {
  final server = manageServer();
  return server..on('GET', attendanceStudentsPath, () {
    final query = server.queries.last;
    final page = int.parse('${query['page']}');
    if (query['status'] == 'LATE') {
      return (
        status: 200,
        body: attendanceStudentsJson('LATE', [
          attendanceRowJson('s1', 'Aliyev Ali', status: 'LATE', inAt: '08:41'),
          attendanceRowJson('s7', 'Valiyeva Zarina', status: 'LATE', classId: 'c-7a', className: '7-A'),
        ]),
      );
    }
    return (
      status: 200,
      body: attendanceStudentsJson(
        'ABSENT',
        page == 1
            ? [
                attendanceRowJson('s1', 'Aliyev Ali', parentNotifiedAt: '2026-12-09T03:45:00.000Z'),
                attendanceRowJson('s8', 'Bakirov Sanjar', classId: 'c-7a', className: '7-A', parentApp: false),
              ]
            : [attendanceRowJson('s9', 'Davronova Laylo', classId: 'c-9b', className: '9-B')],
        page: page,
        totalPages: totalPages,
      ),
    );
  });
}

/// «Yana ko'rsatish» tugmasi (xato izohi ustida bo'lsa ham — tugmaning o'zi).
Future<void> _more(WidgetTester tester, String key) async {
  final button = find.descendant(of: find.byKey(Key(key)), matching: find.text("Yana ko'rsatish"));
  await tester.ensureVisible(button);
  await tester.pumpAndSettle();
  await tester.tap(button);
  await settle(tester);
}

Future<void> _openTab(WidgetTester tester, String tab) async {
  await openTab(tester, 'Davomat');
  await tester.tap(find.byKey(Key('segment.$tab')));
  await settle(tester);
}

List<Map<String, Object?>> _listQueries(RecordingServer server) => [
  for (final (index, call) in server.calls.indexed)
    if (call == 'GET $attendanceStudentsPath') server.queries[index],
];

void main() {
  group("Davomat bo'limlari (D04)", () {
    testWidgets("«Kechikdi · 18» / «Kelmadi · 21» — maktab yig'masidan; kechikkan: sinf va kelgan vaqti", (
      tester,
    ) async {
      final server = _listServer();
      await pumpLeaderApp(tester, server);
      await openTab(tester, 'Davomat');

      expect(_in('attendance.tabs', find.text('Sinflar')), findsOneWidget);
      expect(_in('attendance.tabs', find.text('Kechikdi$nbsp·${nbsp}18')), findsOneWidget);
      expect(_in('attendance.tabs', find.text('Kelmadi$nbsp·${nbsp}21')), findsOneWidget);
      // Bo'lim ochilmaguncha ro'yxat so'ralmaydi.
      expect(server.count('GET', attendanceStudentsPath), 0);

      await tester.tap(find.byKey(const Key('segment.late')));
      await settle(tester);
      expect(_listQueries(server), [
        {'status': 'LATE', 'page': '1'},
      ]);
      expect(find.byKey(const Key('attendance.summary')), findsNothing);
      expect(_in('attendance.late.row.s1', find.text('Aliyev Ali')), findsOneWidget);
      expect(
        _in('attendance.late.row.s1', find.text('${classLabel('6-B')}${dot}08:41${nbsp}da keldi')),
        findsOneWidget,
      );
      // Vaqt yozilmagan.
      expect(_in('attendance.late.row.s7', find.text('${classLabel('7-A')}${dot}Kechikib keldi')), findsOneWidget);

      // «Sinflar» ga qaytish — oldingi ko'rinish.
      await tester.tap(find.byKey(const Key('segment.classes')));
      await settle(tester);
      expect(find.byKey(const Key('attendance.summary')), findsOneWidget);
    });

    testWidgets('kelmagan: oilaga xabar (Toshkent vaqti), «ilovasiz oila», ilovada lekin xabar yetmagan — faqat sinf', (
      tester,
    ) async {
      final server = _listServer()
        ..on(
          'GET',
          attendanceStudentsPath,
          () => (
            status: 200,
            body: attendanceStudentsJson('ABSENT', [
              attendanceRowJson('s1', 'Aliyev Ali', parentNotifiedAt: '2026-12-09T03:45:00.000Z'),
              attendanceRowJson('s8', 'Bakirov Sanjar', classId: 'c-7a', className: '7-A', parentApp: false),
              attendanceRowJson('s9', 'Davronova Laylo', classId: 'c-9b', className: '9-B'),
            ]),
          ),
        );
      await pumpLeaderApp(tester, server);
      await _openTab(tester, 'absent');

      expect(_listQueries(server).single, {'status': 'ABSENT', 'page': '1'});
      expect(
        _in('attendance.absent.row.s1', find.text('${classLabel('6-B')}$dot$_otaOnaga xabar ketdi${dot}08:45')),
        findsOneWidget,
      );
      expect(_in('attendance.absent.row.s8', find.text('${classLabel('7-A')}${dot}ilovasiz oila')), findsOneWidget);
      expect(_in('attendance.absent.row.s9', find.text(classLabel('9-B'))), findsOneWidget);
      // Izoh ikki qatorgacha — vaqt «…» bilan kesilmaydi.
      final subtitle = tester.widget<Text>(_in('attendance.absent.row.s1', find.textContaining('xabar ketdi')));
      expect(subtitle.maxLines, 2);
    });

    testWidgets("qator — o'quvchi kartasi (sinf ichidagi yo'l)", (tester) async {
      await pumpLeaderApp(tester, _listServer());
      await _openTab(tester, 'late');

      await tapKey(tester, 'attendance.late.row.s1');
      expect(find.byType(LeaderStudentPage), findsOneWidget);
    });

    testWidgets("«Yana ko'rsatish» keyingi sahifani qo'shadi; xato — izoh, yuklanganlar qoladi", (tester) async {
      final server = _listServer(totalPages: 2);
      await pumpLeaderApp(tester, server);
      await _openTab(tester, 'absent');
      expect(find.byKey(const Key('attendance.absent.row.s9')), findsNothing);

      server.on('GET', attendanceStudentsPath, () => FakeServer.error(500, 'INTERNAL'));
      await _more(tester, 'attendance.absent.more');
      expect(find.byKey(const Key('attendance.absent.row.s1')), findsOneWidget);
      expect(_in('attendance.absent.more', find.byType(GNote)), findsOneWidget);

      server.on(
        'GET',
        attendanceStudentsPath,
        () => (
          status: 200,
          body: attendanceStudentsJson(
            'ABSENT',
            [attendanceRowJson('s9', 'Davronova Laylo', classId: 'c-9b', className: '9-B')],
            page: 2,
            totalPages: 2,
          ),
        ),
      );
      await _more(tester, 'attendance.absent.more');
      expect(find.byKey(const Key('attendance.absent.row.s1')), findsOneWidget);
      expect(find.byKey(const Key('attendance.absent.row.s9')), findsOneWidget);
      expect(find.byKey(const Key('attendance.absent.more')), findsNothing);
      expect(_listQueries(server).last, {'status': 'ABSENT', 'page': '2'});
    });

    testWidgets("birinchi sahifa xatosi — izoh va «Qayta urinish»; bo'sh — yaxshi xabar", (tester) async {
      final server = _listServer()..on('GET', attendanceStudentsPath, () => FakeServer.error(500, 'INTERNAL'));
      await pumpLeaderApp(tester, server);
      await _openTab(tester, 'late');
      expect(find.byKey(const Key('attendance.late.error')), findsOneWidget);

      server.on('GET', attendanceStudentsPath, () => (status: 200, body: attendanceStudentsJson('LATE', const [])));
      await tapKey(tester, 'attendance.late.retry');
      expect(find.byKey(const Key('attendance.late.error')), findsNothing);
      expect(find.byKey(const Key('attendance.late.empty')), findsOneWidget);
    });

    testWidgets("dam olish kuni bo'limlar yo'q", (tester) async {
      final server = _listServer()
        ..on('GET', attendancePath, () => (status: 200, body: attendanceJson(classes: const [])));
      await pumpLeaderApp(tester, server);
      await openTab(tester, 'Davomat');

      expect(find.byKey(const Key('attendance.dayOff')), findsOneWidget);
      expect(find.byKey(const Key('attendance.tabs')), findsNothing);
    });
  });

  group('Sinf ichida (D05)', () {
    RecordingServer classServer() => _listServer()
      ..on(
        'GET',
        classDayPath('c-6b'),
        () => (
          status: 200,
          body: leaderClassDayJson(
            missing: [
              missingJson('s1', 'Aliyev Ali', status: 'ABSENT', parentNotifiedAt: '2026-12-09T03:45:00.000Z'),
              missingJson('s2', 'Boboyeva Malika', status: 'ABSENT', reason: 'Kasal', parentApp: false),
              missingJson('s3', 'Karimov Sardor', status: 'ABSENT', parentApp: true),
              missingJson('s6', 'Rahimov Jamshid', status: 'LEFT_EARLY', outAt: '11:20', parentApp: false),
            ],
            late: [
              lateJson('s4', 'Davronov Jasur', inAt: '08:41'),
              lateJson('s5', 'Ergasheva Nilufar'),
            ],
          ),
        ),
      );

    Future<void> openClass(WidgetTester tester) async {
      await pumpLeaderApp(tester, classServer());
      await openTab(tester, 'Davomat');
      await tapKey(tester, 'attendance.class.c-6b');
    }

    testWidgets('«Kechikdi · 2» — kelgan vaqti bilan, «Kelmadi» va «Erta ketdi» orasida; qator → karta', (
      tester,
    ) async {
      await openClass(tester);

      final late = find.byKey(const Key('class.section.late'));
      await tester.ensureVisible(late);
      await tester.pumpAndSettle();
      expect(_in('class.section.late', find.text('KECHIKDI · 2')), findsOneWidget);
      expect(_in('class.late.s4', find.text('08:41${nbsp}da keldi')), findsOneWidget);
      expect(_in('class.late.s5', find.text('Kechikib keldi')), findsOneWidget);
      double top(String key) => tester.getTopLeft(find.byKey(Key(key), skipOffstage: false)).dy;
      expect(top('class.section.absent') < top('class.section.late'), isTrue);
      expect(top('class.section.late') < top('class.section.leftEarly'), isTrue);
      // Sinf rahbari ismi va yo'qlama vaqti yo'q (H4).
      expect(find.textContaining("Yo'qlama"), findsNothing);
      expect(find.textContaining('Sinf rahbari'), findsNothing);

      await tapKey(tester, 'class.late.s4');
      expect(find.byType(LeaderStudentPage), findsOneWidget);
    });

    testWidgets('kelmagan: «ota-onaga xabar ketdi · 08:45», «ilovasiz oila»; ilovada, xabar yetmagan — faqat sabab', (
      tester,
    ) async {
      await openClass(tester);

      expect(_in('class.student.s1', find.text('Sababsiz$dot$_otaOnaga xabar ketdi${dot}08:45')), findsOneWidget);
      expect(_in('class.student.s2', find.text('Kasal${dot}ilovasiz oila')), findsOneWidget);
      expect(_in('class.student.s3', find.text('Sababsiz')), findsOneWidget);
      // Erta ketganga oila izohi qo'shilmaydi.
      final leftEarly = find.byKey(const Key('class.student.s6'));
      await tester.ensureVisible(leftEarly);
      await tester.pumpAndSettle();
      expect(_in('class.student.s6', find.textContaining('ilovasiz')), findsNothing);
    });
  });

  group('matnlar', () {
    AttendanceTrend trend(double delta, {String previousDate = '2026-12-08'}) =>
        AttendanceTrend(previousDate: previousDate, delta: delta);

    test("o'zgarish: vergul bilan, minus belgisi, butun bo'lsa kasrsiz", () {
      expect(trendText(trend(1.2)), '+1,2%');
      expect(trendText(trend(-3.3)), '−3,3%');
      expect(trendText(trend(16.7)), '+16,7%');
      expect(trendText(trend(2)), '+2%');
      expect(trendText(trend(-100)), '−100%');
      expect(trendText(trend(0)), '0%');
      expect(trendText(trend(0.04)), '0%');
    });

    test("rang va ekran o'quvchi: kecha yoki oldingi o'quv kuni", () {
      expect(trendKind(trend(1.2)), GChipKind.ok);
      expect(trendKind(trend(-3.3)), GChipKind.warn);
      expect(trendKind(trend(0.04)), GChipKind.neutral);
      expect(trendSemantics(trend(1.2), '2026-12-09'), "Kechaga nisbatan 1,2 foiz ko'p");
      expect(
        trendSemantics(trend(-3.3, previousDate: '2026-12-05'), '2026-12-07'),
        "Oldingi o'quv kuniga nisbatan 3,3 foiz kam",
      );
      expect(trendSemantics(trend(0), '2026-12-09'), "Kechaga nisbatan o'zgarishsiz");
      // Oy va yil chegarasi.
      expect(trendSemantics(trend(5, previousDate: '2026-12-31'), '2027-01-01'), "Kechaga nisbatan 5 foiz ko'p");
    });

    test("server javobi: o'zgarish yo'q yoki buzilgan — belgisiz, qolgani o'qiladi", () {
      Map<String, Object?> attendance(Object? trend) => {
        'counts': countsJson(present: 10),
        'rate': 100,
        'trend': trend,
      };
      expect(
        SchoolAttendanceNow.fromJson(attendance({'previousDate': '2026-12-08', 'delta': -3.3})).trend?.delta,
        -3.3,
      );
      expect(SchoolAttendanceNow.fromJson(attendance(null)).trend, isNull);
      expect(SchoolAttendanceNow.fromJson(attendance({'delta': '1.2', 'previousDate': '2026-12-08'})).trend, isNull);
      expect(SchoolAttendanceNow.fromJson(attendance({'delta': 1.2})).trend, isNull);
      expect(SchoolAttendanceNow.fromJson({'counts': countsJson(present: 10), 'rate': 100}).trend, isNull);
    });

    test("sinf kuni: eski server `late` va oila maydonlarisiz — bo'sh va noma'lum", () {
      final day = LeaderClassDay.fromJson(
        {
          ...leaderClassDayJson(missing: [missingJson('s1', 'Aliyev Ali', status: 'ABSENT')]),
        }..remove('late'),
      );
      expect(day.late, isEmpty);
      expect(day.missing.single.parentApp, isNull);
      expect(day.missing.single.parentNotifiedAt, isNull);
      expect(missingSubtitle(day.missing.single), 'Sababsiz');

      final broken = MissingStudent.fromJson({
        ...missingJson('s1', 'Aliyev Ali', status: 'ABSENT'),
        'parentNotifiedAt': 'kecha',
        'parentApp': 'ha',
      });
      expect(broken.parentNotifiedAt, isNull);
      expect(broken.parentApp, isNull);
    });
  });
}
