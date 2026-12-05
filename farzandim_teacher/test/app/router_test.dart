import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/app/router.dart';
import 'package:farzandim_teacher/app/routes.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

void main() {
  const signedIn = AppGate(signedIn: true);
  const signedOut = AppGate(signedIn: false);

  String? redirect(AppGate gate, String location) => gateRedirect(gate, Uri.parse(location));

  test("ulanmagan — ulanish yoki zaxira kirish ekrani; boshqa joyga yo'l yo'q", () {
    expect(redirect(signedOut, AppRoutes.home), AppRoutes.connect);
    expect(redirect(signedOut, AppRoutes.blocked), AppRoutes.connect);
    expect(redirect(signedOut, AppRoutes.profile), AppRoutes.connect);
    expect(redirect(signedOut, AppRoutes.connect), isNull);
    expect(redirect(signedOut, AppRoutes.login), isNull);
  });

  test("ulangan — darvoza ekranlaridan ichkariga; ichkarida o'z joyida", () {
    expect(redirect(signedIn, AppRoutes.connect), AppRoutes.home);
    expect(redirect(signedIn, AppRoutes.login), AppRoutes.home);
    expect(redirect(signedIn, AppRoutes.blocked), AppRoutes.home);
    expect(redirect(signedIn, AppRoutes.update), AppRoutes.home);
    expect(redirect(signedIn, AppRoutes.home), isNull);
    expect(redirect(signedIn, AppRoutes.profile), isNull);
  });

  test("to'siq — faqat ulangan xodimga; ulanmagan bo'lsa ulanish ekrani ustun", () {
    expect(redirect(signedIn.withBlock(ApiErrorCode.appDisabled), AppRoutes.home), AppRoutes.blocked);
    expect(redirect(signedIn.withBlock(ApiErrorCode.appDisabled), AppRoutes.profile), AppRoutes.blocked);
    expect(redirect(signedIn.withBlock(ApiErrorCode.appDisabled), AppRoutes.blocked), isNull);
    expect(redirect(signedOut.withBlock(ApiErrorCode.appDisabled), AppRoutes.home), AppRoutes.connect);
  });

  test('majburiy yangilash hammasidan ustun', () {
    const update = UpdateRequired(minVersion: '2.0.0');
    expect(redirect(signedOut.withUpdate(update), AppRoutes.connect), AppRoutes.update);
    expect(redirect(signedIn.withBlock('X').withUpdate(update), AppRoutes.blocked), AppRoutes.update);
    expect(redirect(signedIn.withUpdate(update), AppRoutes.update), isNull);
    expect(redirect(signedOut.withUpdate(update), 'parvozustoz://activate/?code=ABCD'), AppRoutes.update);
  });

  group('QR havolasi (parvozustoz://activate?code=…)', () {
    test('ulanmagan — kod ulanish ekraniga uzatiladi', () {
      expect(redirect(signedOut, 'parvozustoz://activate/?code=ABCD-EFG-HJK'), '/connect?code=ABCD-EFG-HJK');
      expect(redirect(signedOut, '/?code=abcd-efg-hjk'), '/connect?code=abcd-efg-hjk');
    });

    test("havolaning asl shakli (yo'lsiz) va chiziqchasiz kod", () {
      expect(redirect(signedOut, 'parvozustoz://activate?code=ABCDEFGHJK'), '/connect?code=ABCDEFGHJK');
    });

    test("bo'sh yoki kod shakliga mos kelmaydigan qiymat — oddiy ulanish ekrani", () {
      expect(redirect(signedOut, 'parvozustoz://activate/?code='), AppRoutes.connect);
      expect(redirect(signedOut, 'parvozustoz://activate/'), AppRoutes.connect);
      expect(redirect(signedOut, 'parvozustoz://activate?code=ABC'), AppRoutes.connect);
      expect(redirect(signedOut, 'parvozustoz://activate?code=${'A' * 40}'), AppRoutes.connect);
      expect(redirect(signedOut, 'parvozustoz://activate?code=%3Cb%3EABCDEFGH%3C%2Fb%3E'), AppRoutes.connect);
      expect(redirect(signedOut, 'parvozustoz://activate?code=ABCD%20EFG%20HJK'), AppRoutes.connect);
    });

    test("ulangan xodimga havola ta'sir qilmaydi — boshqa hisobga jimgina ulanmaydi", () {
      expect(redirect(signedIn, 'parvozustoz://activate/?code=ABCD'), isNull);
      expect(redirect(signedIn, '/connect?code=ABCD'), AppRoutes.home);
    });
  });
}
