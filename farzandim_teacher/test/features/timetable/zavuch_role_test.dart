// «Zavuch» (`ACADEMIC_DEPUTY`) ilovada: rahbariyat qatorida (filtr, qobiq), rol nomi hamma joyda bir xil («Zavuch»,
// «Administrator»), direktorga xos amallar — faqat direktorga.

import 'package:farzandim_teacher/features/leader/domain/leader_audit.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_staff.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/staff_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/staff_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage_texts.dart';
import 'package:farzandim_teacher/features/profile/presentation/profile_texts.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import '../leader/manage_support.dart';
import '../leader/support.dart';
import 'timetable_support.dart';

StaffListItem _item(String id, String role) =>
    StaffListItem.fromJson(staffItemJson(id, 'Xodim $id', role: role, position: '', classNames: const []));

void main() {
  test("rol nomlari: «Zavuch», «Administrator»; noma'lum rol — umumiy nom", () {
    expect(StaffRole.academicDeputy, 'ACADEMIC_DEPUTY');
    expect(roleLabel('ACADEMIC_DEPUTY'), 'Zavuch');
    expect(roleLabel('ADMIN'), 'Administrator');
    expect(roleLabel('DIRECTOR'), 'Direktor');
    expect(roleLabel('SOMETHING_NEW'), 'Xodim');
    expect(staffRoleLabel('ACADEMIC_DEPUTY'), 'Zavuch');
    expect(staffRoleLabel('ADMIN'), 'Administrator');
    expect(staffRoleLabel('SOMETHING_NEW'), "O'qituvchi");
  });

  test('zavuch — rahbariyat: «Rahbariyat» filtri, profil sarlavhasi, audit yozuvi', () {
    expect(StaffRole.isLeader('ACADEMIC_DEPUTY'), isTrue);
    expect(StaffRole.isLeader('TEACHER'), isFalse);
    expect(staffMatches(_item('z', 'ACADEMIC_DEPUTY'), StaffFilter.leaders), isTrue);
    expect(staffMatches(_item('t', 'TEACHER'), StaffFilter.leaders), isFalse);
    expect(
      StaffRole.suspendable,
      isNot(contains('ACADEMIC_DEPUTY')),
      reason: "rahbarni telefondan to'xtatib bo'lmaydi",
    );

    const me = StaffMe(
      staffId: 'z1',
      fullName: 'Yusupova Kamola',
      role: 'ACADEMIC_DEPUTY',
      schoolName: '24-maktab',
      schoolCode: 'MK24',
      permissions: {'timetable.manage'},
      shells: {AppShell.leader, AppShell.teacher},
    );
    expect(profileSubtitle(me), 'Zavuch · 24-maktab');

    final entry = AuditEntry(
      id: 'a1',
      at: DateTime.utc(2026, 12, 9, 5),
      actorName: 'Zavuch',
      module: 'CLASSES',
      summary: 'Jadval',
      channel: AuditChannel.mobile,
    );
    expect(auditActorText(entry), 'Zavuch', reason: 'rol yozuvi qisqartirilmaydi');
  });

  testWidgets("zavuch xodimlar ro'yxatida «Zavuch» deb ko'rinadi; direktor varag'ida kod tugmasi yo'q", (tester) async {
    final server = timetableServer(permissions: [...zavuchPermissions, 'staff.appAccess'])
      ..on(
        'GET',
        staffListPath,
        () => (
          status: 200,
          body: staffListJson(
            items: [
              staffItemJson('st-dir', 'Karimova Dilnoza', role: 'DIRECTOR', position: '', classNames: const []),
              staffItemJson('st-z', 'Yusupova Kamola', role: 'ACADEMIC_DEPUTY', position: '', classNames: const []),
              staffItemJson('st-adm', 'Raximov Jasur', role: 'ADMIN', position: '', classNames: const []),
            ],
          ),
        ),
      )
      ..on(
        'GET',
        staffCardPath('st-dir'),
        () => (status: 200, body: staffCardJson(id: 'st-dir', name: 'Karimova Dilnoza', role: 'DIRECTOR')),
      );
    await openManage(tester, server);
    await tapKey(tester, 'manage.tile.staff');

    expect(find.text('Zavuch'), findsOneWidget);
    expect(find.text('Administrator'), findsOneWidget);
    await tapKey(tester, 'staff.filter.leaders');
    for (final id in ['st-dir', 'st-z', 'st-adm']) {
      expect(find.byKey(Key('staff.row.$id'), skipOffstage: false), findsOneWidget, reason: id);
    }

    await tapKey(tester, 'staff.row.st-dir');
    expect(find.byKey(const Key('staffCard.header')), findsOneWidget);
    expect(find.byKey(const Key('staffCard.code')), findsNothing, reason: "direktorga kodni faqat o'zi oladi");
    expect(find.byKey(const Key('staffCard.revoke')), findsNothing);
  });

  testWidgets("«Maktab» tez amallarida «Jadval» — joy bo'lsa (zavuch), direktorda to'rtta amal o'zgarmaydi", (
    tester,
  ) async {
    await pumpLeaderApp(tester, timetableServer());
    expect(find.byKey(const Key('school.quick.timetable')), findsOneWidget);
    await tapKey(tester, 'school.quick.timetable');
    expect(find.byKey(const Key('timetableClasses')), findsOneWidget);
  });

  testWidgets("direktor: tez amallar to'rtta, «Jadval» qo'shilmaydi", (tester) async {
    await pumpLeaderApp(
      tester,
      timetableServer(role: 'DIRECTOR', permissions: [...leaderPermissions('DIRECTOR'), 'timetable.manage']),
    );
    expect(find.byKey(const Key('school.quick.timetable')), findsNothing);
    expect(find.byKey(const Key('school.quick.search')), findsOneWidget);
  });
}
