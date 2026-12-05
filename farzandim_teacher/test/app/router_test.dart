import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/app/router.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

void main() {
  const signedIn = AppGate(signedIn: true);
  const signedOut = AppGate(signedIn: false);

  test('ulanmagan — ulanish ekrani; u yerdan hech qayerga', () {
    expect(gateRedirect(signedOut, AppRoutes.home), AppRoutes.connect);
    expect(gateRedirect(signedOut, AppRoutes.blocked), AppRoutes.connect);
    expect(gateRedirect(signedOut, AppRoutes.connect), isNull);
  });

  test("ulangan — darvoza ekranlaridan ichkariga; ichkarida o'z joyida", () {
    expect(gateRedirect(signedIn, AppRoutes.connect), AppRoutes.home);
    expect(gateRedirect(signedIn, AppRoutes.blocked), AppRoutes.home);
    expect(gateRedirect(signedIn, AppRoutes.update), AppRoutes.home);
    expect(gateRedirect(signedIn, AppRoutes.home), isNull);
  });

  test("to'siq — faqat ulangan xodimga; ulanmagan bo'lsa ulanish ekrani ustun", () {
    expect(gateRedirect(signedIn.withBlock(ApiErrorCode.appDisabled), AppRoutes.home), AppRoutes.blocked);
    expect(gateRedirect(signedIn.withBlock(ApiErrorCode.appDisabled), AppRoutes.blocked), isNull);
    expect(gateRedirect(signedOut.withBlock(ApiErrorCode.appDisabled), AppRoutes.home), AppRoutes.connect);
  });

  test('majburiy yangilash hammasidan ustun', () {
    const update = UpdateRequired(minVersion: '2.0.0');
    expect(gateRedirect(signedOut.withUpdate(update), AppRoutes.connect), AppRoutes.update);
    expect(gateRedirect(signedIn.withBlock('X').withUpdate(update), AppRoutes.blocked), AppRoutes.update);
    expect(gateRedirect(signedIn.withUpdate(update), AppRoutes.update), isNull);
  });
}
