import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/attendance/presentation/roll_call_page.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_page.dart';
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/home/home_page.dart';
import 'package:farzandim_teacher/features/home/lesson_sheet.dart';
import 'package:farzandim_teacher/features/homework/presentation/homework_texts.dart';
import 'package:farzandim_teacher/features/homework/presentation/new_homework_page.dart';
import 'package:farzandim_teacher/features/homework/presentation/pick_chip.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fake_core.dart';
import '../support/fake_lock.dart';

/// 09:00 Toshkent (UTC+5).
final _now = DateTime.utc(2026, 12, 9, 4);

const _todayPath = '/school/attendance/classes/class-1/today';

Map<String, Object?> _me({
  List<String> hats = const ['TEACHER'],
  List<String> permissions = const ['attendance.view'],
}) => {
  ...FakeServer.me(),
  'classes': [
    {
      'id': 'class-1',
      'name': '5-A',
      'hats': hats,
      'subjects': <String>['MATH'],
    },
  ],
  'permissions': permissions,
};

Map<String, Object?> _row(String id, String? status) => {
  'studentId': id,
  'name': "O'quvchi $id",
  'studentCode': 'P-$id',
  'record': status == null
      ? null
      : {
          'id': 'rec-$id',
          'date': '2026-12-09',
          'studentId': id,
          'classId': 'class-1',
          'status': status,
          'inAt': '07:50',
          'outAt': null,
          'source': 'CARD',
          'corrections': <Object?>[],
          'parentNotified': false,
        },
};

Map<String, Object?> _teaching(List<String> subjects) => {
  'primaryHomework': false,
  'items': [
    {
      'classId': 'class-1',
      'className': '5-A',
      'grade': 5,
      'subjects': subjects,
      'homeroom': false,
      'anySubject': false,
    },
  ],
};

Map<String, Object?> _board({required int periodNo, String status = 'OPEN'}) => {
  'absenceMode': 'ROLLCALL',
  'rollCallWindowMinutes': 20,
  'absenceModeChangedAt': '2026-12-01T05:00:00.000Z',
  'items': [
    {
      'id': status == 'OPEN' ? null : 'rc-1',
      'classId': 'class-1',
      'className': '5-A',
      'date': '2026-12-09',
      'periodNo': periodNo,
      'lessonStart': '09:00',
      'closesAt': '09:20',
      'status': status,
      'doorData': true,
      'students': [
        {'id': 's1', 'name': "O'quvchi s1", 'entered': true, 'recordStatus': 'PRESENT', 'outcome': 'IN_CLASS'},
      ],
    },
  ],
};

Map<String, Object?> _exit(String id, {required String status, required String time}) => {
  'id': id,
  'studentId': 'stu-$id',
  'classId': 'class-1',
  'date': '2026-12-09',
  'time': time,
  'reason': 'Shifokor qabuli',
  'pickupBy': 'Karimov Akmal · otasi',
  'status': status,
  'requestedAt': '2026-12-09T03:02:00.000Z',
  'decidedByStaffId': status == 'PENDING' ? null : 'staff-1',
  'decidedAt': status == 'PENDING' ? null : '2026-12-09T03:10:00.000Z',
  'rejectReason': status == 'REJECTED' ? 'TIME_UNSUITABLE' : null,
  'studentName': 'Karimov Sardor',
  'className': '5-A',
  'decidedByName': null,
};

/// «Bugun»: hozirgi dars — boshqa o'qituvchining o'rniga (`substitute: true`).
Map<String, Object?> _substituteToday({required String classId}) {
  final today = FakeServer.today();
  final lesson = (today['lessons']! as List<Object?>).single! as Map<String, Object?>;
  return {
    ...today,
    'lessons': [
      {...lesson, 'classId': classId, 'substitute': true},
    ],
  };
}

void main() {
  late FakeServer server;

  setUp(() {
    server = FakeServer()..on('POST', '/school/auth/mobile/refresh', () => (status: 200, body: FakeServer.grant()));
  });

  Future<void> pumpHome(WidgetTester tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          parvozCoreProvider.overrideWithValue(
            fakeCore(
              server,
              store: MemoryStore(const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.s')),
            ),
          ),
          initialSignedInProvider.overrideWithValue(true),
          attendanceClockProvider.overrideWithValue(() => _now),
          ...openLockOverrides(),
        ],
        child: const UstozApp(),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byType(HomePage), findsOneWidget);
  }

  Future<void> openSheet(WidgetTester tester) async {
    await tester.tap(find.byKey(const Key('home.focus')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('lessonSheet')), findsOneWidget);
  }

  group("Dars varag'i (E07)", () {
    testWidgets("darsni bosganda — dars, vaqt va xona; qo'shimcha ma'lumot bo'lmasa ham ochiladi", (tester) async {
      await pumpHome(tester);

      await openSheet(tester);

      expect(find.text('2-DARS · HOZIR'), findsOneWidget);
      expect(find.byKey(const Key('lessonSheet.title')), findsOneWidget);
      expect(find.text('09:00⁠–⁠09:45'), findsOneWidget);
      expect(find.text('204'), findsOneWidget);
      expect(find.byKey(const Key('lessonSheet.classPage')), findsOneWidget);
      // `/me/teaching`, yo'qlama, sinf kuni — serverda yo'q: o'sha qismlar ko'rinmaydi.
      expect(find.byKey(const Key('lessonSheet.homework')), findsNothing);
      expect(find.byKey(const Key('lessonSheet.rollCall')), findsNothing);
      expect(find.byKey(const Key('lessonSheet.inside')), findsNothing);
    });

    testWidgets("kunning darslari ro'yxatidan ham ochiladi", (tester) async {
      await pumpHome(tester);

      await tester.tap(find.text('2-dars · 09:00⁠–⁠09:45 · 204').last);
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('lessonSheet')), findsOneWidget);
    });

    testWidgets("sinfda kim borligi va o'quvchilar soni — sinfning bugungi kunidan", (tester) async {
      server
        ..on('GET', '/school/auth/me', () => (status: 200, body: _me()))
        ..on(
          'GET',
          _todayPath,
          () => (
            status: 200,
            body: {
              'date': '2026-12-09',
              'className': '5-A',
              'shiftName': '1-smena',
              'schoolDay': true,
              'rows': [_row('s1', 'PRESENT'), _row('s2', 'LATE'), _row('s3', 'ABSENT'), _row('s4', null)],
            },
          ),
        );
      await pumpHome(tester);

      await openSheet(tester);

      expect(find.text('2/4 ichkarida'), findsOneWidget);
      expect(find.text("4 o'quvchi"), findsOneWidget);
    });

    testWidgets('«Uy ishi berish» — sinf va fan tanlangan forma; orqaga — yana «Bugun»', (tester) async {
      server.on('GET', '/school/me/teaching', () => (status: 200, body: _teaching(['PHYSICS', 'MATH'])));
      await pumpHome(tester);
      await openSheet(tester);

      await tester.tap(find.byKey(const Key('lessonSheet.homework')));
      await tester.pumpAndSettle();

      expect(find.byType(NewHomeworkPage), findsOneWidget);
      PickChip chip(String key) => tester.widget<PickChip>(find.byKey(Key(key)));
      expect(chip('newHomework.class.class-1').selected, isTrue);
      expect(chip('newHomework.subject.MATH').selected, isTrue, reason: 'jadvalda «Matematika»');
      expect(chip('newHomework.subject.PHYSICS').selected, isFalse);

      await tester.tap(find.byKey(const Key('newHomework.back')));
      await tester.pumpAndSettle();
      expect(find.byType(HomePage), findsOneWidget);
    });

    testWidgets("«Ro'yxat» — sinf varag'i", (tester) async {
      await pumpHome(tester);
      await openSheet(tester);

      await tester.tap(find.byKey(const Key('lessonSheet.classPage')));
      await tester.pumpAndSettle();

      expect(find.byType(ClassPage), findsOneWidget);
    });

    testWidgets("o'rinbosarlik darsi boshqa sinfda — «O'rinbosar» belgisi, sinf varag'i yo'q", (tester) async {
      server.on('GET', '/school/me/today', () => (status: 200, body: _substituteToday(classId: 'class-9')));
      await pumpHome(tester);

      expect(find.text("2-dars · 09:00\u2060–\u206009:45 · 204 · o'rinbosar"), findsWidgets);
      await openSheet(tester);

      expect(find.byKey(const Key('lessonSheet.substitute')), findsOneWidget);
      expect(find.byKey(const Key('lessonSheet.classPage')), findsNothing);
      expect(find.byKey(const Key('lessonSheet.homework')), findsNothing);
    });

    testWidgets("o'z sinfida o'rinbosar — belgi bor, «Ro'yxat» qoladi", (tester) async {
      server
        ..on('GET', '/school/auth/me', () => (status: 200, body: _me()))
        ..on('GET', '/school/me/today', () => (status: 200, body: _substituteToday(classId: 'class-1')));
      await pumpHome(tester);
      await openSheet(tester);

      expect(find.byKey(const Key('lessonSheet.substitute')), findsOneWidget);
      expect(find.byKey(const Key('lessonSheet.classPage')), findsOneWidget);
    });

    testWidgets("shu darsning yo'qlamasi ochiq — «Yo'qlama» ko'rinadi va yo'qlamaga olib boradi", (tester) async {
      server.on('GET', '/school/attendance/roll-calls/current', () => (status: 200, body: _board(periodNo: 2)));
      await pumpHome(tester);
      await openSheet(tester);

      expect(find.text("20 daqiqa qoldi · 1 o'quvchi"), findsOneWidget);
      await tester.tap(find.byKey(const Key('lessonSheet.rollCall')));
      await tester.pumpAndSettle();

      expect(find.byType(RollCallPage), findsOneWidget);
    });

    testWidgets("yo'qlama boshqa darsniki yoki tasdiqlangan — ko'rsatilmaydi", (tester) async {
      var board = _board(periodNo: 1);
      server.on('GET', '/school/attendance/roll-calls/current', () => (status: 200, body: board));
      await pumpHome(tester);
      await openSheet(tester);
      expect(find.byKey(const Key('lessonSheet.rollCall')), findsNothing);

      await tester.tapAt(const Offset(20, 20));
      await tester.pumpAndSettle();
      board = _board(periodNo: 2, status: 'CONFIRMED');
      await openSheet(tester);
      expect(find.byKey(const Key('lessonSheet.rollCall')), findsNothing);
    });

    testWidgets("sinf rahbariga — sinfning erta ketishlari (rad etilgani yo'q), vaqt bo'yicha", (tester) async {
      server
        ..on(
          'GET',
          '/school/auth/me',
          () => (
            status: 200,
            body: _me(hats: ['HOMEROOM', 'TEACHER'], permissions: ['attendance.view', 'attendance.earlyExit']),
          ),
        )
        ..on(
          'GET',
          '/school/attendance/early-exits',
          () => (
            status: 200,
            body: [
              _exit('e2', status: 'PENDING', time: '12:30'),
              _exit('e1', status: 'APPROVED', time: '11:00'),
              _exit('e3', status: 'REJECTED', time: '10:00'),
            ],
          ),
        );
      await pumpHome(tester);
      await openSheet(tester);

      expect(find.text('Sardor 11:00\u00A0da ketadi'), findsOneWidget);
      expect(find.text('Tasdiqlangan'), findsOneWidget);
      expect(find.text('Kutilmoqda'), findsOneWidget);
      expect(find.byKey(const Key('lessonSheet.exit.e3')), findsNothing);
      final first = tester.getTopLeft(find.byKey(const Key('lessonSheet.exit.e1'))).dy;
      final second = tester.getTopLeft(find.byKey(const Key('lessonSheet.exit.e2'))).dy;
      expect(first, lessThan(second));
    });

    testWidgets("fan o'qituvchisi erta ketishlarni so'ramaydi", (tester) async {
      server.on('GET', '/school/auth/me', () => (status: 200, body: _me()));
      await pumpHome(tester);
      await openSheet(tester);

      expect(server.count('GET', '/school/attendance/early-exits'), 0);
    });

    testWidgets('katta shriftda uzun fan nomi va «12 daqiqadan keyin» kesilmaydi', (tester) async {
      // Test shrifti (har harf = 1em) haqiqiysidan ~2 baravar keng — 1x bu yerda katta shriftga o'xshaydi.
      tester.view.physicalSize = const Size(1080, 2400); // 411 dp
      tester.view.devicePixelRatio = 2.625;
      addTearDown(tester.view.reset);
      server.on(
        'GET',
        '/school/me/today',
        () => (
          status: 200,
          body: {
            ...FakeServer.today(),
            'lessons': [
              {
                'classId': 'class-1',
                'className': '11-B',
                'subject': 'Chaqiruvgacha tayyorgarlik',
                'room': '204',
                'periodNo': 3,
                'start': '09:12',
                'end': '09:57',
                'state': 'NEXT',
              },
            ],
          },
        ),
      );
      await pumpHome(tester);
      await openSheet(tester);

      expect(find.text('3-DARS · 12 DAQIQADAN KEYIN'), findsOneWidget);
      for (final key in ['lessonSheet.title', 'lessonSheet.kicker']) {
        final text = tester.renderObject<RenderParagraph>(find.byKey(Key(key)));
        expect(text.didExceedMaxLines, isFalse, reason: key);
      }
    });
  });

  group('lessonKicker', () {
    TodayLesson lesson(String start, LessonState state) => TodayLesson(
      classId: 'c',
      className: '7-A',
      subject: 'Matematika',
      periodNo: 3,
      start: start,
      end: '11:05',
      state: state,
    );

    test('yaqin dars — necha daqiqadan keyin; uzoq — boshlanish vaqti', () {
      expect(lessonKicker(lesson('09:07', LessonState.next), _now), '3-DARS · 7 DAQIQADAN KEYIN');
      expect(lessonKicker(lesson('12:40', LessonState.later), _now), '3-DARS · 12:40 DA');
    });

    test("hozirgi va o'tgan dars; vaqt noto'g'ri kelsa ham yiqilmaydi", () {
      expect(lessonKicker(lesson('09:00', LessonState.now), _now), '3-DARS · HOZIR');
      expect(lessonKicker(lesson('08:00', LessonState.done), _now), "3-DARS · O'TDI");
      expect(lessonKicker(lesson('', LessonState.next), _now), '3-DARS · KEYINROQ');
    });
  });

  group('subjectFromLessonText', () {
    test("nom yoki kalit bo'yicha, harf va apostrof farqisiz", () {
      expect(subjectFromLessonText('Matematika', ['PHYSICS', 'MATH']), 'MATH');
      expect(subjectFromLessonText('  ona   TILI ', ['NATIVE']), 'NATIVE');
      expect(subjectFromLessonText('Oʻzbek tili', ['UZBEK', 'NATIVE']), 'UZBEK');
      expect(subjectFromLessonText('physics', ['PHYSICS']), 'PHYSICS');
    });

    test("mos kelmasa yoki ro'yxatda bo'lmasa — null (taxmin yo'q)", () {
      expect(subjectFromLessonText('Robototexnika', ['MATH']), isNull);
      expect(subjectFromLessonText('Matematika', ['PHYSICS']), isNull);
      expect(subjectFromLessonText('', ['MATH']), isNull);
    });
  });
}
