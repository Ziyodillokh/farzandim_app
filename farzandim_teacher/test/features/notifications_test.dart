import 'dart:async';

import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/home/home_page.dart';
import 'package:farzandim_teacher/features/notifications/data/notifications_repository.dart';
import 'package:farzandim_teacher/features/notifications/presentation/notifications_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fake_core.dart';
import '../support/fake_lock.dart';

const _feedPath = '/school/notifications/feed';

Map<String, Object?> _item(
  String id,
  String kind, {
  Map<String, Object?> params = const {},
  bool read = false,
  String at = '2026-12-09T05:30:00.000Z',
  String tone = 'info',
}) => {'id': id, 'kind': kind, 'at': at, 'tone': tone, 'params': params, 'subject': null, 'href': null, 'read': read};

void main() {
  group('StaffNotification', () {
    test("buzuq yozuv — o'tkazib yuboriladi", () {
      expect(StaffNotification.tryParse('x'), isNull);
      expect(StaffNotification.tryParse({'id': 'a', 'kind': 'EMERGENCY', 'at': 'kecha'}), isNull);
      final parsed = StaffNotification.tryParse(_item('a', 'EMERGENCY', tone: 'destructive'));
      expect(parsed?.tone, NotificationTone.destructive);
      expect(parsed?.read, isFalse);
    });

    test("sarlavha — panel shabloni; o'rinbosar to'lmasa yoki tur noma'lum bo'lsa — toifa", () {
      StaffNotification of(String kind, Map<String, Object?> params) =>
          StaffNotification.tryParse(_item('a', kind, params: params))!;

      expect(
        notificationTitle(of('PARENT_MESSAGE', {'name': 'Aliyev Vali', 'className': '5-A'})),
        'Aliyev Vali (5-A) ota-onasidan yangi xabar',
      );
      expect(
        notificationTitle(of('STAFF_ANNOUNCEMENT', {'title': 'Majlis', 'body': '', 'byName': 'Direktor', 'urgent': 1})),
        "Shoshilinch — Direktor e'loni: «Majlis»",
      );
      expect(notificationTitle(of('PARENT_MESSAGE', {'name': 'Aliyev Vali'})), 'Ota-ona');
      expect(notificationTitle(of('SOMETHING_NEW', {})), 'Bildirishnoma');
    });
  });

  group('Bildirishnomalar sahifasi', () {
    late FakeServer server;
    late List<Map<String, Object?>> feed;

    setUp(() {
      feed = [
        _item('thread:t1', 'PARENT_MESSAGE', params: {'name': 'Aliyev Vali', 'className': '5-A'}),
        _item('emg:1', 'EMERGENCY', read: true, tone: 'destructive'),
      ];
      server = FakeServer()
        ..on('POST', '/school/auth/mobile/refresh', () => (status: 200, body: FakeServer.grant()))
        ..on('GET', _feedPath, () => (status: 200, body: feed))
        ..on('POST', '/school/notifications/read', () => (status: 200, body: {'read': 1}))
        ..on(
          'POST',
          '/school/notifications/read-all',
          () => (status: 200, body: {'readAt': '2026-12-09T06:00:00.000Z'}),
        );
    });

    Future<void> openFeed(WidgetTester tester) async {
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
      await tester.tap(find.byKey(const Key('home.notifications')));
      await tester.pumpAndSettle();
      expect(find.byType(NotificationsPage), findsOneWidget);
    }

    testWidgets("o'qilmagani «Yangi»; bosilsa — aynan shu yozuv o'qildi deb yuboriladi", (tester) async {
      await openFeed(tester);

      expect(find.text('Aliyev Vali (5-A) ota-onasidan yangi xabar'), findsOneWidget);
      expect(find.text('Favqulodda rejim faol'), findsOneWidget);
      expect(find.text('Yangi'), findsOneWidget);

      feed = [
        for (final item in feed) {...item, 'read': true},
      ];
      await tester.tap(find.byKey(const Key('notifications.item.thread:t1')));
      await tester.pumpAndSettle();

      expect(server.lastBody('POST', '/school/notifications/read'), {
        'items': [
          {'id': 'thread:t1', 'at': '2026-12-09T05:30:00.000Z'},
        ],
      });
      expect(find.text('Yangi'), findsNothing);
      expect(find.byKey(const Key('notifications.readAll')), findsNothing);
    });

    testWidgets("«Hammasini o'qildi» — bitta so'rov, belgi yo'qoladi", (tester) async {
      await openFeed(tester);

      feed = [
        for (final item in feed) {...item, 'read': true},
      ];
      await tester.tap(find.byKey(const Key('notifications.readAll')));
      await tester.pumpAndSettle();

      expect(server.count('POST', '/school/notifications/read-all'), 1);
      expect(find.text('Yangi'), findsNothing);
    });

    bool bellDot(WidgetTester tester) => tester.widget<GIconButton>(find.byKey(const Key('home.notifications'))).badge;

    testWidgets('belgi server javobini kutmaydi; javobdan keyin — server holati', (tester) async {
      final reply = Completer<Reply>();
      server.on('POST', '/school/notifications/read', () => reply.future);
      await openFeed(tester);

      await tester.tap(find.byKey(const Key('notifications.item.thread:t1')));
      await tester.pump();
      expect(find.text('Yangi'), findsNothing, reason: "bosilgan zahoti o'qilgan ko'rinadi");

      feed = [
        for (final item in feed) {...item, 'read': true},
      ];
      reply.complete((status: 200, body: {'read': 1}));
      await tester.pumpAndSettle();
      expect(find.text('Yangi'), findsNothing);
    });

    testWidgets("server rad etsa — belgi qaytadi, sabab ko'rsatiladi", (tester) async {
      server.on('POST', '/school/notifications/read', () => FakeServer.error(500, 'INTERNAL'));
      await openFeed(tester);

      await tester.tap(find.byKey(const Key('notifications.item.thread:t1')));
      await tester.pumpAndSettle();

      expect(find.text('Yangi'), findsOneWidget);
      expect(find.byType(SnackBar), findsOneWidget);
      expect(find.byKey(const Key('notifications.readAll')), findsOneWidget);
    });

    testWidgets("so'rov ketayotganda orqaga — xatosiz; «Bugun» dagi qo'ng'iroqcha nuqtasi o'chadi", (tester) async {
      final reply = Completer<Reply>();
      server.on('POST', '/school/notifications/read-all', () => reply.future);
      await openFeed(tester);

      await tester.tap(find.byKey(const Key('notifications.readAll')));
      await tester.pump();
      await tester.tap(find.byKey(const Key('notifications.back')));
      await tester.pumpAndSettle();
      expect(find.byType(HomePage), findsOneWidget);
      expect(bellDot(tester), isTrue);

      feed = [
        for (final item in feed) {...item, 'read': true},
      ];
      reply.complete((status: 200, body: {'readAt': '2026-12-09T06:00:00.000Z'}));
      await tester.pumpAndSettle();
      await tester.pump(const Duration(milliseconds: 1));
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      expect(bellDot(tester), isFalse);
    });

    testWidgets("o'qilgan yozuvni bosish — so'rov ketmaydi", (tester) async {
      await openFeed(tester);

      await tester.tap(find.byKey(const Key('notifications.item.emg:1')));
      await tester.pumpAndSettle();

      expect(server.count('POST', '/school/notifications/read'), 0);
    });
  });
}
