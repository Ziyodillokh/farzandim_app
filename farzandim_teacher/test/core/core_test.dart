import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/core/platform/app_identity.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

void main() {
  group('ilova versiyasi — server qabul qiladigan shakl', () {
    test('versiya va build raqami', () {
      expect(appVersionFrom('1.0.3', '27'), '1.0.3+27');
      expect(appVersionFrom('1.0.3', ''), '1.0.3');
    });

    test("qo'shimchalar olib tashlanadi, yaroqsiz build tashlab yuboriladi", () {
      expect(appVersionFrom('1.0.3-dev', '27'), '1.0.3+27');
      expect(appVersionFrom('1.0.3', '27a'), '1.0.3');
      expect(appVersionFrom('dev', '1'), '0.0.0+1');
    });
  });

  test('Android qurilma nomi: ishlab chiqaruvchi bosh harf bilan, takrorlanmaydi', () {
    expect(androidDeviceName('xiaomi', 'Redmi Note 12'), 'Xiaomi Redmi Note 12');
    expect(androidDeviceName('samsung', 'Samsung Galaxy A14'), 'Samsung Galaxy A14');
    expect(androidDeviceName('', 'Pixel 8'), 'Pixel 8');
  });

  group('xato matnlari', () {
    test('kod xatolari — rahbardan yangi kod', () {
      expect(
        failureText(const RequestFailure(statusCode: 401, code: ApiErrorCode.activationLocked)),
        contains('yangi kod'),
      );
      expect(failureText(const RequestFailure(statusCode: 500)), contains('Qayta urinib'));
    });

    test('limit — daqiqa bilan; tarmoq; qurilma', () {
      expect(
        failureText(const RateLimitedFailure(code: 'LOCKED', retryAfter: Duration(seconds: 90))),
        contains('2 daqiqadan'),
      );
      expect(failureText(const NetworkFailure()), contains('Internet'));
      expect(failureText(const DeviceFailure('TIMEOUT')), contains('chipi'));
    });

    test('qayta tasdiq (U62) va rahbar rejimi (U52)', () {
      expect(failureText(const StepUpCancelledFailure()), contains('tasdiqlanmadi'));
      expect(failureText(const RequestFailure(statusCode: 403, code: ApiErrorCode.stepUpInvalid)), contains('PIN'));
      final leaderOnly = failureText(const RequestFailure(statusCode: 403, code: ApiErrorCode.mobileLeaderOnly));
      expect(leaderOnly, contains('ulanish kodi'));
      expect(leaderOnly, isNot(contains('2FA')));
      expect(
        failureText(const RequestFailure(statusCode: 403, code: ApiErrorCode.leaderCodeOnly)),
        contains('«Ilovaga ulash»'),
      );
      expect(
        failureText(const RequestFailure(statusCode: 403, code: ApiErrorCode.directorCodeSelfOnly)),
        contains("direktorning o'zi"),
      );
    });

    test("har bir to'siq kodi uchun alohida matn", () {
      final texts = BlockedFailure.blockingCodes.map(blockText).toSet();
      expect(texts, hasLength(BlockedFailure.blockingCodes.length));
    });

    test("o'zi chiqqan yoki sessiya yo'q — izoh yo'q; qolganlari — izoh bilan", () {
      expect(endReasonText(SessionEndReason.signedOut), isNull);
      expect(endReasonText(SessionEndReason.notSignedIn), isNull);
      for (final reason in [
        SessionEndReason.revoked,
        SessionEndReason.expired,
        SessionEndReason.deviceMismatch,
        SessionEndReason.remoteWipe,
        SessionEndReason.accountDeleted,
      ]) {
        expect(endReasonText(reason), isNotNull, reason: reason.name);
      }
    });
  });
}
