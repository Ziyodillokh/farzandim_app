import 'dart:async';

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/messages/application/conversation_controller.dart';
import 'package:farzandim_teacher/features/messages/application/thread_list_controller.dart';
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../../support/fake_core.dart';
import 'thread_fixtures.dart';

void main() {
  late FakeServer server;
  late ProviderContainer container;

  setUp(() {
    server = FakeServer()..on('POST', '/school/auth/mobile/refresh', () => (status: 200, body: FakeServer.grant()));
    final store = MemoryStore(const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.s'));
    container = ProviderContainer(overrides: [parvozCoreProvider.overrideWithValue(fakeCore(server, store: store))]);
    addTearDown(container.dispose);
  });

  group('ThreadListController', () {
    const openQuery = ThreadQuery(ThreadFilter.open);

    ProviderSubscription<AsyncValue<ThreadListState>> listen(ThreadQuery query) =>
        container.listen(threadListProvider(query), (_, _) {});

    test('a search is sent trimmed with the filter; blank search equals no search', () async {
      server.on('GET', threadsPath, () => (status: 200, body: pageJson([threadJson('t1')])));
      const query = ThreadQuery(ThreadFilter.resolved, search: '  Aziza ');
      final sub = listen(query);

      await container.read(threadListProvider(query).future);

      expect(server.queries.last['status'], 'RESOLVED');
      expect(server.queries.last['search'], 'Aziza');
      expect(query, const ThreadQuery(ThreadFilter.resolved, search: 'Aziza'));
      expect(const ThreadQuery(ThreadFilter.open, search: '  '), openQuery);
      expect(const ThreadQuery(ThreadFilter.open, search: '  ').hashCode, openQuery.hashCode);
      sub.close();
    });

    test('loads the first page with counts', () async {
      server.on(
        'GET',
        threadsPath,
        () => (status: 200, body: pageJson([threadJson('t1'), threadJson('t2')], totalPages: 2)),
      );
      final sub = listen(openQuery);

      final state = await container.read(threadListProvider(openQuery).future);

      expect(state.items.map((t) => t.id), ['t1', 't2']);
      expect(state.counts, const ThreadCounts(unread: 1, open: 5));
      expect(state.hasMore, isTrue);
      expect(server.queries.last['status'], 'OPEN');
      sub.close();
    });

    test('loadMore appends the next page without duplicates and stops at the end', () async {
      var page = 1;
      server.on('GET', threadsPath, () {
        final reply = page == 1
            ? pageJson([threadJson('t1'), threadJson('t2')], totalPages: 2)
            : pageJson([threadJson('t2'), threadJson('t3')], page: 2, totalPages: 2, unread: 0);
        page++;
        return (status: 200, body: reply);
      });
      final sub = listen(openQuery);
      await container.read(threadListProvider(openQuery).future);

      await container.read(threadListProvider(openQuery).notifier).loadMore();
      await container.read(threadListProvider(openQuery).notifier).loadMore();

      final state = container.read(threadListProvider(openQuery)).requireValue;
      expect(state.items.map((t) => t.id), ['t1', 't2', 't3']);
      expect(state.counts.unread, 0);
      expect(state.hasMore, isFalse);
      expect(server.queries.map((q) => q['page']).whereType<String>(), ['1', '2']);
      sub.close();
    });

    test('a failed loadMore keeps the loaded rows and reports the failure', () async {
      var calls = 0;
      server.on('GET', threadsPath, () {
        calls++;
        return calls == 1
            ? (status: 200, body: pageJson([threadJson('t1')], totalPages: 2))
            : FakeServer.error(500, 'X');
      });
      final sub = listen(openQuery);
      await container.read(threadListProvider(openQuery).future);

      await expectLater(
        container.read(threadListProvider(openQuery).notifier).loadMore(),
        throwsA(isA<ApiFailure>()),
      );

      final state = container.read(threadListProvider(openQuery)).requireValue;
      expect(state.items.map((t) => t.id), ['t1']);
      expect(state.isLoadingMore, isFalse);
      sub.close();
    });

    test('a loadMore answer is dropped when the list was refreshed meanwhile', () async {
      final second = Completer<Reply>();
      var calls = 0;
      server.on('GET', threadsPath, () {
        calls++;
        return switch (calls) {
          1 => (status: 200, body: pageJson([threadJson('t1')], totalPages: 2)),
          2 => second.future,
          _ => (status: 200, body: pageJson([threadJson('t9')])),
        };
      });
      final sub = listen(openQuery);
      await container.read(threadListProvider(openQuery).future);

      final more = container.read(threadListProvider(openQuery).notifier).loadMore();
      await pumpEventQueue();
      container.invalidate(threadListProvider(openQuery));
      await container.read(threadListProvider(openQuery).future);
      second.complete((status: 200, body: pageJson([threadJson('t2')], page: 2, totalPages: 2)));
      await more;

      final state = container.read(threadListProvider(openQuery)).requireValue;
      expect(state.items.map((t) => t.id), ['t9']);
      expect(state.isLoadingMore, isFalse);
      sub.close();
    });
  });

  group('ConversationController', () {
    ProviderSubscription<AsyncValue<ConversationState>> listen() =>
        container.listen(conversationProvider('t1'), (_, _) {});

    ConversationController controller() => container.read(conversationProvider('t1').notifier);

    ConversationState current() => container.read(conversationProvider('t1')).requireValue;

    test('markRead clears the unread count once and refreshes the summary', () async {
      server
        ..on('GET', '$threadsPath/t1', () => (status: 200, body: detailJson('t1', unread: 2)))
        ..on(
          'POST',
          '$threadsPath/t1/read',
          () => (status: 200, body: {'id': 't1', 'readAt': '2026-12-09T05:05:00.000Z'}),
        );
      final sub = listen();
      await container.read(conversationProvider('t1').future);

      await controller().markRead();
      await controller().markRead();

      expect(current().detail.thread.unread, 0);
      expect(server.count('POST', '$threadsPath/t1/read'), 1);
      sub.close();
    });

    test('send shows the message as sending, then replaces it with the server thread', () async {
      final reply = Completer<Reply>();
      server
        ..on('GET', '$threadsPath/t1', () => (status: 200, body: detailJson('t1')))
        ..on('POST', '$threadsPath/t1/messages', () => reply.future);
      final sub = listen();
      await container.read(conversationProvider('t1').future);

      final sending = controller().send('  Rahmat, belgilab qoʻydim  ');
      await pumpEventQueue();

      expect(current().outgoing.single.body, 'Rahmat, belgilab qoʻydim');
      expect(current().outgoing.single.state, OutgoingState.sending);

      reply.complete((
        status: 201,
        body: detailJson(
          't1',
          messages: [
            messageJson('m1'),
            messageJson('m2', author: 'STAFF', body: 'Rahmat, belgilab qoʻydim'),
          ],
        ),
      ));
      await sending;

      expect(current().outgoing, isEmpty);
      expect(current().detail.messages.map((m) => m.id), ['m1', 'm2']);
      sub.close();
    });

    test('a failed send stays visible as failed; retry reuses the same clientMessageId', () async {
      var attempts = 0;
      server
        ..on('GET', '$threadsPath/t1', () => (status: 200, body: detailJson('t1')))
        ..on('POST', '$threadsPath/t1/messages', () {
          attempts++;
          return attempts == 1
              ? FakeServer.error(503, 'UNAVAILABLE')
              : (
                  status: 201,
                  body: detailJson(
                    't1',
                    messages: [
                      messageJson('m1'),
                      messageJson('m2', author: 'STAFF'),
                    ],
                  ),
                );
        });
      final sub = listen();
      await container.read(conversationProvider('t1').future);

      await controller().send('Ertaga');

      final failed = current().outgoing.single;
      expect(failed.state, OutgoingState.failed);
      expect(failed.failure, isA<RequestFailure>());

      await controller().retry(failed.clientMessageId);

      final bodies = [
        for (var i = 0; i < server.calls.length; i++)
          if (server.calls[i] == 'POST $threadsPath/t1/messages') server.bodies[i],
      ];
      expect(bodies, hasLength(2));
      expect((bodies.first! as Map)['clientMessageId'], (bodies.last! as Map)['clientMessageId']);
      expect(current().outgoing, isEmpty);
      sub.close();
    });

    test('an empty message is not sent; an over-long one is rejected', () async {
      server.on('GET', '$threadsPath/t1', () => (status: 200, body: detailJson('t1')));
      final sub = listen();
      await container.read(conversationProvider('t1').future);

      await controller().send('   ');

      expect(server.count('POST', '$threadsPath/t1/messages'), 0);
      expect(() => controller().send('x' * (staffReplyMax + 1)), throwsArgumentError);
      sub.close();
    });

    test('resolve and escalate replace the thread with the server version', () async {
      server
        ..on('GET', '$threadsPath/t1', () => (status: 200, body: detailJson('t1')))
        ..on('POST', '$threadsPath/t1/status', () => (status: 200, body: detailJson('t1', status: 'RESOLVED')))
        ..on(
          'POST',
          '$threadsPath/t1/escalate',
          () => (status: 200, body: detailJson('t1', status: 'RESOLVED', escalatedAt: '2026-12-09T05:00:00.000Z')),
        );
      final sub = listen();
      await container.read(conversationProvider('t1').future);

      await controller().setStatus(ThreadStatus.resolved);
      expect(current().detail.thread.status, ThreadStatus.resolved);

      await controller().escalate();
      expect(current().detail.thread.isEscalated, isTrue);
      sub.close();
    });

    test("escalate on the director's own thread surfaces the 409", () async {
      server
        ..on('GET', '$threadsPath/t1', () => (status: 200, body: detailJson('t1')))
        ..on('POST', '$threadsPath/t1/escalate', () => FakeServer.error(409, 'CONFLICT'));
      final sub = listen();
      await container.read(conversationProvider('t1').future);

      await expectLater(controller().escalate(), throwsA(isA<RequestFailure>()));
      expect(current().detail.thread.isEscalated, isFalse);
      sub.close();
    });

    test('leaving mid-send keeps the reply: a failed one is still there when the thread is reopened', () async {
      final reply = Completer<Reply>();
      server
        ..on('GET', '$threadsPath/t1', () => (status: 200, body: detailJson('t1')))
        ..on('POST', '$threadsPath/t1/messages', () => reply.future);
      final sub = listen();
      await container.read(conversationProvider('t1').future);
      final notifier = controller();

      final sending = notifier.send('Ertaga gaplashamiz');
      await pumpEventQueue();
      sub.close();
      await pumpEventQueue();
      reply.complete(FakeServer.error(503, 'UNAVAILABLE'));
      await sending;

      final again = listen();
      final state = await container.read(conversationProvider('t1').future);
      expect(state.outgoing.single.body, 'Ertaga gaplashamiz');
      expect(state.outgoing.single.state, OutgoingState.failed);
      again.close();
    });

    test('an older reply answer arriving last does not hide a newer message', () async {
      final first = Completer<Reply>();
      final second = Completer<Reply>();
      var calls = 0;
      server
        ..on('GET', '$threadsPath/t1', () => (status: 200, body: detailJson('t1')))
        ..on('POST', '$threadsPath/t1/messages', () => ++calls == 1 ? first.future : second.future);
      final sub = listen();
      await container.read(conversationProvider('t1').future);
      Map<String, Object?> staff(String id, String at) =>
          messageJson(id, author: 'STAFF', body: id, topic: null, createdAt: at);

      final a = controller().send('A');
      final b = controller().send('B');
      await pumpEventQueue();
      second.complete((
        status: 201,
        body: detailJson(
          't1',
          messages: [messageJson('m1'), staff('A', '2026-12-09T05:00:00.000Z'), staff('B', '2026-12-09T05:00:01.000Z')],
        ),
      ));
      await b;
      first.complete((
        status: 201,
        body: detailJson('t1', messages: [messageJson('m1'), staff('A', '2026-12-09T05:00:00.000Z')]),
      ));
      await a;

      expect(current().detail.messages.map((m) => m.id), ['m1', 'A', 'B']);
      expect(current().outgoing, isEmpty);
      sub.close();
    });

    test('a status answer after the thread was closed is ignored without an error', () async {
      final answer = Completer<Reply>();
      server
        ..on('GET', '$threadsPath/t1', () => (status: 200, body: detailJson('t1')))
        ..on('POST', '$threadsPath/t1/status', () => answer.future);
      final sub = listen();
      await container.read(conversationProvider('t1').future);
      final notifier = controller();

      final resolving = notifier.setStatus(ThreadStatus.resolved);
      await pumpEventQueue();
      sub.close();
      await pumpEventQueue();
      answer.complete((status: 200, body: detailJson('t1', status: 'RESOLVED')));

      await expectLater(resolving, completes);
    });
  });
}
