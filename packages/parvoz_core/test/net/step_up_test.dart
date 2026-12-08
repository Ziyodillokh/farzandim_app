// Qayta tasdiq (TZ U62, docs/USTOZ-AUTH-API.md «Qayta tasdiq»): sezgir so'rovdan oldin ilova tasdiq oynasini (PIN /
// biometrika) ochadi, so'ng so'rovni refresh imzolaydigan o'sha qurilma kaliti bilan imzolaydi va `X-Step-Up` qo'yadi.

import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fakes.dart';
import '../support/software_device_key.dart';

const _block = '/school/cards/card-1/block';
const _header = 'X-Step-Up';
final _headerPattern = RegExp(r'^(\d{13})\.([A-Za-z0-9_-]{16,64})\.([A-Za-z0-9+/]{40,200}={0,2})$');

/// Tasdiq oynasi o'rnida: javobini va so'ralgan amallarni yozib boradi.
class _Prompt {
  bool answer = true;

  /// Xodim oynada qancha vaqt o'tiradi (bir vaqtdagi so'rovlar testi uchun).
  Duration delay = Duration.zero;
  final contexts = <StepUpContext>[];

  Future<bool> call(StepUpContext context) async {
    contexts.add(context);
    if (delay > Duration.zero) await Future<void>.delayed(delay);
    return answer;
  }
}

void main() {
  late FakeHttp http;
  late SoftwareDeviceKey key;
  late ParvozCore core;
  late _Prompt prompt;
  var phoneNow = DateTime.utc(2026, 12, 8, 9);

  setUp(() async {
    http = FakeHttp();
    key = SoftwareDeviceKey();
    await key.publicKey();
    prompt = _Prompt();
    phoneNow = DateTime.utc(2026, 12, 8, 9);
    core = buildCore(http: http, store: signedInStore(), key: key, now: () => phoneNow);
    core.api.stepUpPrompt = prompt.call;
    await core.session.restore();
    http.on('POST', '/school/auth/mobile/refresh', (_) => FakeResponse(200, grantJson()));
  });

  /// Sarlavhani tahlil qiladi va imzoni server imzolaydigan matn bo'yicha tekshiradi.
  ({int timestamp, String nonce}) verifyHeader(
    RecordedRequest request, {
    String method = 'POST',
    String path = '/api$_block',
  }) {
    final match = _headerPattern.firstMatch(request.header(_header) ?? '');
    expect(match, isNotNull, reason: 'X-Step-Up formati: ${request.header(_header)}');
    final timestamp = int.parse(match!.group(1)!);
    final nonce = match.group(2)!;
    final text = StepUpSigner.canonical('sid-1', method, path, timestamp, nonce);
    expect(key.verify(text, match.group(3)!), isTrue, reason: 'imzo qurilma kaliti bilan tekshirilmadi');
    return (timestamp: timestamp, nonce: nonce);
  }

  test('imzolanadigan matn — server bilan baytma-bayt bir xil', () {
    expect(
      StepUpSigner.canonical('sid-1', 'post', '/api/school/cards/card-1/block', 1796718463123, 'nonce-abcdefghijklmn'),
      'parvoz-ustoz-step-up/v1\nsid-1\nPOST /api/school/cards/card-1/block\n1796718463123\nnonce-abcdefghijklmn',
    );
  });

  test(
    "stepUp: avval tasdiq oynasi, so'ng qurilma kaliti bilan imzo — yo'l /api bilan, query'siz, server vaqti bo'yicha",
    () async {
      http.on('POST', _block, (_) => const FakeResponse(200, {'status': 'LOST'}));

      expect(await core.api.post(_block, data: {'reason': 'LOST'}, query: {'x': '1'}, stepUp: true), {
        'status': 'LOST',
      });

      final request = http.to('POST', _block).single;
      final proof = verifyHeader(request);
      expect(proof.timestamp, phoneNow.millisecondsSinceEpoch);
      expect(prompt.contexts.single, const StepUpContext(method: 'POST', path: '/api$_block'));
      expect(request.header('Idempotency-Key'), isNotNull);
    },
  );

  test("stepUp bo'lmagan so'rov — sarlavha ham, tasdiq oynasi ham yo'q", () async {
    http.on('POST', '/school/homework', (_) => const FakeResponse(201, {'id': 'hw-1'}));
    await core.api.post('/school/homework', data: {'title': 'x'});
    expect(http.to('POST', '/school/homework').single.header(_header), isNull);
    expect(prompt.contexts, isEmpty);
  });

  test("xodim tasdiqni bekor qildi — so'rov yuborilmaydi, StepUpCancelledFailure", () async {
    prompt.answer = false;
    http.on('POST', _block, (_) => const FakeResponse(200, {}));

    await expectLater(core.api.post(_block, stepUp: true), throwsA(isA<StepUpCancelledFailure>()));
    expect(http.to('POST', _block), isEmpty);
  });

  test("tasdiq oynasi berilmagan — xavfsiz tomonga: so'rov yuborilmaydi", () async {
    core.api.stepUpPrompt = null;
    http.on('POST', _block, (_) => const FakeResponse(200, {}));

    await expectLater(core.api.post(_block, stepUp: true), throwsA(isA<StepUpCancelledFailure>()));
    expect(http.to('POST', _block), isEmpty);
  });

  test(
    "403 STEP_UP_INVALID + serverTime — soat tuzatiladi, yangi nonce bilan bir marta qayta (o'sha Idempotency-Key, qayta so'ralmaydi)",
    () async {
      final serverTime = phoneNow.add(const Duration(minutes: 7)).millisecondsSinceEpoch;
      var calls = 0;
      http.on('POST', _block, (_) {
        calls++;
        return calls == 1
            ? FakeResponse(403, errorJson(403, ApiErrorCode.stepUpInvalid, {'serverTime': serverTime}))
            : const FakeResponse(200, {'status': 'LOST'});
      });

      expect(await core.api.post(_block, stepUp: true), {'status': 'LOST'});

      final posts = http.to('POST', _block);
      expect(posts, hasLength(2));
      final first = verifyHeader(posts.first);
      final second = verifyHeader(posts.last);
      expect(second.nonce, isNot(first.nonce));
      expect(second.timestamp, serverTime);
      expect(core.clock.offset, const Duration(minutes: 7));
      expect(posts.first.header('Idempotency-Key'), posts.last.header('Idempotency-Key'));
      expect(prompt.contexts, hasLength(1));
    },
  );

  test(
    "403 STEP_UP_REQUIRED — tasdiq qayta so'raladi va bir marta qayta yuboriladi; yana rad — xato, cheksiz halqa yo'q",
    () async {
      http.on('POST', _block, (_) => FakeResponse(403, errorJson(403, ApiErrorCode.stepUpRequired)));

      await expectLater(
        core.api.post(_block, stepUp: true),
        throwsA(isA<RequestFailure>().having((f) => f.code, 'code', ApiErrorCode.stepUpRequired)),
      );

      final posts = http.to('POST', _block);
      expect(posts, hasLength(2));
      expect(prompt.contexts, hasLength(2));
      expect(posts.first.header('Idempotency-Key'), posts.last.header('Idempotency-Key'));
      expect(verifyHeader(posts.last).nonce, isNot(verifyHeader(posts.first).nonce));
    },
  );

  test(
    "401 — refresh'dan keyin o'sha X-Step-Up va o'sha Idempotency-Key bilan qayta (tasdiq qayta so'ralmaydi)",
    () async {
      var calls = 0;
      http.on('POST', _block, (_) {
        calls++;
        return calls == 1
            ? FakeResponse(401, errorJson(401, 'UNAUTHORIZED'))
            : const FakeResponse(200, {'status': 'LOST'});
      });

      expect(await core.api.post(_block, stepUp: true), {'status': 'LOST'});

      final posts = http.to('POST', _block);
      expect(posts, hasLength(2));
      expect(posts.last.header(_header), posts.first.header(_header));
      expect(posts.last.header('Idempotency-Key'), posts.first.header('Idempotency-Key'));
      expect(prompt.contexts, hasLength(1));
    },
  );

  test("qurilma kaliti imzolay olmadi — DeviceFailure, so'rov yuborilmaydi", () async {
    key.failSignWith = 'KEY_INVALIDATED';
    http.on('POST', _block, (_) => const FakeResponse(200, {}));

    await expectLater(core.api.post(_block, stepUp: true), throwsA(isA<DeviceFailure>()));
    expect(http.to('POST', _block), isEmpty);
  });

  test("bir vaqtdagi ikki sezgir so'rov — bitta tasdiq oynasi, har biri o'z nonce'i bilan", () async {
    prompt.delay = const Duration(milliseconds: 80);
    http
      ..on('POST', _block, (_) => const FakeResponse(200, {'status': 'LOST'}))
      ..on('POST', '/school/cards/card-2/block', (_) => const FakeResponse(200, {'status': 'LOST'}));

    await Future.wait([core.api.post(_block, stepUp: true), core.api.post('/school/cards/card-2/block', stepUp: true)]);

    expect(prompt.contexts, hasLength(1));
    final first = verifyHeader(http.to('POST', _block).single);
    final second = verifyHeader(
      http.to('POST', '/school/cards/card-2/block').single,
      path: '/api/school/cards/card-2/block',
    );
    expect(second.nonce, isNot(first.nonce));
  });

  test("tasdiq oynasi xato bilan yopildi — xavfsiz tomonga: bekor, so'rov yuborilmaydi", () async {
    core.api.stepUpPrompt = (_) async => throw Exception('oyna ochilmadi');
    http.on('POST', _block, (_) => const FakeResponse(200, {}));

    await expectLater(core.api.post(_block, stepUp: true), throwsA(isA<StepUpCancelledFailure>()));
    expect(http.to('POST', _block), isEmpty);
  });

  test(
    "STEP_UP_REQUIRED dan keyingi qayta so'rovda bekor qilindi — StepUpCancelledFailure, ikkinchi so'rov yo'q",
    () async {
      http.on('POST', _block, (_) {
        prompt.answer = false;
        return FakeResponse(403, errorJson(403, ApiErrorCode.stepUpRequired));
      });

      await expectLater(core.api.post(_block, stepUp: true), throwsA(isA<StepUpCancelledFailure>()));
      expect(http.to('POST', _block), hasLength(1));
    },
  );

  test("boshqa 403 (FORBIDDEN) — qayta urinish ham, soat o'zgarishi ham yo'q", () async {
    http.on('POST', _block, (_) => FakeResponse(403, errorJson(403, ApiErrorCode.forbidden, {'serverTime': 1})));

    await expectLater(core.api.post(_block, stepUp: true), throwsA(isA<RequestFailure>()));
    expect(http.to('POST', _block), hasLength(1));
    expect(core.clock.offset, Duration.zero);
  });

  test(
    "soat faqat STEP_UP_INVALID va mantiqiy serverTime bilan tuzatiladi (REQUIRED yoki buzuq qiymat — yo'q)",
    () async {
      var calls = 0;
      http.on('POST', _block, (_) {
        calls++;
        return calls == 1
            ? FakeResponse(403, errorJson(403, ApiErrorCode.stepUpInvalid, {'serverTime': 0}))
            : const FakeResponse(200, {'status': 'LOST'});
      });
      expect(await core.api.post(_block, stepUp: true), {'status': 'LOST'});
      expect(core.clock.offset, Duration.zero);

      calls = 0;
      final serverTime = phoneNow.add(const Duration(hours: 3)).millisecondsSinceEpoch;
      http.on('POST', _block, (_) {
        calls++;
        return calls == 1
            ? FakeResponse(403, errorJson(403, ApiErrorCode.stepUpRequired, {'serverTime': serverTime}))
            : const FakeResponse(200, {'status': 'LOST'});
      });
      expect(await core.api.post(_block, stepUp: true), {'status': 'LOST'});
      expect(core.clock.offset, Duration.zero);
    },
  );

  test("GET / DELETE ham imzolanadi; %-kodlangan id — dio yuboradigan yo'l bo'yicha", () async {
    const encoded = '/school/cards/a%20b/block';
    http
      ..on('DELETE', encoded, (_) => const FakeResponse(200, {'ok': true}))
      ..on('GET', '/school/leader/audit', (_) => const FakeResponse(200, {'items': <Object>[]}));

    await core.api.delete('/school/cards/a b/block', stepUp: true);
    await core.api.get('/school/leader/audit', query: {'page': '2'}, stepUp: true);

    verifyHeader(http.to('DELETE', encoded).single, method: 'DELETE', path: '/api$encoded');
    verifyHeader(http.to('GET', '/school/leader/audit').single, method: 'GET', path: '/api/school/leader/audit');
  });
}
