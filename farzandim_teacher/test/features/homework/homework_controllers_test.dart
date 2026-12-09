import 'dart:async';

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/homework/application/homework_actions.dart';
import 'package:farzandim_teacher/features/homework/application/my_assignments_controller.dart';
import 'package:farzandim_teacher/features/homework/application/submission_sheet_controller.dart';
import 'package:farzandim_teacher/features/homework/domain/assignment.dart';
import 'package:farzandim_teacher/features/homework/domain/submission.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../../support/fake_core.dart';
import 'homework_fixtures.dart';

const _minePath = '$learningPath/my-assignments';

void main() {
  late FakeServer server;
  late ProviderContainer container;

  setUp(() {
    server = FakeServer()..on('POST', '/school/auth/mobile/refresh', () => (status: 200, body: FakeServer.grant()));
    final store = MemoryStore(const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.s'));
    container = ProviderContainer(overrides: [parvozCoreProvider.overrideWithValue(fakeCore(server, store: store))]);
    addTearDown(container.dispose);
  });

  group('MyAssignmentsController', () {
    test('loads page 1 and appends later pages; pending-review is a separate list', () async {
      server.on('GET', _minePath, () {
        final page = int.parse('${server.queries.last['page']}');
        return (
          status: 200,
          body: assignmentsPageJson([assignmentJson('a$page')], page: page, total: 21),
        );
      });
      final sub = container.listen(myAssignmentsProvider(pendingReview: false), (_, _) {});
      final pending = container.listen(myAssignmentsProvider(pendingReview: true), (_, _) {});
      await container.read(myAssignmentsProvider(pendingReview: false).future);
      await container.read(myAssignmentsProvider(pendingReview: true).future);

      await container.read(myAssignmentsProvider(pendingReview: false).notifier).loadMore();

      final state = container.read(myAssignmentsProvider(pendingReview: false)).requireValue;
      expect(state.items.map((a) => a.id), ['a1', 'a2']);
      expect(state.hasMore, isFalse);
      expect(server.queries.where((q) => q['pendingReview'] == 'true'), hasLength(1));
      sub.close();
      pending.close();
    });
  });

  group('HomeworkActions', () {
    test('create returns the server due date and refreshes my assignments', () async {
      var listCalls = 0;
      server
        ..on('GET', _minePath, () {
          listCalls++;
          return (status: 200, body: assignmentsPageJson([assignmentJson('a1')]));
        })
        ..on('POST', '$learningPath/assignments', () => (status: 201, body: {'id': 'a2', 'dueDate': '2026-12-12'}));
      final sub = container.listen(myAssignmentsProvider(pendingReview: false), (_, _) {});
      await container.read(myAssignmentsProvider(pendingReview: false).future);

      final created = await container
          .read(homeworkActionsProvider)
          .create(const NewAssignment(title: 'Tenglamalar', classIds: ['c-6b'], subjectKey: 'MATH'));
      await container.read(myAssignmentsProvider(pendingReview: false).future);

      expect(created.dueDate, DateTime(2026, 12, 12));
      expect(listCalls, 2);
      sub.close();
    });

    test('update and delete hit their routes', () async {
      server
        ..on('PATCH', '$learningPath/assignments/a1', () => (status: 200, body: {'id': 'a1'}))
        ..on('DELETE', '$learningPath/assignments/a1', () => (status: 204, body: null));

      await container.read(homeworkActionsProvider).update('a1', const AssignmentPatch(title: 'Yangi'));
      await container.read(homeworkActionsProvider).delete('a1');

      expect(server.count('PATCH', '$learningPath/assignments/a1'), 1);
      expect(server.count('DELETE', '$learningPath/assignments/a1'), 1);
    });
  });

  group('SubmissionSheetController', () {
    const sheetPath = '$learningPath/assignments/a1/submissions';

    test('review updates the row and counts and returns the next pending work', () async {
      server
        ..on('GET', sheetPath, () => (status: 200, body: sheetJson()))
        ..on(
          'POST',
          '$learningPath/submissions/sub1/review',
          () => (status: 200, body: submissionJson('sub1', status: 'ACCEPTED')),
        );
      final sub = container.listen(submissionSheetProvider('a1'), (_, _) {});
      await container.read(submissionSheetProvider('a1').future);

      final next = await container.read(submissionSheetProvider('a1').notifier).review('st1', ReviewDecision.accept());

      final sheet = container.read(submissionSheetProvider('a1')).requireValue;
      expect(sheet.students.first.submission!.status, SubmissionStatus.accepted);
      expect(sheet.counts.submitted, 1);
      expect(sheet.counts.accepted, 2);
      expect(next?.studentId, 'st3');
      sub.close();
    });

    test('after the last pending work there is no next one', () async {
      server
        ..on(
          'GET',
          sheetPath,
          () => (
            status: 200,
            body: sheetJson(students: [studentJson('st1', 'Karimova Aziza', submission: submissionJson('sub1'))]),
          ),
        )
        ..on(
          'POST',
          '$learningPath/submissions/sub1/review',
          () => (status: 200, body: submissionJson('sub1', status: 'RETURNED', reviewNote: 'Xato bor')),
        );
      final sub = container.listen(submissionSheetProvider('a1'), (_, _) {});
      await container.read(submissionSheetProvider('a1').future);

      final next = await container
          .read(submissionSheetProvider('a1').notifier)
          .review('st1', ReviewDecision.returned('Xato bor'));

      expect(next, isNull);
      expect(container.read(submissionSheetProvider('a1')).requireValue.counts.returned, 1);
      sub.close();
    });

    test('409 (re-submitted meanwhile) reloads the sheet and rethrows', () async {
      var loads = 0;
      server
        ..on('GET', sheetPath, () {
          loads++;
          return (status: 200, body: sheetJson());
        })
        ..on('POST', '$learningPath/submissions/sub1/review', () => FakeServer.error(409, 'CONFLICT'));
      final sub = container.listen(submissionSheetProvider('a1'), (_, _) {});
      await container.read(submissionSheetProvider('a1').future);

      await expectLater(
        container.read(submissionSheetProvider('a1').notifier).review('st1', ReviewDecision.accept()),
        throwsA(isA<RequestFailure>().having(isResubmitted, 'isResubmitted', isTrue)),
      );
      await container.read(submissionSheetProvider('a1').future);

      expect(loads, 2);
      sub.close();
    });

    test('a review answer after the sheet was reloaded meanwhile returns the next work from the fresh sheet', () async {
      final answer = Completer<Reply>();
      server
        ..on('GET', sheetPath, () => (status: 200, body: sheetJson()))
        ..on('POST', '$learningPath/submissions/sub1/review', () => answer.future);
      final sub = container.listen(submissionSheetProvider('a1'), (_, _) {});
      await container.read(submissionSheetProvider('a1').future);

      final reviewing = container.read(submissionSheetProvider('a1').notifier).review('st1', ReviewDecision.accept());
      await pumpEventQueue();
      container.invalidate(submissionSheetProvider('a1'));
      answer.complete((status: 200, body: submissionJson('sub1', status: 'ACCEPTED')));

      expect((await reviewing)?.studentId, 'st3');
      sub.close();
    });

    test('reviewing a student without a submission is a programming error', () async {
      server.on('GET', sheetPath, () => (status: 200, body: sheetJson()));
      final sub = container.listen(submissionSheetProvider('a1'), (_, _) {});
      await container.read(submissionSheetProvider('a1').future);

      expect(
        () => container.read(submissionSheetProvider('a1').notifier).review('st4', ReviewDecision.accept()),
        throwsStateError,
      );
      sub.close();
    });
  });
}
