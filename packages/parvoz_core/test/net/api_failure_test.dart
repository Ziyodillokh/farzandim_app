import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

void main() {
  group('failureFromResponse', () {
    test('426 yoki UPDATE_REQUIRED — UpdateRequiredFailure', () {
      expect(
        failureFromResponse(426, {'code': 'UPDATE_REQUIRED', 'minVersion': '1.1.0', 'storeUrl': ''}),
        isA<UpdateRequiredFailure>()
            .having((f) => f.minVersion, 'minVersion', '1.1.0')
            .having((f) => f.storeUrl, 'storeUrl', isNull),
      );
      expect(failureFromResponse(426, null), isA<UpdateRequiredFailure>());
    });

    test("to'siq kodlari — 403 bilan BlockedFailure", () {
      for (final code in BlockedFailure.blockingCodes) {
        expect(failureFromResponse(403, {'code': code}), isA<BlockedFailure>().having((f) => f.code, 'code', code));
      }
      expect(failureFromResponse(403, {'code': ApiErrorCode.mobileNotAllowed}), isA<RequestFailure>());
    });

    test("boshqa xodim haqidagi 409 (rahbar ulanish kodi so'raganda) — to'siq emas, oddiy xato", () {
      for (final code in BlockedFailure.blockingCodes) {
        expect(
          failureFromResponse(409, {'code': code}),
          isA<RequestFailure>().having((f) => f.statusCode, 'statusCode', 409).having((f) => f.code, 'code', code),
        );
      }
    });

    test('429 — kutish vaqti tanadan yoki Retry-After sarlavhasidan', () {
      expect(
        failureFromResponse(429, {'code': 'LOCKED', 'retryAfterSeconds': 90}),
        isA<RateLimitedFailure>()
            .having((f) => f.code, 'code', 'LOCKED')
            .having((f) => f.retryAfter, 'retryAfter', const Duration(seconds: 90)),
      );
      expect(
        failureFromResponse(
          429,
          null,
          headers: {
            'retry-after': ['30'],
          },
        ),
        isA<RateLimitedFailure>()
            .having((f) => f.code, 'code', ApiErrorCode.rateLimited)
            .having((f) => f.retryAfter, 'retryAfter', const Duration(seconds: 30)),
      );
    });

    test("VALIDATION — maydon ajratiladi; maydonsiz xabar ham ishlaydi; ro'yxat — birinchisi", () {
      expect(
        failureFromResponse(400, {'code': 'VALIDATION', 'message': 'device.publicKey: errors.mobile.deviceKey'}),
        isA<ValidationFailure>()
            .having((f) => f.field, 'field', 'device.publicKey')
            .having((f) => f.message, 'message', 'errors.mobile.deviceKey'),
      );
      expect(
        failureFromResponse(400, {'code': 'VALIDATION', 'message': 'invalid'}),
        isA<ValidationFailure>().having((f) => f.field, 'field', isNull),
      );
      expect(
        failureFromResponse(400, {
          'code': 'VALIDATION',
          'message': ['name: errors.form.required', 'x'],
        }),
        isA<ValidationFailure>().having((f) => f.field, 'field', 'name'),
      );
    });

    test("qolganlari — kod, xabar va qo'shimcha maydonlar bilan RequestFailure", () {
      final failure = failureFromResponse(401, {'code': 'CLOCK_SKEW', 'message': 'off', 'serverTime': 1797000000000});
      expect(
        failure,
        isA<RequestFailure>()
            .having((f) => f.statusCode, 'status', 401)
            .having((f) => f.code, 'code', 'CLOCK_SKEW')
            .having((f) => f.body['serverTime'], 'serverTime', 1797000000000),
      );
      expect(
        failureFromResponse(502, 'Bad gateway'),
        isA<RequestFailure>().having((f) => f.isServerError, 'server', true),
      );
    });
  });
}
