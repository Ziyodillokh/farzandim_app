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
  });

  test("`shells` yo'q (veb sessiya) — bo'sh; buzuq javob — ProtocolFailure", () {
    expect(StaffMe.fromJson(_me()).shells, isEmpty);
    expect(StaffMe.fromJson(_me()).isLeader, isFalse);
    expect(() => StaffMe.fromJson(const {'scope': 'OWN_CLASS'}), throwsA(isA<ProtocolFailure>()));
  });

  test("activate: faqat kod va qurilma yuboriladi — ilovada 2FA yo'q (rahbar ham kod bilan ulanadi)", () async {
    final http = FakeHttp();
    final core = buildCore(http: http);
    http.on('POST', '/school/auth/mobile/activate', (_) => FakeResponse(200, grantJson()));

    await core.session.activate(' ABCD-EFG-HJK ');

    final body = http.to('POST', '/school/auth/mobile/activate').single.json;
    expect(body.keys, unorderedEquals(['code', 'device']));
    expect(body['code'], 'ABCD-EFG-HJK');
  });

  test('zaxira kirish: maktab kodi, login va parol — boshqa maydon yuborilmaydi', () {
    const credentials = LoginCredentials(school: ' tekshiruv ', username: ' akmal ', password: ' p ');
    expect(credentials.toJson(), {'school': 'tekshiruv', 'username': 'akmal', 'password': ' p '});
  });

  test('rahbar rejimi, kod bilan ulanish va qayta tasdiq xato kodlari', () {
    expect(ApiErrorCode.leaderCodeOnly, 'LEADER_CODE_ONLY');
    expect(ApiErrorCode.directorCodeSelfOnly, 'DIRECTOR_CODE_SELF_ONLY');
    expect(ApiErrorCode.mobileLeaderOnly, 'MOBILE_LEADER_ONLY');
    expect(ApiErrorCode.stepUpRequired, 'STEP_UP_REQUIRED');
    expect(ApiErrorCode.stepUpInvalid, 'STEP_UP_INVALID');
    final failure = failureFromResponse(403, errorJson(403, ApiErrorCode.mobileLeaderOnly));
    expect(failure, isA<RequestFailure>().having((f) => f.code, 'code', 'MOBILE_LEADER_ONLY'));
  });
}
