import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/messages/presentation/thread_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../../support/fake_core.dart';
import '../../support/fake_lock.dart';
import 'thread_fixtures.dart';

void main() {
  late FakeServer server;
  late List<Map<String, Object?>> threads;
  late Map<String, Object?> detail;

  setUp(() {
    threads = [
      threadJson(
        't1',
        unread: 2,
        preview: {
          'author': 'PARENT',
          'text': 'Aziza bugun shifokorga boradi',
          'at': '2026-12-09T04:58:00.000Z',
          'topic': 'ABSENCE',
        },
      ),
    ];
    detail = detailJson('t1', unread: 2);
    server = FakeServer()
      ..on('POST', '/school/auth/mobile/refresh', () => (status: 200, body: FakeServer.grant()))
      ..on('GET', threadsPath, () => (status: 200, body: pageJson(threads)))
      ..on('GET', '$threadsPath/t1', () => (status: 200, body: detail))
      ..on('POST', '$threadsPath/t1/read', () => (status: 200, body: {'readAt': '2026-12-09T05:00:00.000Z'}));
  });

  Future<void> openMessages(WidgetTester tester, {String role = 'TEACHER'}) async {
    server.on('GET', '/school/auth/me', () => (status: 200, body: FakeServer.me(role: role)));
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
    await tester.tap(find.descendant(of: find.byKey(const Key('shell.tabs')), matching: find.text('Xabarlar')));
    await tester.pumpAndSettle();
  }

  Future<void> openThread(WidgetTester tester, {String role = 'TEACHER'}) async {
    await openMessages(tester, role: role);
    await tester.tap(find.byKey(const Key('messages.thread.t1')));
    await tester.pumpAndSettle();
    expect(find.byType(ThreadPage), findsOneWidget);
  }

  Finder field(String key) => find.descendant(of: find.byKey(Key(key)), matching: find.byType(EditableText));

  group("Xabarlar ro'yxati", () {
    testWidgets("ota-ona, o'quvchi va sinf, mavzu, oxirgi xabar va o'qilmagan belgisi", (tester) async {
      await openMessages(tester);

      expect(find.text('Karimova Dilnoza'), findsOneWidget);
      expect(find.text('Karimova Aziza · 6-B'), findsOneWidget);
      expect(find.text('Darsga kelmaydi'), findsOneWidget);
      expect(find.text('Aziza bugun shifokorga boradi'), findsOneWidget);
      expect(find.byKey(const Key('messages.unread.t1')), findsOneWidget);
      expect(find.text('Ochiq · 5'), findsOneWidget);
      expect(server.queries[server.calls.lastIndexOf('GET $threadsPath')]['status'], 'OPEN');
    });

    testWidgets("«Hal qilingan» — RESOLVED so'raladi; bo'sh ro'yxatda izoh", (tester) async {
      await openMessages(tester);
      threads = [];

      await tester.tap(find.text('Hal qilingan'));
      await tester.pumpAndSettle();

      expect(server.queries[server.calls.lastIndexOf('GET $threadsPath')]['status'], 'RESOLVED');
      expect(find.byKey(const Key('messages.empty')), findsOneWidget);
    });

    testWidgets("qidiruv yozib bo'lingach yuboriladi", (tester) async {
      await openMessages(tester);

      await tester.tap(find.byKey(const Key('messages.search')));
      await tester.pumpAndSettle();
      await tester.enterText(field('messages.searchField'), 'Aziza');
      await tester.pump(const Duration(milliseconds: 400));
      await tester.pumpAndSettle();

      expect(server.queries[server.calls.lastIndexOf('GET $threadsPath')]['search'], 'Aziza');
    });

    testWidgets("yuklab bo'lmasa — xato va «Qayta urinish»", (tester) async {
      server.on('GET', threadsPath, () => FakeServer.error(500, 'X'));
      await openMessages(tester);

      expect(find.byKey(const Key('messages.error')), findsOneWidget);
      server.on('GET', threadsPath, () => (status: 200, body: pageJson(threads)));
      await tester.tap(find.text('Qayta urinish'));
      await tester.pumpAndSettle();

      expect(find.text('Karimova Dilnoza'), findsOneWidget);
    });

    testWidgets("«Yana ko'rsatish» keyingi sahifani qo'shadi", (tester) async {
      var calls = 0;
      server.on('GET', threadsPath, () {
        calls++;
        return calls == 1
            ? (status: 200, body: pageJson(threads, totalPages: 2))
            : (status: 200, body: pageJson([threadJson('t2')], page: 2, totalPages: 2));
      });
      await openMessages(tester);

      await tester.tap(find.byKey(const Key('messages.more')));
      await tester.pumpAndSettle();

      expect(server.queries[server.calls.lastIndexOf('GET $threadsPath')]['page'], '2');
      expect(find.byKey(const Key('messages.thread.t2')), findsOneWidget);
      expect(find.byKey(const Key('messages.more')), findsNothing);
    });
  });

  group('Suhbat', () {
    testWidgets("ochilganda o'qildi belgilanadi; xabar va mavzu ko'rinadi", (tester) async {
      await openThread(tester);

      expect(server.count('POST', '$threadsPath/t1/read'), 1);
      expect(find.byKey(const Key('thread.title')), findsOneWidget);
      expect(find.text('Aziza bugun shifokorga boradi'), findsOneWidget);
      expect(find.text('Karimova Aziza · 6-B · onasi'), findsOneWidget);
      expect(find.text('Darsga kelmaydi'), findsOneWidget);
    });

    testWidgets("yuborilmagan javob qoladi; bosilsa o'sha clientMessageId bilan qayta yuboriladi", (tester) async {
      var attempts = 0;
      server.on('POST', '$threadsPath/t1/messages', () {
        attempts++;
        return attempts == 1
            ? FakeServer.error(500, 'X')
            : (
                status: 201,
                body: detailJson(
                  't1',
                  messages: [
                    messageJson('m1'),
                    messageJson('m2', author: 'STAFF', body: 'Rahmat, belgilab qoydim', topic: null),
                  ],
                ),
              );
      });
      await openThread(tester);

      await tester.enterText(field('thread.reply'), '  Rahmat, belgilab qoydim ');
      await tester.tap(find.byKey(const Key('thread.send')));
      await tester.pumpAndSettle();

      expect(find.textContaining('Yuborilmadi'), findsOneWidget);
      final first = server.lastBody('POST', '$threadsPath/t1/messages')!;
      expect(first['body'], 'Rahmat, belgilab qoydim');

      await tester.tap(find.byWidgetPredicate((w) => '${w.key}'.contains('thread.retry.')));
      await tester.pumpAndSettle();
      // Ro'yxatlar qayta so'raladi (ekranni o'zgartirmaydi) — Dio taymeri tugasin.
      await tester.pump(const Duration(milliseconds: 1));
      await tester.pumpAndSettle();

      final second = server.lastBody('POST', '$threadsPath/t1/messages')!;
      expect(second['clientMessageId'], first['clientMessageId']);
      expect(find.textContaining('Yuborilmadi'), findsNothing);
      expect(find.byKey(const Key('thread.message.m2')), findsOneWidget);
    });

    testWidgets("tezkor javob maydonga qo'yiladi (darhol yuborilmaydi)", (tester) async {
      await openThread(tester);

      await tester.tap(find.byKey(const Key('thread.quick.0')));
      await tester.pump();

      expect(tester.widget<EditableText>(field('thread.reply')).controller.text, 'Rahmat, xabaringiz qabul qilindi.');
      expect(server.count('POST', '$threadsPath/t1/messages'), 0);
    });

    testWidgets("«Hal qilindi» holati yuboriladi, keyin «Qayta ochish» ko'rinadi", (tester) async {
      server.on('POST', '$threadsPath/t1/status', () => (status: 200, body: detailJson('t1', status: 'RESOLVED')));
      await openThread(tester);

      await tester.tap(find.byKey(const Key('thread.status')));
      await tester.pumpAndSettle();

      expect(server.lastBody('POST', '$threadsPath/t1/status'), {'status': 'RESOLVED'});
      expect(find.text('Murojaat hal qilindi deb belgilandi'), findsOneWidget);
      expect(find.byKey(const Key('thread.resolvedNote')), findsOneWidget);
      expect(find.byKey(const Key('thread.escalate')), findsNothing);
    });

    testWidgets('«Rahbariyatga bildirish» — tasdiqdan keyin; bekor qilinsa yuborilmaydi', (tester) async {
      server.on(
        'POST',
        '$threadsPath/t1/escalate',
        () => (status: 200, body: detailJson('t1', escalatedAt: '2026-12-09T05:10:00.000Z')),
      );
      await openThread(tester);

      await tester.tap(find.byKey(const Key('thread.escalate')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Bekor qilish'));
      await tester.pumpAndSettle();
      expect(server.count('POST', '$threadsPath/t1/escalate'), 0);

      await tester.tap(find.byKey(const Key('thread.escalate')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('thread.escalate.confirm')));
      await tester.pumpAndSettle();

      expect(server.count('POST', '$threadsPath/t1/escalate'), 1);
      expect(find.byKey(const Key('thread.escalated')), findsOneWidget);
      expect(find.byKey(const Key('thread.escalate')), findsNothing);
    });

    testWidgets("holatni saqlab bo'lmasa — xabar, suhbat ochiq qoladi", (tester) async {
      server.on('POST', '$threadsPath/t1/status', () => FakeServer.error(500, 'X'));
      await openThread(tester);

      await tester.tap(find.byKey(const Key('thread.status')));
      await tester.pumpAndSettle();

      expect(find.text("Xatolik yuz berdi. Qayta urinib ko'ring."), findsOneWidget);
      expect(find.byKey(const Key('thread.resolvedNote')), findsNothing);
      expect(find.byKey(const Key('thread.escalate')), findsOneWidget);
    });

    testWidgets("suhbatni ochib bo'lmasa — xato va «Qayta urinish»", (tester) async {
      server.on('GET', '$threadsPath/t1', () => FakeServer.error(500, 'X'));
      await openThread(tester);

      expect(find.byKey(const Key('thread.error')), findsOneWidget);
      server.on('GET', '$threadsPath/t1', () => (status: 200, body: detail));
      await tester.tap(find.text('Qayta urinish'));
      await tester.pumpAndSettle();
      // Ochilgach o'qildi yuboriladi (ekranni o'zgartirmaydi) — Dio taymeri tugasin.
      await tester.pump(const Duration(milliseconds: 1));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('thread.title')), findsOneWidget);
      expect(server.count('POST', '$threadsPath/t1/read'), 1);
    });

    testWidgets("direktorga «Bildirish» ko'rsatilmaydi", (tester) async {
      await openThread(tester, role: 'DIRECTOR');

      expect(find.byKey(const Key('thread.status')), findsOneWidget);
      expect(find.byKey(const Key('thread.escalate')), findsNothing);
    });

    testWidgets("orqaga — ro'yxatga", (tester) async {
      await openThread(tester);

      await tester.tap(find.byKey(const Key('thread.back')));
      await tester.pumpAndSettle();

      expect(find.byType(ThreadPage), findsNothing);
      expect(find.byKey(const Key('messages.thread.t1')), findsOneWidget);
    });
  });
}
