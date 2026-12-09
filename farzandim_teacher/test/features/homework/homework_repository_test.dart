import 'package:farzandim_teacher/features/homework/data/homework_repository.dart';
import 'package:farzandim_teacher/features/homework/domain/assignment.dart';
import 'package:farzandim_teacher/features/homework/domain/submission.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../../support/fake_core.dart';
import 'homework_fixtures.dart';

void main() {
  late FakeServer server;
  late HomeworkRepository repository;

  setUp(() {
    server = FakeServer()..on('POST', '/school/auth/mobile/refresh', () => (status: 200, body: FakeServer.grant()));
    final store = MemoryStore(const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.s'));
    repository = HomeworkRepository(fakeCore(server, store: store).api);
  });

  group('mine', () {
    test('asks for a page (and only pending review when asked) and parses rows with counts', () async {
      server.on(
        'GET',
        '$learningPath/my-assignments',
        () => (
          status: 200,
          body: assignmentsPageJson([
            assignmentJson('a1', classNames: ['7-A', '7-B']),
          ], total: 21),
        ),
      );

      final page = await repository.mine(pendingReview: true);

      expect(server.queries.last, {'page': '1', 'pendingReview': 'true'});
      expect(page.hasMore, isTrue);
      final assignment = page.items.single;
      expect(assignment.id, 'a1');
      expect(assignment.title, 'Kasrlarni qoʻshish, 45-bet');
      expect(assignment.subjectKey, 'MATH');
      expect(assignment.classNames, ['7-A', '7-B']);
      expect(assignment.dueDate, DateTime(2026, 12, 10));
      expect(assignment.estimatedMinutes, 20);
      expect(assignment.counts, const SubmissionCounts(submitted: 12, accepted: 6, returned: 0));
      expect(assignment.counts.handedIn, 18);
      expect(assignment.isWritten, isTrue);
    });

    test('without the filter it sends only the page', () async {
      server.on(
        'GET',
        '$learningPath/my-assignments',
        () => (status: 200, body: assignmentsPageJson([], page: 2, total: 20)),
      );

      final page = await repository.mine(page: 2);

      expect(server.queries.last, {'page': '2'});
      expect(page.items, isEmpty);
      expect(page.hasMore, isFalse);
    });
  });

  group('create', () {
    test('sends a written assignment; no dueDate means the server picks the next lesson', () async {
      server.on('POST', '$learningPath/assignments', () => (status: 201, body: {'id': 'a9', 'dueDate': '2026-12-12'}));

      final created = await repository.create(
        const NewAssignment(title: '  45-bet, 3–7-misollar ', classIds: ['c-7a'], subjectKey: 'MATH', note: '  '),
      );

      expect(server.lastBody('POST', '$learningPath/assignments'), {
        'materialId': 'written',
        'title': '45-bet, 3–7-misollar',
        'classIds': ['c-7a'],
        'subjectKey': 'MATH',
      });
      expect(created, (id: 'a9', dueDate: DateTime(2026, 12, 12)));
    });

    test('sends an explicit due date as a school day, the note and minutes', () async {
      server.on('POST', '$learningPath/assignments', () => (status: 201, body: {'id': 'a9', 'dueDate': '2027-01-05'}));

      await repository.create(
        NewAssignment(
          title: 'Insho',
          classIds: const ['c-7a', 'c-7b'],
          subjectKey: 'LITERATURE',
          dueDate: DateTime(2027, 1, 5, 18, 30),
          note: 'Daftarga',
          estimatedMinutes: 40,
        ),
      );

      expect(server.lastBody('POST', '$learningPath/assignments'), {
        'materialId': 'written',
        'title': 'Insho',
        'classIds': ['c-7a', 'c-7b'],
        'subjectKey': 'LITERATURE',
        'dueDate': '2027-01-05',
        'note': 'Daftarga',
        'estimatedMinutes': 40,
      });
    });

    test('grades 1–4 while the school keeps homework off → PRIMARY_HOMEWORK_OFF', () async {
      server.on('POST', '$learningPath/assignments', () => FakeServer.error(403, HomeworkErrorCode.primaryHomeworkOff));

      await expectLater(
        repository.create(const NewAssignment(title: 'x', classIds: ['c-2a'], subjectKey: 'PRIMARY')),
        throwsA(isA<RequestFailure>().having((f) => f.code, 'code', HomeworkErrorCode.primaryHomeworkOff)),
      );
    });
  });

  test('update sends only the changed fields; null minutes clears them', () async {
    server.on('PATCH', '$learningPath/assignments/a1', () => (status: 200, body: {'id': 'a1'}));

    await repository.update('a1', AssignmentPatch(dueDate: DateTime(2026, 12, 15), clearEstimatedMinutes: true));

    expect(server.lastBody('PATCH', '$learningPath/assignments/a1'), {
      'dueDate': '2026-12-15',
      'estimatedMinutes': null,
    });
  });

  test('delete removes the assignment', () async {
    server.on('DELETE', '$learningPath/assignments/a1', () => (status: 204, body: null));

    await repository.delete('a1');

    expect(server.count('DELETE', '$learningPath/assignments/a1'), 1);
  });

  test('submissions parses the sheet with photos in position order', () async {
    server.on('GET', '$learningPath/assignments/a1/submissions', () => (status: 200, body: sheetJson()));

    final sheet = await repository.submissions('a1');

    expect(sheet.assignmentId, 'a1');
    expect(sheet.title, 'Kasrlarni qoʻshish');
    expect(sheet.canReview, isTrue);
    expect(sheet.counts.submitted, 2);
    expect(sheet.counts.missing, 1);
    expect(sheet.students.map((s) => s.name), ['Karimova Aziza', 'Olimov Bobur', 'Rasulova Dilnoza', 'Yusupov Jasur']);
    final first = sheet.students.first.submission!;
    expect(first.status, SubmissionStatus.submitted);
    expect(first.photos.map((p) => p.id), ['p1', 'p2']);
    expect(first.photos.first.url, Uri.parse('https://api.test/api/school/homework/photos/p1?exp=1&sig=x'));
    expect(sheet.students.last.submission, isNull);
  });

  group('teaching', () {
    test('parses my classes with subjects; grades 1–4 are assignable only when the school allows it', () async {
      server.on(
        'GET',
        '/school/me/teaching',
        () => (
          status: 200,
          body: {
            'primaryHomework': false,
            'items': [
              {
                'classId': 'c-2a',
                'className': '2-A',
                'grade': 2,
                'subjects': ['PRIMARY'],
                'homeroom': true,
                'anySubject': true,
              },
              {
                'classId': 'c-7a',
                'className': '7-A',
                'grade': 7,
                'subjects': ['MATH', 'PHYSICS'],
                'homeroom': false,
                'anySubject': false,
              },
            ],
          },
        ),
      );

      final load = await repository.teaching();

      expect(load.primaryHomework, isFalse);
      expect(load.items.map((c) => [c.className, c.grade, c.subjects, c.homeroom, c.anySubject]), [
        [
          '2-A',
          2,
          ['PRIMARY'],
          true,
          true,
        ],
        [
          '7-A',
          7,
          ['MATH', 'PHYSICS'],
          false,
          false,
        ],
      ]);
      expect(load.assignable.map((c) => c.classId), ['c-7a']);
      expect(load.canAssign('c-2a'), isFalse);
      expect(load.canAssign('c-7a'), isTrue);
      expect(load.canAssign('unknown'), isFalse);
    });

    test('with primary homework on, every class is assignable', () async {
      server.on(
        'GET',
        '/school/me/teaching',
        () => (
          status: 200,
          body: {
            'primaryHomework': true,
            'items': [
              {
                'classId': 'c-2a',
                'className': '2-A',
                'grade': 2,
                'subjects': <String>[],
                'homeroom': true,
                'anySubject': true,
              },
            ],
          },
        ),
      );

      expect((await repository.teaching()).canAssign('c-2a'), isTrue);
    });
  });

  group('review', () {
    test('accept sends no note', () async {
      server.on(
        'POST',
        '$learningPath/submissions/sub1/review',
        () => (status: 200, body: submissionJson('sub1', status: 'ACCEPTED')),
      );

      final result = await repository.review('sub1', ReviewDecision.accept());

      expect(server.lastBody('POST', '$learningPath/submissions/sub1/review'), {'status': 'ACCEPTED'});
      expect(result.status, SubmissionStatus.accepted);
    });

    test('return sends the trimmed reason', () async {
      server.on(
        'POST',
        '$learningPath/submissions/sub1/review',
        () => (status: 200, body: submissionJson('sub1', status: 'RETURNED', reviewNote: 'Toʻliq emas')),
      );

      final result = await repository.review('sub1', ReviewDecision.returned('  Toʻliq emas '));

      expect(server.lastBody('POST', '$learningPath/submissions/sub1/review'), {
        'status': 'RETURNED',
        'note': 'Toʻliq emas',
      });
      expect(result.reviewNote, 'Toʻliq emas');
    });

    test('a return without a reason is rejected before any request', () {
      expect(() => ReviewDecision.returned('   '), throwsArgumentError);
    });

    test('409 after the student re-submitted is recognised', () async {
      server.on('POST', '$learningPath/submissions/sub1/review', () => FakeServer.error(409, 'CONFLICT'));

      try {
        await repository.review('sub1', ReviewDecision.accept());
        fail('expected a failure');
      } on ApiFailure catch (failure) {
        expect(isResubmitted(failure), isTrue);
      }
    });
  });
}
