import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fake_core.dart';

void main() {
  late FakeServer server;
  late ParvozCore core;
  late ProviderContainer container;

  ProviderContainer containerFor({required bool signedIn, bool resumeAllowed = true}) {
    final created = ProviderContainer(
      overrides: [
        parvozCoreProvider.overrideWithValue(core),
        initialSignedInProvider.overrideWithValue(signedIn),
        sessionResumeAllowedProvider.overrideWithValue(resumeAllowed),
      ],
    );
    addTearDown(created.dispose);
    // Hodisalar obunasi provider o'qilganda boshlanadi.
    created.listen(appGateProvider, (_, _) {});
    return created;
  }

  setUp(() {
    server = FakeServer();
    core = fakeCore(
      server,
      store: MemoryStore(const StoredSession(sessionId: 'sid-1', refreshToken: 'sid-1.s')),
    );
  });

  test("boshlang'ich holat — omborda sessiya bor-yo'qligidan", () {
    expect(containerFor(signedIn: true).read(appGateProvider).signedIn, isTrue);
    expect(containerFor(signedIn: false).read(appGateProvider).signedIn, isFalse);
  });

  test("sessiya hodisalari: ulanish, to'siq, tugash (sabab bilan)", () async {
    container = containerFor(signedIn: false);
    server
      ..on('POST', '/school/auth/mobile/activate', () => (status: 200, body: FakeServer.grant()))
      ..on('GET', '/school/feed', () => FakeServer.error(403, ApiErrorCode.mobileNoAssignment));

    await core.session.activate('ABCD-EFG-HJK');
    await pumpEventQueue();
    expect(container.read(appGateProvider).signedIn, isTrue);

    await expectLater(core.api.get('/school/feed'), throwsA(isA<BlockedFailure>()));
    await pumpEventQueue();
    expect(container.read(appGateProvider).blockCode, ApiErrorCode.mobileNoAssignment);

    await core.session.endSession(SessionEndReason.revoked);
    await pumpEventQueue();
    final gate = container.read(appGateProvider);
    expect(gate.signedIn, isFalse);
    expect(gate.endReason, SessionEndReason.revoked);
    expect(gate.blockCode, isNull);
  });

  test('refresh: config majburiy yangilashni talab qilsa — yangilash holati', () async {
    container = containerFor(signedIn: true);
    server.on('GET', '/school/mobile/config', () => (status: 200, body: FakeServer.config(updateRequired: true)));

    await container.read(appGateProvider.notifier).refresh();

    expect(container.read(appGateProvider).update?.minVersion, '2.0.0');
  });

  test("refresh: config o'qilmasa ilova ishlayveradi", () async {
    container = containerFor(signedIn: true);
    server.on('GET', '/school/mobile/config', () => (status: 502, body: null));

    await container.read(appGateProvider.notifier).refresh();

    expect(container.read(appGateProvider).update, isNull);
    expect(container.read(appGateProvider).signedIn, isTrue);
  });

  test("«Qayta urinish»: to'siq faqat muvaffaqiyatli so'rovdan keyin olinadi", () async {
    container = containerFor(signedIn: true);
    var blocked = true;
    server
      ..on('POST', '/school/auth/mobile/refresh', () => (status: 200, body: FakeServer.grant()))
      ..on(
        'GET',
        '/school/auth/me',
        () => blocked ? FakeServer.error(403, ApiErrorCode.appDisabled) : (status: 200, body: FakeServer.me()),
      );
    final gate = container.read(appGateProvider.notifier);

    await gate.retryBlocked();
    await pumpEventQueue();
    expect(container.read(appGateProvider).blockCode, ApiErrorCode.appDisabled);

    blocked = false;
    await gate.retryBlocked();
    expect(container.read(appGateProvider).blockCode, isNull);
  });

  test("ishga tushishda ombor o'qilmagan bo'lsa — refresh topilgan sessiyani tiklaydi", () async {
    container = containerFor(signedIn: false);

    await container.read(appGateProvider.notifier).refresh();

    expect(container.read(appGateProvider).signedIn, isTrue);
  });

  test("birinchi ishga tushishdagi tozalash chala qolgan bo'lsa — eski sessiya tiklanmaydi", () async {
    container = containerFor(signedIn: false, resumeAllowed: false);

    await container.read(appGateProvider.notifier).refresh();

    expect(container.read(appGateProvider).signedIn, isFalse);
  });

  test("bir vaqtdagi refresh — bitta config so'rovi", () async {
    container = containerFor(signedIn: true);
    final gate = container.read(appGateProvider.notifier);

    await Future.wait([gate.refresh(), gate.refresh(), gate.refresh()]);

    expect(server.count('GET', '/school/mobile/config'), 1);
  });
}
