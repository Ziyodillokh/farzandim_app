// `/auth/me` modeli: telefonda `shells` (TZ U52) — ilova qaysi qobiqni ochishini shu hal qiladi.

import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../support/fakes.dart';

Map<String, Object?> _me({List<Object?>? shells, List<String> permissions = const ['dashboard.view']}) => {
  'staff': {'id': 'stf-1', 'fullName': 'Karimov Akmal', 'role': 'DIRECTOR', 'position': 'Direktor'},
  'school': {'id': 'sch-1', 'code': 'tekshiruv', 'name': 'Tekshiruv maktabi', 'shortName': 'Tekshiruv'},
  'scope': 'OWN_CLASS',
  'classIds': <String>[],
  'permissions': permissions,
  'mustChangePassword': false,
  'totpEnabled': true,
  'shells': ?shells,
};

void main() {
  test("rahbar va o'qituvchi qobiqlari; noma'lum qobiq e'tiborsiz (yangi server, eski ilova)", () {
    final me = StaffMe.fromJson(
      _me(shells: ['TEACHER', 'LEADER', 'FUTURE'], permissions: ['dashboard.view', 'staff.manage']),
    );
    expect(me.shells, {AppShell.teacher, AppShell.leader});
    expect(me.isLeader, isTrue);
    expect(me.staffId, 'stf-1');
    expect(me.fullName, 'Karimov Akmal');
    expect(me.role, 'DIRECTOR');
    expect(me.schoolName, 'Tekshiruv maktabi');
    expect(me.can('staff.manage'), isTrue);
    expect(me.can('payments.manage'), isFalse);
    expect(me.totpEnabled, isTrue);
  });

  test("`shells` yo'q (veb sessiya) — bo'sh; buzuq javob — ProtocolFailure", () {
    expect(StaffMe.fromJson(_me()).shells, isEmpty);
    expect(StaffMe.fromJson(_me()).isLeader, isFalse);
    expect(() => StaffMe.fromJson(const {'scope': 'OWN_CLASS'}), throwsA(isA<ProtocolFailure>()));
  });

  test("activate: rahbar uchun 6 xonali `totp` (401 TOTP_REQUIRED dan keyin) so'rovga qo'shiladi", () async {
    final http = FakeHttp();
    final core = buildCore(http: http);
    http.on('POST', '/school/auth/mobile/activate', (_) => FakeResponse(200, grantJson()));

    await core.session.activate('ABCD-EFG-HJK', totp: ' 123456 ');

    final body = http.to('POST', '/school/auth/mobile/activate').single.json;
    expect(body['totp'], '123456');
    expect(body['code'], 'ABCD-EFG-HJK');
  });

  test('activate: totp berilmasa maydon yuborilmaydi', () async {
    final http = FakeHttp();
    final core = buildCore(http: http);
    http.on('POST', '/school/auth/mobile/activate', (_) => FakeResponse(200, grantJson()));

    await core.session.activate('ABCD-EFG-HJK');

    expect(http.to('POST', '/school/auth/mobile/activate').single.json.containsKey('totp'), isFalse);
  });

  test('rahbar rejimi va qayta tasdiq xato kodlari', () {
    expect(ApiErrorCode.mobileLeaderOnly, 'MOBILE_LEADER_ONLY');
    expect(ApiErrorCode.stepUpRequired, 'STEP_UP_REQUIRED');
    expect(ApiErrorCode.stepUpInvalid, 'STEP_UP_INVALID');
    final failure = failureFromResponse(403, errorJson(403, ApiErrorCode.mobileLeaderOnly));
    expect(failure, isA<RequestFailure>().having((f) => f.code, 'code', 'MOBILE_LEADER_ONLY'));
  });
}
