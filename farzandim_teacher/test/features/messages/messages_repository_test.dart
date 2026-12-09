import 'package:farzandim_teacher/features/messages/data/messages_repository.dart';
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../../support/fake_core.dart';
import 'thread_fixtures.dart';

void main() {
  late FakeServer server;
  late MessagesRepository repository;

  setUp(() {
    server = FakeServer()..on('POST', '/school/auth/mobile/refresh', () => (status: 200, body: FakeServer.grant()));
    final store = MemoryStore(const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.s'));
    repository = MessagesRepository(fakeCore(server, store: store).api);
  });

  group('list', () {
    test('sends the filter, search and page; parses rows, preview and counts', () async {
      server.on(
        'GET',
        threadsPath,
        () => (
          status: 200,
          body: pageJson(
            [
              threadJson(
                't1',
                unread: 2,
                escalatedAt: '2026-12-08T10:00:00.000Z',
                preview: {
                  'author': 'STAFF',
                  'text': 'Aziza bugun…',
                  'at': '2026-12-09T04:58:00.000Z',
                  'topic': 'EARLY_PICKUP',
                },
              ),
            ],
            page: 2,
            totalPages: 3,
          ),
        ),
      );

      final page = await repository.list(filter: ThreadFilter.resolved, search: ' Aziza ', page: 2);

      expect(server.queries.last, {'status': 'RESOLVED', 'search': 'Aziza', 'page': '2'});
      expect(page.counts, const ThreadCounts(unread: 1, open: 5));
      expect(page.hasMore, isTrue);
      final thread = page.items.single;
      expect(thread.id, 't1');
      expect(thread.status, ThreadStatus.open);
      expect(thread.guardianName, 'Karimova Dilnoza');
      expect(thread.relation, GuardianRelation.mother);
      expect(thread.studentName, 'Karimova Aziza');
      expect(thread.className, '6-B');
      expect(thread.unread, 2);
      expect(thread.isEscalated, isTrue);
      expect(thread.preview?.author, MessageAuthor.staff);
      expect(thread.preview?.text, 'Aziza bugun…');
      expect(thread.preview?.topic, ParentTopic.earlyPickup);
    });

    test('a preview without a topic (older server or none given) has a null topic', () async {
      server.on(
        'GET',
        threadsPath,
        () => (
          status: 200,
          body: pageJson([
            threadJson('t1', preview: {'author': 'PARENT', 'text': 'Salom', 'at': '2026-12-09T04:58:00.000Z'}),
          ]),
        ),
      );

      expect((await repository.list()).items.single.preview?.topic, isNull);
    });

    test('omits an empty search and defaults to open threads on page 1', () async {
      server.on('GET', threadsPath, () => (status: 200, body: pageJson([threadJson('t1')])));

      final page = await repository.list(search: '   ');

      expect(server.queries.last, {'status': 'OPEN', 'page': '1'});
      expect(page.hasMore, isFalse);
      expect(page.items.single.preview, isNull);
    });

    test('a malformed row is a ProtocolFailure, not a silent null', () async {
      server.on(
        'GET',
        threadsPath,
        () => (
          status: 200,
          body: pageJson([
            {'id': 't1'},
          ]),
        ),
      );

      expect(repository.list(), throwsA(isA<ProtocolFailure>()));
    });
  });

  test('summary parses the badge counts', () async {
    server.on('GET', '$threadsPath/summary', () => (status: 200, body: {'unread': 3, 'open': 7}));

    expect(await repository.summary(), const ThreadCounts(unread: 3, open: 7));
  });

  test('thread parses messages with byName, seen and an unknown topic as other', () async {
    server.on(
      'GET',
      '$threadsPath/t1',
      () => (
        status: 200,
        body: detailJson(
          't1',
          messages: [
            messageJson('m1', topic: 'SOMETHING_NEW'),
            messageJson('m2', author: 'STAFF', body: 'Rahmat', topic: null, seen: true, byName: 'Direktor Aliyev'),
          ],
        ),
      ),
    );

    final detail = await repository.thread('t1');

    expect(detail.thread.id, 't1');
    expect(detail.messages.map((m) => m.id), ['m1', 'm2']);
    expect(detail.messages.first.topic, ParentTopic.other);
    expect(detail.messages.last.author, MessageAuthor.staff);
    expect(detail.messages.last.topic, isNull);
    expect(detail.messages.last.seen, isTrue);
    expect(detail.messages.last.byName, 'Direktor Aliyev');
  });

  test('reply sends the trimmed body with the clientMessageId and returns the updated thread', () async {
    server.on(
      'POST',
      '$threadsPath/t1/messages',
      () => (
        status: 201,
        body: detailJson(
          't1',
          messages: [
            messageJson('m1'),
            messageJson('m2', author: 'STAFF'),
          ],
        ),
      ),
    );

    final detail = await repository.reply('t1', '  Rahmat  ', clientMessageId: 'cmid-123456');

    expect(server.lastBody('POST', '$threadsPath/t1/messages'), {'body': 'Rahmat', 'clientMessageId': 'cmid-123456'});
    expect(detail.messages, hasLength(2));
  });

  test('markRead returns the server read time', () async {
    server.on(
      'POST',
      '$threadsPath/t1/read',
      () => (status: 200, body: {'id': 't1', 'readAt': '2026-12-09T05:05:00.000Z'}),
    );

    expect(await repository.markRead('t1'), DateTime.utc(2026, 12, 9, 5, 5));
  });

  test('setStatus and escalate post to their routes and return the thread', () async {
    server
      ..on('POST', '$threadsPath/t1/status', () => (status: 200, body: detailJson('t1', status: 'RESOLVED')))
      ..on(
        'POST',
        '$threadsPath/t1/escalate',
        () => (status: 200, body: detailJson('t1', escalatedAt: '2026-12-09T05:00:00.000Z')),
      );

    final resolved = await repository.setStatus('t1', ThreadStatus.resolved);
    final escalated = await repository.escalate('t1');

    expect(server.lastBody('POST', '$threadsPath/t1/status'), {'status': 'RESOLVED'});
    expect(resolved.thread.status, ThreadStatus.resolved);
    expect(escalated.thread.isEscalated, isTrue);
  });

  test('thread ids are URL-encoded', () async {
    server.on('GET', '$threadsPath/a%2Fb', () => (status: 200, body: detailJson('a/b')));

    expect((await repository.thread('a/b')).thread.id, 'a/b');
  });

  test('newClientMessageId fits the server rule (8–64 URL-safe chars) and differs each call', () {
    final first = MessagesRepository.newClientMessageId();
    final second = MessagesRepository.newClientMessageId();

    expect(RegExp(r'^[A-Za-z0-9_-]{8,64}$').hasMatch(first), isTrue);
    expect(first, isNot(second));
  });
}
