import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/homework/presentation/new_homework_page.dart';
import 'package:farzandim_teacher/features/homework/presentation/review_page.dart';
import 'package:farzandim_teacher/features/homework/presentation/submissions_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../../support/fake_core.dart';
import '../../support/fake_lock.dart';
import 'homework_fixtures.dart';

const _minePath = '$learningPath/my-assignments';
const _sheetPath = '$learningPath/assignments/a1/submissions';
const _teachingPath = '/school/me/teaching';

Map<String, Object?> _class(
  String id,
  String name,
  int grade, {
  List<String> subjects = const ['MATH'],
  bool anySubject = false,
}) => {
  'classId': id,
  'className': name,
  'grade': grade,
  'subjects': subjects,
  'homeroom': false,
  'anySubject': anySubject,
};

Map<String, Object?> _teaching({bool primaryHomework = false, List<Map<String, Object?>>? items}) => {
  'primaryHomework': primaryHomework,
  'items':
      items ??
      [
        _class('c-7a', '7-A', 7),
        _class('c-6b', '6-B', 6, subjects: ['PHYSICS', 'MATH']),
        _class('c-3a', '3-A', 3, anySubject: true),
      ],
};

String _iso(DateTime day) =>
    '${day.year}-${day.month.toString().padLeft(2, '0')}-${day.day.toString().padLeft(2, '0')}';

void main() {
  late FakeServer server;
  late Map<String, Object?> teaching;
  late Map<String, Object?> sheet;

  setUp(() {
    teaching = _teaching();
    sheet = sheetJson();
    server = FakeServer()
      ..on('POST', '/school/auth/mobile/refresh', () => (status: 200, body: FakeServer.grant()))
      ..on('GET', _teachingPath, () => (status: 200, body: teaching))
      ..on('GET', _minePath, () {
        final pending = server.queries.last['pendingReview'] == 'true';
        return (
          status: 200,
          body: assignmentsPageJson(
            pending
                ? [assignmentJson('a1', submitted: 2)]
                : [assignmentJson('a1', submitted: 2), assignmentJson('a2', title: 'Tenglamalar', submitted: 0)],
            total: pending ? 1 : 2,
          ),
        );
      })
      ..on('GET', _sheetPath, () => (status: 200, body: sheet));
  });

  /// Dio javobidan keyingi 0 ms taymer (`pumpAndSettle` uni o'zi kutmaydi).
  Future<void> settle(WidgetTester tester) async {
    await tester.pump(const Duration(milliseconds: 1));
    await tester.pumpAndSettle();
  }

  Future<void> tapKey(WidgetTester tester, String key) async {
    await tester.ensureVisible(find.byKey(Key(key)));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(Key(key)));
    await settle(tester);
  }

  Future<void> openHomework(WidgetTester tester) async {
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
          ...openLockOverrides(),
        ],
        child: const UstozApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.descendant(of: find.byKey(const Key('shell.tabs')), matching: find.text('Uy ishi')));
    await settle(tester);
  }

  Future<void> openSheet(WidgetTester tester) async {
    await openHomework(tester);
    await tapKey(tester, 'homework.assignment.a1');
    expect(find.byType(SubmissionsPage), findsOneWidget);
  }

  Finder field(String key) => find.descendant(of: find.byKey(Key(key)), matching: find.byType(EditableText));

  group('«Uy ishi» tabi', () {
    testWidgets('topshiriqlar, tekshirishga kutayotganlar soni va «Boshlash» birinchi ishni ochadi', (tester) async {
      await openHomework(tester);

      expect(find.byKey(const Key('homework.assignment.a1')), findsOneWidget);
      expect(find.byKey(const Key('homework.assignment.a2')), findsOneWidget);
      expect(find.descendant(of: find.byKey(const Key('homework.toReview')), matching: find.text('2')), findsOneWidget);

      await tapKey(tester, 'homework.startReview');

      expect(find.byType(ReviewPage), findsOneWidget);
      expect(find.text('Karimova Aziza'), findsOneWidget);
      expect(find.text('Kasrlarni qoʻshish · 1 / 2'), findsOneWidget);
    });

    testWidgets("1–4-sinf o'chirilgan va boshqa sinf yo'q — «+» yo'q, izoh bor", (tester) async {
      teaching = _teaching(items: [_class('c-3a', '3-A', 3, anySubject: true)]);
      await openHomework(tester);

      expect(find.byKey(const Key('homework.new')), findsNothing);
      expect(find.byKey(const Key('homework.primaryOff')), findsOneWidget);
    });
  });

  group('Yangi uy ishi', () {
    Future<void> openForm(WidgetTester tester) async {
      await openHomework(tester);
      await tapKey(tester, 'homework.new');
      expect(find.byType(NewHomeworkPage), findsOneWidget);
    }

    testWidgets("sinf → yagona fan o'zi tanlanadi; «Keyingi dars» — muddat yuborilmaydi, server muddati ko'rinadi", (
      tester,
    ) async {
      server.on('POST', '$learningPath/assignments', () => (status: 201, body: {'id': 'a9', 'dueDate': '2026-12-12'}));
      await openForm(tester);

      // 1–4-sinf maktabda o'chirilgan — ro'yxatda yo'q.
      expect(find.byKey(const Key('newHomework.class.c-3a')), findsNothing);
      await tapKey(tester, 'newHomework.class.c-7a');
      await tester.enterText(field('newHomework.title'), 'Kasrlar, 45-bet');
      await tester.enterText(field('newHomework.note'), '3–7-misollar');
      await tester.pumpAndSettle();
      await tapKey(tester, 'newHomework.submit');

      final body = server.lastBody('POST', '$learningPath/assignments')!;
      expect(body['title'], 'Kasrlar, 45-bet');
      expect(body['classIds'], ['c-7a']);
      expect(body['subjectKey'], 'MATH');
      expect(body['note'], '3–7-misollar');
      expect(body.containsKey('dueDate'), isFalse);
      expect(find.text('Uy ishi berildi · muddat: Shanba, 12.12'), findsOneWidget);
      expect(find.byType(NewHomeworkPage), findsNothing);
    });

    testWidgets("«Ertaga» ertangi sanani yuboradi; sarlavhasiz «Berish» o'chiq", (tester) async {
      server.on('POST', '$learningPath/assignments', () => (status: 201, body: {'id': 'a9', 'dueDate': '2026-12-10'}));
      await openForm(tester);

      await tapKey(tester, 'newHomework.class.c-6b');
      await tapKey(tester, 'newHomework.subject.PHYSICS');
      await tapKey(tester, 'newHomework.due.tomorrow');
      await tapKey(tester, 'newHomework.submit');
      expect(server.count('POST', '$learningPath/assignments'), 0);

      await tester.enterText(field('newHomework.title'), 'Kuch');
      await tester.pumpAndSettle();
      await tapKey(tester, 'newHomework.submit');

      final tomorrow = DateTime.now().add(const Duration(days: 1));
      final body = server.lastBody('POST', '$learningPath/assignments')!;
      expect(body['subjectKey'], 'PHYSICS');
      expect(body['dueDate'], _iso(tomorrow));
    });

    testWidgets("umumiy fani yo'q sinflar — izoh; ikkinchi sinf olinsa fan yana tanlanadi", (tester) async {
      teaching = _teaching(
        items: [
          _class('c-7a', '7-A', 7),
          _class('c-6b', '6-B', 6, subjects: ['PHYSICS']),
        ],
      );
      await openForm(tester);

      await tapKey(tester, 'newHomework.class.c-7a');
      await tapKey(tester, 'newHomework.class.c-6b');
      expect(find.byKey(const Key('newHomework.noCommonSubject')), findsOneWidget);

      await tapKey(tester, 'newHomework.class.c-6b');
      expect(find.byKey(const Key('newHomework.subject.MATH')), findsOneWidget);
    });

    testWidgets("server PRIMARY_HOMEWORK_OFF desa — xabar va yuklama qayta so'raladi", (tester) async {
      server.on('POST', '$learningPath/assignments', () => FakeServer.error(403, 'PRIMARY_HOMEWORK_OFF'));
      await openForm(tester);
      final before = server.count('GET', _teachingPath);

      await tapKey(tester, 'newHomework.class.c-7a');
      await tester.enterText(field('newHomework.title'), 'Kasrlar');
      await tester.pumpAndSettle();
      await tapKey(tester, 'newHomework.submit');

      expect(find.byKey(const Key('newHomework.error')), findsOneWidget);
      expect(find.text("Maktabingizda 1–4-sinflarga yozma uy ishi berish o'chirilgan."), findsOneWidget);
      expect(server.count('GET', _teachingPath), greaterThan(before));
      expect(find.byType(NewHomeworkPage), findsOneWidget);
    });
  });

  group("O'quvchilar ishlari", () {
    testWidgets('hisob, holatlar va «Tekshirishni boshlash»', (tester) async {
      await openSheet(tester);

      expect(find.text('3 / 4 topshirdi'), findsOneWidget);
      expect(find.text('2 tekshirishga'), findsOneWidget);
      expect(find.text('1 qabul'), findsOneWidget);
      expect(find.text('1 topshirmagan'), findsOneWidget);
      expect(find.text('Tekshirilmagan'), findsNWidgets(2));
      expect(find.text('Qabul qilindi'), findsOneWidget);
      expect(find.text('Topshirmagan'), findsOneWidget);

      await tapKey(tester, 'submissions.start');
      expect(find.byType(ReviewPage), findsOneWidget);
      expect(find.text('Karimova Aziza'), findsOneWidget);
    });

    testWidgets("o'chirish — tasdiqdan keyin DELETE va ro'yxatga qaytadi", (tester) async {
      server.on('DELETE', '$learningPath/assignments/a1', () => (status: 204, body: null));
      await openSheet(tester);

      await tapKey(tester, 'submissions.delete');
      await tester.tap(find.text('Bekor qilish'));
      await settle(tester);
      expect(server.count('DELETE', '$learningPath/assignments/a1'), 0);

      await tapKey(tester, 'submissions.delete');
      await tapKey(tester, 'submissions.delete.confirm');

      expect(server.count('DELETE', '$learningPath/assignments/a1'), 1);
      expect(find.text("Uy ishi o'chirildi"), findsOneWidget);
      expect(find.byType(SubmissionsPage), findsNothing);
    });

    testWidgets("muallif emas — tekshirish va o'chirish yo'q", (tester) async {
      sheet = sheetJson(canReview: false);
      await openSheet(tester);

      expect(find.byKey(const Key('submissions.readOnly')), findsOneWidget);
      expect(find.byKey(const Key('submissions.start')), findsNothing);
      expect(find.byKey(const Key('submissions.delete')), findsNothing);
    });
  });

  group('Tekshirish', () {
    Future<void> openWork(WidgetTester tester, String studentId) async {
      await openSheet(tester);
      await tapKey(tester, 'submissions.student.$studentId');
      expect(find.byType(ReviewPage), findsOneWidget);
    }

    testWidgets("«Qabul» — keyingi ish o'zi ochiladi, oxirgisidan keyin ekran yopiladi", (tester) async {
      server
        ..on('POST', '$learningPath/submissions/sub1/review', () {
          return (status: 200, body: submissionJson('sub1', status: 'ACCEPTED'));
        })
        ..on('POST', '$learningPath/submissions/sub3/review', () {
          return (status: 200, body: submissionJson('sub3', status: 'ACCEPTED'));
        });
      await openWork(tester, 'st1');

      await tapKey(tester, 'review.accept');
      expect(server.lastBody('POST', '$learningPath/submissions/sub1/review'), {'status': 'ACCEPTED'});
      expect(find.text('Rasulova Dilnoza'), findsOneWidget);
      expect(find.text('Kasrlarni qoʻshish · 2 / 2'), findsOneWidget);

      await tapKey(tester, 'review.accept');
      expect(find.text('Barcha ishlar tekshirildi'), findsOneWidget);
      expect(find.byType(ReviewPage), findsNothing);
    });

    testWidgets("«Qaytarish» — sabab + izoh bitta matn bo'lib ketadi; sababsiz tugma o'chiq", (tester) async {
      server.on('POST', '$learningPath/submissions/sub1/review', () {
        return (status: 200, body: submissionJson('sub1', status: 'RETURNED', reviewNote: "To'liq emas"));
      });
      await openWork(tester, 'st1');

      await tapKey(tester, 'review.return');
      expect(find.text('Nega qaytaryapsiz?'), findsOneWidget);
      await tapKey(tester, 'review.return.confirm');
      expect(server.count('POST', '$learningPath/submissions/sub1/review'), 0);

      await tapKey(tester, 'review.reason.0');
      await tester.enterText(field('review.note'), '5-misol yechilmagan');
      await tester.pumpAndSettle();
      await tapKey(tester, 'review.return.confirm');

      expect(server.lastBody('POST', '$learningPath/submissions/sub1/review'), {
        'status': 'RETURNED',
        'note': "To'liq emas. 5-misol yechilmagan",
      });
      expect(find.text('Rasulova Dilnoza'), findsOneWidget);
    });

    testWidgets("o'quvchi qayta yuborgan (409) — varaq qayta yuklanadi, ish ochiq qoladi", (tester) async {
      server.on('POST', '$learningPath/submissions/sub1/review', () => FakeServer.error(409, 'CONFLICT'));
      await openWork(tester, 'st1');
      final loads = server.count('GET', _sheetPath);

      await tapKey(tester, 'review.accept');

      expect(find.text("O'quvchi ishni qayta yubordi — yangi rasmlar ochildi, qayta ko'rib chiqing."), findsOneWidget);
      expect(server.count('GET', _sheetPath), greaterThan(loads));
      expect(find.text('Karimova Aziza'), findsOneWidget);
    });

    testWidgets('baholangan ish — holati ko‘rinadi, qayta baholash mumkin', (tester) async {
      await openWork(tester, 'st2');

      expect(find.byKey(const Key('review.verdict')), findsOneWidget);
      expect(find.text('Qabul qilindi'), findsOneWidget);
      expect(find.byKey(const Key('review.return')), findsOneWidget);
    });
  });
}
