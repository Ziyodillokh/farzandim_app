import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/classes_page.dart';
import 'package:farzandim_teacher/features/home/home_page.dart';
import 'package:farzandim_teacher/features/messages/presentation/messages_page.dart';
import 'package:farzandim_teacher/features/notifications/presentation/notifications_page.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fake_core.dart';
import '../support/fake_lock.dart';

void main() {
  group('Bugun', () {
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
            ...openLockOverrides(),
          ],
          child: const UstozApp(),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byType(HomePage), findsOneWidget);
    }

    testWidgets('salom, hozirgi dars, navbat va kun darslari', (tester) async {
      await pumpHome(tester);

      expect(find.text('Xush kelibsiz, Nigora'), findsOneWidget);
      expect(find.text('24-maktab'), findsOneWidget);
      expect(find.byKey(const Key('home.focus')), findsOneWidget);
      expect(find.text('Hozir darsda'), findsOneWidget);
      expect(find.text('5-A · Matematika'), findsNWidgets(2), reason: "diqqat kartasi va darslar ro'yxati");
      expect(find.text('2-dars · 09:00\u2060–\u206009:45 · 204'), findsNWidgets(2));
      // Navbat: `null` — ruxsat yo'q (ko'rsatilmaydi), 0 — ko'rsatiladi.
      expect(find.byKey(const Key('home.queue.messages')), findsOneWidget);
      expect(find.byKey(const Key('home.queue.review')), findsOneWidget);
      expect(find.byKey(const Key('home.queue.exits')), findsNothing);
      expect(find.text('Hozir'), findsOneWidget);
    });

    testWidgets("navbatdagi «Xabarlar» — o'sha tabga o'tadi; menyu bilan qaytish", (tester) async {
      await pumpHome(tester);

      await tester.tap(find.byKey(const Key('home.queue.messages')));
      await tester.pumpAndSettle();
      expect(find.byType(MessagesPage), findsOneWidget);

      await tester.tap(find.text('Sinflarim'));
      await tester.pumpAndSettle();
      expect(find.byType(ClassesPage), findsOneWidget);

      await tester.tap(find.text('Bugun'));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('home.greeting')), findsOneWidget);
    });

    testWidgets("hozir dars yo'q — keyingi dars ko'rsatiladi; o'tgan dars belgilanadi", (tester) async {
      Map<String, Object?> lesson(int no, String start, String state) => {
        'classId': 'class-$no',
        'className': '7-B',
        'subject': 'Fizika',
        'room': null,
        'periodNo': no,
        'start': start,
        'end': '10:45',
        'state': state,
      };
      server.on(
        'GET',
        '/school/me/today',
        () => (
          status: 200,
          body: {
            'date': '2026-12-09',
            'dayOff': null,
            'lessons': [lesson(1, '08:30', 'DONE'), lesson(3, '10:00', 'NEXT')],
            'queue': {'unreadThreads': null, 'toReview': null, 'earlyExitsToDecide': null},
          },
        ),
      );
      await pumpHome(tester);

      expect(find.text('Keyingi dars'), findsOneWidget);
      expect(find.text("O'tdi"), findsOneWidget);
      expect(find.text('Keyingi'), findsOneWidget);
      // Ruxsat yo'q — navbat bo'limi umuman yo'q.
      expect(find.byKey(const Key('home.queue.messages')), findsNothing);
      expect(find.byKey(const Key('home.queue.review')), findsNothing);
    });

    testWidgets('Android «Orqaga» boshqa tabda — «Bugun» ga qaytaradi', (tester) async {
      await pumpHome(tester);
      await tester.tap(find.text('Sinflarim'));
      await tester.pumpAndSettle();
      expect(find.byType(ClassesPage), findsOneWidget);

      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();

      expect(find.byType(ClassesPage), findsNothing);
      expect(find.byKey(const Key('home.greeting')), findsOneWidget);
    });

    testWidgets("qo'ng'iroqcha nuqtasi — o'qilmagan bildirishnoma bo'lsa", (tester) async {
      server.on(
        'GET',
        '/school/notifications/feed',
        () => (
          status: 200,
          body: [
            {
              'id': 'emg:1',
              'kind': 'EMERGENCY',
              'at': '2026-12-09T05:00:00.000Z',
              'tone': 'destructive',
              'read': false,
            },
          ],
        ),
      );
      await pumpHome(tester);

      final bell = tester.widget<GIconButton>(find.byKey(const Key('home.notifications')));
      expect(bell.badge, isTrue);
      expect(bell.label, "Bildirishnomalar, o'qilmagani bor");
    });

    testWidgets("dam olish kuni — darslar o'rniga izoh", (tester) async {
      server.on(
        'GET',
        '/school/me/today',
        () => (
          status: 200,
          body: {
            'date': '2026-12-08',
            'dayOff': {'name': 'Konstitutsiya kuni'},
            'lessons': <Object?>[],
            'queue': {'unreadThreads': 0},
          },
        ),
      );
      await pumpHome(tester);

      expect(find.text('Bugun bayram: Konstitutsiya kuni.'), findsOneWidget);
      expect(find.byKey(const Key('home.focus')), findsNothing);
      expect(find.text('Bugungi darslar'), findsNothing);
    });

    testWidgets("server xatosi — tushunarli xabar, «Qayta urinish» qayta so'raydi", (tester) async {
      var fail = true;
      server.on(
        'GET',
        '/school/me/today',
        () => fail ? FakeServer.error(500, 'INTERNAL') : (status: 200, body: FakeServer.today()),
      );
      await pumpHome(tester);
      expect(find.byKey(const Key('home.error')), findsOneWidget);

      fail = false;
      await tester.tap(find.byKey(const Key('home.retry')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('home.error')), findsNothing);
      expect(find.byKey(const Key('home.focus')), findsOneWidget);
      expect(server.count('GET', '/school/me/today'), 2);
      // Yangilashda ism va lenta ham qayta so'raladi — ular ekranni o'zgartirmaydi, javobini kutib qo'yamiz.
      await tester.pump(const Duration(milliseconds: 1));
      await tester.pumpAndSettle();
      expect(server.count('GET', '/school/auth/me'), 2);
    });

    testWidgets("qo'ng'iroqcha — bildirishnomalar sahifasi, orqaga — Bugun", (tester) async {
      await pumpHome(tester);

      await tester.tap(find.byKey(const Key('home.notifications')));
      await tester.pumpAndSettle();
      expect(find.byType(NotificationsPage), findsOneWidget);
      expect(find.byKey(const Key('notifications.empty')), findsOneWidget);

      await tester.tap(find.byKey(const Key('notifications.back')));
      await tester.pumpAndSettle();
      expect(find.byType(HomePage), findsOneWidget);
    });

    group("katta shrift (matn bo'linmaydi)", () {
      void phoneSize(WidgetTester tester) {
        tester.view.physicalSize = const Size(1080, 2400); // 411 dp
        tester.view.devicePixelRatio = 2.625;
        addTearDown(tester.view.reset);
      }

      testWidgets('2x shriftda dars vaqti bir qatorda va butun', (tester) async {
        phoneSize(tester);
        tester.platformDispatcher.textScaleFactorTestValue = 2;
        addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
        await pumpHome(tester);

        final time = tester.renderObject<RenderParagraph>(find.text('09:00'));
        expect(time.size.width, greaterThanOrEqualTo(time.getMaxIntrinsicWidth(double.infinity) - .5));
      });

      testWidgets('salomdagi uzun ism kesilmaydi — ikki qatorgacha', (tester) async {
        // Test shrifti (har harf = 1em) haqiqiysidan ~2 baravar keng — 1x bu yerda katta shriftga o'xshaydi.
        phoneSize(tester);
        server.on(
          'GET',
          '/school/auth/me',
          () => (status: 200, body: FakeServer.me(name: 'Abdurahmonova Muhabbatxon')),
        );
        await pumpHome(tester);

        final greeting = tester.renderObject<RenderParagraph>(find.byKey(const Key('home.greeting')));
        expect(greeting.didExceedMaxLines, isFalse);
      });
    });
  });
}
