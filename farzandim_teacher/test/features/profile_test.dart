import 'dart:async';

import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/connect/connect_page.dart';
import 'package:farzandim_teacher/features/profile/domain/device_session.dart';
import 'package:farzandim_teacher/features/profile/presentation/profile_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fake_core.dart';
import '../support/fake_lock.dart';

const _sessionsPath = '/school/auth/sessions';
const _deletionPath = '/school/auth/deletion-request';

Map<String, Object?> _session(String id, {required String channel, required String at, bool current = false}) => {
  'id': id,
  'channel': channel,
  'deviceName': channel == 'MOBILE' ? 'Pixel 9' : null,
  'devicePlatform': channel == 'MOBILE' ? 'ANDROID' : null,
  'appVersion': channel == 'MOBILE' ? '1.0.0' : null,
  'userAgent': channel == 'WEB' ? 'Mozilla/5.0' : null,
  'createdAt': '2026-12-01T08:00:00.000Z',
  'lastUsedAt': at,
  'current': current,
};

void main() {
  group('Profil', () {
    late FakeServer server;
    late MemoryStore store;
    late List<Map<String, Object?>> sessions;
    late MemoryLockStore lockStore;

    setUp(() {
      sessions = [
        _session('sid-web', channel: 'WEB', at: '2026-12-05T09:00:00.000Z'),
        _session('sid-1', channel: 'MOBILE', at: '2026-12-04T09:00:00.000Z', current: true),
      ];
      server = FakeServer()
        ..on('POST', '/school/auth/mobile/refresh', () => (status: 200, body: FakeServer.grant()))
        ..on('GET', '/school/auth/me', () => (status: 200, body: FakeServer.me()))
        ..on('GET', _sessionsPath, () => (status: 200, body: {'items': sessions}));
      store = MemoryStore(const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.s'));
      lockStore = MemoryLockStore(testLockRecord());
    });

    Future<void> openProfile(WidgetTester tester, {ParvozCore? core}) async {
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            parvozCoreProvider.overrideWithValue(core ?? fakeCore(server, store: store)),
            initialSignedInProvider.overrideWithValue(true),
            ...openLockOverrides(store: lockStore),
          ],
          child: const UstozApp(),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('home.profile')));
      await tester.pumpAndSettle();
      expect(find.byType(ProfilePage), findsOneWidget);
    }

    Future<void> tapVisible(WidgetTester tester, Key key) async {
      // Profil ro'yxati faqat ko'ringan qismini chizadi — kerak bo'lsa aylantiriladi.
      if (find.byKey(key).evaluate().isEmpty) {
        await tester.scrollUntilVisible(find.byKey(key), 200, scrollable: find.byType(Scrollable).first);
      }
      await tester.ensureVisible(find.byKey(key));
      await tester.tap(find.byKey(key));
      await tester.pumpAndSettle();
    }

    testWidgets("«Qurilmalarim» — shu telefon birinchi, uni ro'yxatdan chiqarib bo'lmaydi", (tester) async {
      await openProfile(tester);

      final rows = find.byWidgetPredicate((w) => w is GListItem && '${w.key}'.contains('profile.session.'));
      final titles = tester.widgetList<GListItem>(rows).map((row) => row.title);
      expect(titles, ['Pixel 9', 'Brauzer']);
      expect(find.text('Shu telefon'), findsOneWidget);
      expect(find.byKey(const Key('profile.revoke.sid-1')), findsNothing);
      expect(find.byKey(const Key('profile.revoke.sid-web')), findsOneWidget);
    });

    testWidgets("boshqa qurilmani chiqarish — server yopadi, ro'yxat yangilanadi", (tester) async {
      server.on('DELETE', '$_sessionsPath/sid-web', () {
        sessions = sessions.where((session) => session['id'] != 'sid-web').toList();
        return (status: 204, body: null);
      });
      await openProfile(tester);

      await tapVisible(tester, const Key('profile.revoke.sid-web'));

      expect(server.count('DELETE', '$_sessionsPath/sid-web'), 1);
      // Javob oxirgi kadrdan keyin kelishi mumkin — ro'yxatni qayta so'rash keyingi kadrda.
      await tester.pumpAndSettle();
      expect(server.count('GET', _sessionsPath), 2);
      expect(find.text('Brauzer'), findsNothing);
      expect(store.value, isNotNull);
    });

    testWidgets("hisobni o'chirish — bekor qilsa so'rov ketmaydi; tasdiqlasa telefon tozalanadi", (tester) async {
      server.on('POST', _deletionPath, () => (status: 201, body: {'deletionRequestedAt': '2026-12-05T10:00:00.000Z'}));
      await openProfile(tester);

      await tapVisible(tester, const Key('profile.delete'));
      await tester.tap(find.text('Bekor qilish'));
      await tester.pumpAndSettle();
      expect(server.count('POST', _deletionPath), 0);
      expect(find.byType(ProfilePage), findsOneWidget);

      await tapVisible(tester, const Key('profile.delete'));
      await tester.tap(find.byKey(const Key('profile.delete.confirm')));
      await tester.pumpAndSettle();
      await enterPin(tester, testPin);

      expect(server.lastBody('POST', _deletionPath), {'confirm': true});
      expect(find.byType(ConnectPage), findsOneWidget);
      expect(find.text("Hisobingizni o'chirish so'rovi yuborildi."), findsOneWidget);
      expect(store.value, isNull);
    });

    testWidgets("o'chirishda PIN noto'g'ri — so'rov ketmaydi, urinish hisoblanadi", (tester) async {
      server.on('POST', _deletionPath, () => (status: 201, body: {'deletionRequestedAt': '2026-12-05T10:00:00.000Z'}));
      await openProfile(tester);

      await tapVisible(tester, const Key('profile.delete'));
      await tester.tap(find.byKey(const Key('profile.delete.confirm')));
      await tester.pumpAndSettle();
      await enterPin(tester, '246802');

      expect(find.textContaining('Yana 9 ta urinish qoldi'), findsOneWidget);
      expect(lockStore.record?.failures, 1);

      await tester.tap(find.byKey(const Key('pinConfirm.close')));
      await tester.pumpAndSettle();
      expect(server.count('POST', _deletionPath), 0);
      expect(find.byType(ProfilePage), findsOneWidget);
      expect(store.value, isNotNull);
    });

    testWidgets('PIN almashtirish — hozirgisi, keyin yangisi ikki marta', (tester) async {
      await openProfile(tester);
      final oldHash = lockStore.record!.hash;

      await tapVisible(tester, const Key('profile.changePin'));
      await enterPin(tester, testPin);
      expect(find.text("Ilova uchun PIN kod o'rnating"), findsOneWidget);
      await enterPin(tester, '802461');
      await enterPin(tester, '802461');

      expect(find.byType(ProfilePage), findsOneWidget);
      expect(lockStore.record!.hash, isNot(oldHash));
      expect(lockStore.record!.failures, 0);
    });

    testWidgets('direktor / psixolog (409) — operator orqali, sessiya saqlanadi', (tester) async {
      server.on('POST', _deletionPath, () => FakeServer.error(409, ApiErrorCode.conflict));
      await openProfile(tester);

      await tapVisible(tester, const Key('profile.delete'));
      await tester.tap(find.byKey(const Key('profile.delete.confirm')));
      await tester.pumpAndSettle();
      await enterPin(tester, testPin);

      expect(find.textContaining('Parvoz operatori orqali'), findsOneWidget);
      expect(find.byType(ProfilePage), findsOneWidget);
      expect(store.value, isNotNull);
    });

    testWidgets("chiqarib bo'lmasa — xato ko'rsatiladi, ro'yxat serverdan qayta olinadi", (tester) async {
      server.on('DELETE', '$_sessionsPath/sid-web', () => FakeServer.error(404, ApiErrorCode.notFound));
      await openProfile(tester);

      await tapVisible(tester, const Key('profile.revoke.sid-web'));

      expect(find.byType(SnackBar), findsOneWidget);
      // Javob oxirgi kadrdan keyin kelishi mumkin — ro'yxatni qayta so'rash keyingi kadrda.
      await tester.pumpAndSettle();
      expect(server.count('GET', _sessionsPath), 2);
    });

    testWidgets("so'rov ketayotganda tugmalar yopiq; server tozalash pushi sahifani yopsa — xatosiz", (tester) async {
      final response = Completer<Reply>();
      server.on('POST', _deletionPath, () => response.future);
      final core = fakeCore(server, store: store);
      await openProfile(tester, core: core);

      await tapVisible(tester, const Key('profile.delete'));
      await tester.tap(find.byKey(const Key('profile.delete.confirm')));
      await tester.pumpAndSettle();
      await enterPin(tester, testPin);
      expect(tester.widget<GLink>(find.byKey(const Key('profile.delete'))).onPressed, isNull);
      expect(tester.widget<GButton>(find.byKey(const Key('profile.signOut'))).onPressed, isNull);

      // Server tranzaksiyadan keyin `STAFF_SESSION_WIPE` yuboradi — push HTTP javobidan oldin kelishi mumkin.
      await core.session.endSession(SessionEndReason.remoteWipe);
      await tester.pumpAndSettle();
      expect(find.byType(ConnectPage), findsOneWidget);

      response.complete((status: 201, body: {'deletionRequestedAt': '2026-12-05T10:00:00.000Z'}));
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      expect(find.byType(ConnectPage), findsOneWidget);
      expect(server.count('POST', _deletionPath), 1);
      expect(store.value, isNull);
    });

    testWidgets('server xatosi — xabar, sessiya saqlanadi, qayta urinish mumkin', (tester) async {
      server.on('POST', _deletionPath, () => (status: 500, body: {'statusCode': 500}));
      await openProfile(tester);

      await tapVisible(tester, const Key('profile.delete'));
      await tester.tap(find.byKey(const Key('profile.delete.confirm')));
      await tester.pumpAndSettle();
      await enterPin(tester, testPin);

      expect(find.byType(SnackBar), findsOneWidget);
      expect(find.byType(ProfilePage), findsOneWidget);
      expect(store.value, isNotNull);
      expect(tester.widget<GLink>(find.byKey(const Key('profile.delete'))).onPressed, isNotNull);
    });

    testWidgets('«Ilovadan chiqish» — joriy sessiya yopiladi, ulanish ekrani', (tester) async {
      server.on('DELETE', '$_sessionsPath/sid-1', () => (status: 204, body: null));
      await openProfile(tester);

      await tapVisible(tester, const Key('profile.signOut'));

      expect(server.count('DELETE', '$_sessionsPath/sid-1'), 1);
      expect(find.byType(ConnectPage), findsOneWidget);
      expect(store.value, isNull);
    });
  });

  group('DeviceSession.fromJson', () {
    test('ilova va brauzer sessiyasi', () {
      final mobile = DeviceSession.fromJson(
        _session('sid-1', channel: 'MOBILE', at: '2026-12-04T09:00:00.000Z', current: true),
      );
      expect(mobile.isMobile, isTrue);
      expect(mobile.title, 'Pixel 9');
      expect(mobile.isCurrent, isTrue);
      expect(mobile.appVersion, '1.0.0');
      expect(mobile.lastUsedAt, DateTime.utc(2026, 12, 4, 9));

      final web = DeviceSession.fromJson(_session('sid-web', channel: 'WEB', at: '2026-12-05T09:00:00.000Z'));
      expect(web.isMobile, isFalse);
      expect(web.title, 'Brauzer');
      expect(web.isCurrent, isFalse);
      expect(web.appVersion, isNull);
    });

    test("nomi bo'sh telefon — «Telefon»", () {
      final json = {..._session('sid-2', channel: 'MOBILE', at: '2026-12-04T09:00:00.000Z'), 'deviceName': '  '};
      expect(DeviceSession.fromJson(json).title, 'Telefon');
    });

    test("buzilgan javob — ProtocolFailure (jim o'tkazilmaydi)", () {
      expect(
        () => DeviceSession.fromJson(const {'id': '', 'lastUsedAt': '2026-12-04'}),
        throwsA(isA<ProtocolFailure>()),
      );
      expect(() => DeviceSession.fromJson(const {'id': 'x', 'lastUsedAt': 'kecha'}), throwsA(isA<ProtocolFailure>()));
      expect(() => DeviceSession.fromJson(const {'id': 'x'}), throwsA(isA<ProtocolFailure>()));
    });
  });
}
