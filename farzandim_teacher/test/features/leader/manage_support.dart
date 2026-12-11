// «Boshqaruv» testlari uchun (D10–D18): rahbar ruxsatlari, server javob namunalari (backend shakli bo'yicha —
// `school-mode.service.ts` overview, `leader-staff.service.ts`, `activation.service.ts`, `leader-students.controller.ts`,
// `leader-views.ts`, `leader-reports.service.ts`, `verifications.service.ts`), soxta server va ekranni ochish.

import 'dart:io';

import 'package:farzandim_teacher/core/export/file_sharer.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/presentation/school_page.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_confirm_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import '../../support/fake_core.dart';
import '../attendance/support.dart';
import 'support.dart';

// ─── School Mode, xodimlar, o'quvchi kartasi (D10–D15) ────────────────

const overviewPath = '/school/school-mode/overview';
const emergencyOnPath = '/school/school-mode/emergency';
const emergencyOffPath = '/school/school-mode/emergency/off';
const staffListPath = '/school/leader/staff';

String staffCardPath(String id) => '/school/leader/staff/$id';
String suspendPath(String id) => '/school/leader/staff/$id/suspend';
String resumePath(String id) => '/school/leader/staff/$id/resume';
String appCodePath(String id) => '/school/staff/$id/app-code';
String revokePath(String id) => '/school/staff/$id/mobile-revoke';
String studentPath(String id) => '/school/leader/students/$id';
String blockPath(String cardId) => '/school/cards/$cardId/block';
const studentsSummaryPath = '/school/leader/students/summary';
const exceptionsPath = '/school/school-mode/exceptions';
String revokeExceptionPath(String id) => '$exceptionsPath/$id/revoke';
const remindersPath = '/school/leader/reminders';

const keyHeader = 'Idempotency-Key';

/// Server `MOBILE_LEADER_PERMISSIONS` (`school/auth/leader.ts`).
const leaderCommonPermissions = [
  'dashboard.view',
  'classes.view',
  'students.view',
  'students.manage',
  'attendance.view',
  'attendance.history',
  'messages.view',
  'inbox.parents',
  'messages.sendSchool',
  'messages.sendClass',
  'schoolMode.view',
  'schoolMode.exception',
  'schoolMode.emergency',
  'reminders.manage',
  'staff.view',
  'staff.appAccess',
  'payments.view',
  'reports.view',
  'audit.view',
];

List<String> leaderPermissions(String role) => [
  ...leaderCommonPermissions,
  if (role == 'DIRECTOR') ...['staff.manage', 'payments.manage'],
  if (role == 'ADMIN') ...['attendance.mark', 'attendance.correct', 'attendance.earlyExit'],
];

/// `/auth/me`: rahbar sessiyasi, rolga mos ruxsatlar.
Map<String, Object?> manageMe({
  String role = 'DIRECTOR',
  String name = 'Karimova Dilnoza',
  List<String>? permissions,
}) => {
  ...leaderMe(['LEADER'], name: name, role: role),
  'permissions': permissions ?? leaderPermissions(role),
};

Map<String, Object?> emergencyJson({bool active = false, String reason = 'Evakuatsiya'}) => {
  'active': active,
  'scope': active ? 'SCHOOL' : null,
  'classIds': <String>[],
  'reason': active ? reason : null,
  'byStaffId': active ? 'staff-1' : null,
  'at': active ? '2026-12-09T05:13:00.000Z' : null,
  'until': active ? '2026-12-09T19:00:00.000Z' : null,
  'byName': active ? 'Karimova Dilnoza' : null,
  'classNames': <String>[],
};

Map<String, Object?> modeClassJson(String id, String name, {String? homeroom}) => {
  'classId': id,
  'className': name,
  'grade': int.parse(name.split('-').first),
  'shiftId': 'sh1',
  'shiftName': '1-smena',
  'homeroomName': homeroom,
  'state': 'RESTRICTED',
  'devices': {'APPLIED': 20, 'NO_PERMISSION': 1, 'NO_PHONE': 4, 'OFFLINE': 2, 'total': 27},
  'os': {'ANDROID': 23, 'IOS': 0},
  'appliedRate': 87,
  'activeExceptions': 0,
};

/// 3-dars, 618 telefonda cheklov, 2 istisno; sinflar ([classes] berilmasa): 6-B rahbari bor, 7-A va 8-A bo'sh.
Map<String, Object?> overviewJson({
  bool policyEnabled = true,
  bool emergency = false,
  String phase = 'LESSON',
  Map<String, Object?>? holiday,
  List<Map<String, Object?>>? classes,
}) => {
  'now': '2026-12-09T05:13:00.000Z',
  'today': '2026-12-09',
  'policyEnabled': policyEnabled,
  'holiday': holiday,
  'emergency': emergencyJson(active: emergency),
  'shifts': [
    {
      'id': 'sh1',
      'name': '1-smena',
      'start': '08:00',
      'end': '13:30',
      'phase': {
        'kind': phase,
        if (phase == 'LESSON') 'periodNo': 3,
        if (phase == 'LESSON') 'startsAt': '10:20',
        if (phase == 'LESSON') 'endsAt': '11:05',
        if (phase == 'BEFORE') 'startsAt': '08:00',
      },
      'classCount': 24,
      'restrictedClasses': phase == 'LESSON' ? 24 : 0,
    },
  ],
  'totals': {
    'classes': 24,
    'restrictedClasses': phase == 'LESSON' ? 24 : 0,
    'devices': {'APPLIED': 618, 'NO_PERMISSION': 12, 'NO_PHONE': 18, 'OFFLINE': 0, 'total': 648},
    'os': {'ANDROID': 600, 'IOS': 30},
    'appliedRate': 95,
    'activeExceptions': 2,
  },
  'classes':
      classes ??
      [
        modeClassJson('c-6b', '6-B', homeroom: 'Tosheva Malika'),
        modeClassJson('c-7a', '7-A'),
        modeClassJson('c-8a', '8-A'),
      ],
};

Map<String, Object?> staffItemJson(
  String id,
  String name, {
  String role = 'TEACHER',
  String position = "Matematika o'qituvchisi",
  bool active = true,
  bool appConnected = true,
  List<String> classNames = const ['7-A'],
}) => {
  'id': id,
  'fullName': name,
  'position': position,
  'role': role,
  'active': active,
  'appConnected': appConnected,
  'classNames': classNames,
};

/// 5 xodim: direktor, admin, sinf rahbari, ulanmagan o'qituvchi, to'xtatilgan navbatchi. Bugun ilovani ochgan —
/// [inAppToday] (sukut — ulanganlar soni).
Map<String, Object?> staffListJson({List<Map<String, Object?>>? items, int? inAppToday}) {
  final rows =
      items ??
      [
        staffItemJson('st-dir', 'Karimova Dilnoza', role: 'DIRECTOR', position: 'Direktor', classNames: const []),
        staffItemJson('st-adm', 'Raximov Jasur', role: 'ADMIN', position: "O'rinbosar", classNames: const []),
        staffItemJson('st-hr', 'Tosheva Malika', role: 'HOMEROOM', position: 'Sinf rahbari', classNames: const ['6-B']),
        staffItemJson('st-new', 'Ergasheva Lola', position: "Ingliz tili o'qituvchisi", appConnected: false),
        staffItemJson(
          'st-duty',
          'Xolmatov Bobur',
          role: 'DUTY',
          position: 'Navbatchi',
          active: false,
          appConnected: false,
          classNames: const [],
        ),
      ];
  final connected = rows.where((row) => row['appConnected'] == true).length;
  return {
    'items': rows,
    'summary': {
      'total': rows.length,
      'connected': connected,
      'notConnected': rows.length - connected,
      'inAppToday': inAppToday ?? connected,
    },
  };
}

/// Sinf rahbari (6-B) va 6-B, 7-A da matematika. Javobga faollik soni qo'shilgan — ilova uni ko'rsatmasligi kerak.
Map<String, Object?> staffCardJson({
  String id = 'st-hr',
  String name = 'Tosheva Malika',
  String role = 'HOMEROOM',
  bool active = true,
  bool appConnected = true,
  Map<String, Object?>? suspension,
}) => {
  'id': id,
  'fullName': name,
  'position': 'Sinf rahbari',
  'role': role,
  'active': active,
  'appConnected': appConnected,
  'suspension': suspension,
  'homeroomClasses': [
    {'id': 'c-6b', 'name': '6-B'},
  ],
  'teaching': [
    {'classId': 'c-6b', 'className': '6-B', 'subject': 'MATH'},
    {'classId': 'c-7a', 'className': '7-A', 'subject': 'MATH'},
  ],
  // «Ustoz kafolati»: server qaytarsa ham ilova ko'rsatmaydi.
  'weekly': {'rollcallOnTime': 15, 'rollcallTotal': 15, 'homework': 6, 'replyMinutes': 14},
};

Map<String, Object?> activationJson({String kind = 'FIRST', String code = 'ABCD-EFG-HJK'}) => {
  'code': code,
  'qrPayload': 'parvozustoz://activate?code=$code',
  'kind': kind,
  'expiresAt': '2026-12-12T05:13:00.000Z',
  'staff': {'id': 'st-new', 'fullName': 'Ergasheva Lola'},
  'school': {'name': '24-maktab', 'code': 'MK24'},
};

Map<String, Object?> cardJson(String id, String number, {String status = 'ACTIVE', String? reason}) => {
  'id': id,
  'number': number,
  'status': status,
  'blockedAt': status == 'ACTIVE' ? null : '2026-12-03T05:00:00.000Z',
  'blockedReason': reason,
};

/// `entryToday`: `{time, method}` yoki `null` (bugun kirmagan).
Map<String, Object?> entryJson(String time, {String method = 'CARD'}) => {'time': time, 'method': method};

/// 6-B, P-0912; ona ilovada ([guardianInApp]), bugun 08:41 da karta bilan kirgan ([entry]).
Map<String, Object?> leaderStudentJson({
  List<Map<String, Object?>>? cards,
  bool guardianInApp = true,
  Map<String, Object?>? entry = const {'time': '08:41', 'method': 'CARD'},
}) => {
  'id': 's1',
  'fullName': 'Aliyev Ali',
  'classId': 'c-6b',
  'className': '6-B',
  'studentCode': 'P-0912',
  'entryToday': entry,
  'cards': cards ?? [cardJson('card-1', '0024001912')],
  'guardians': [
    {
      'id': 'g1',
      'fullName': 'Aliyeva Dilnoza',
      'relation': 'MOTHER',
      'phone': '+998901234567',
      'inApp': guardianInApp,
    },
  ],
};

Map<String, Object?> studentsSummaryJson({int total = 648, int withoutCard = 5}) => {
  'total': total,
  'withoutCard': withoutCard,
};

/// Faol istisno: Aliyev Ali (6-B), 14:30 gacha, sinf rahbari bergan.
Map<String, Object?> exceptionJson(
  String id, {
  String student = 'Aliyev Ali',
  String className = '6-B',
  String until = '2026-12-09T09:30:00.000Z',
  String reason = 'Shifokor qabuli',
  String? byName = 'Tosheva Malika',
}) => {
  'id': id,
  'studentId': 's-$id',
  'studentName': student,
  'classId': 'c-6b',
  'className': className,
  'from': '2026-12-09T05:00:00.000Z',
  'until': until,
  'reason': reason,
  'byStaffId': 'st-hr',
  'byName': byName,
  'status': 'ACTIVE',
};

/// Ikki faol istisno (overview `activeExceptions: 2` bilan mos).
Map<String, Object?> exceptionsJson([List<Map<String, Object?>>? items]) => {
  'items':
      items ??
      [
        exceptionJson('ex-1'),
        exceptionJson('ex-2', student: 'Boboyeva Malika', className: '7-A', reason: 'Oilaviy sabab', byName: '—'),
      ],
};

Map<String, Object?> reminderJson(
  String id, {
  String kind = 'MEETING',
  String title = 'Ota-onalar majlisi',
  String body = 'Majlis 18:00 da, faollar zalida',
  String nextAt = '2026-12-10T09:00:00',
  String repeat = 'NONE',
  String audienceKind = 'SCHOOL',
  List<String> audienceNames = const [],
  int recipients = 412,
}) => {
  'id': id,
  'kind': kind,
  'title': title,
  'body': body,
  'nextAt': nextAt,
  'repeat': repeat,
  'audienceKind': audienceKind,
  'audienceNames': audienceNames,
  'recipients': recipients,
};

/// Uchta faol eslatma.
Map<String, Object?> remindersJson([List<Map<String, Object?>>? items]) => pageJson(
  items ??
      [
        reminderJson('r1'),
        reminderJson(
          'r2',
          kind: 'EXAM',
          title: 'Chorak nazorati',
          repeat: 'WEEKLY',
          audienceKind: 'CLASSES',
          audienceNames: const ['9-A', '9-B'],
          recipients: 54,
        ),
        reminderJson('r3', kind: 'HOLIDAY', title: "Qishki ta'til", nextAt: '2026-12-25T09:00:00'),
      ],
  limit: 100,
);

/// Direktor (yoki [role]) — «Boshqaruv» uchun hamma javob tayyor.
RecordingServer manageServer({String role = 'DIRECTOR', bool emergency = false}) => leaderServer()
  ..on('GET', mePath, () => (status: 200, body: manageMe(role: role)))
  ..on('GET', overviewPath, () => (status: 200, body: overviewJson(emergency: emergency)))
  ..on('GET', staffListPath, () => (status: 200, body: staffListJson()))
  ..on('GET', staffCardPath('st-hr'), () => (status: 200, body: staffCardJson()))
  ..on('GET', studentPath('s1'), () => (status: 200, body: leaderStudentJson()))
  ..on('GET', studentsSummaryPath, () => (status: 200, body: studentsSummaryJson()))
  ..on('GET', paymentsSummaryPath, () => (status: 200, body: paymentSummaryJson()))
  ..on('GET', remindersPath, () => (status: 200, body: remindersJson()))
  ..on('GET', exceptionsPath, () => (status: 200, body: exceptionsJson()));

/// PIN / barmoq izi oynasi.
final Finder pinPrompt = find.byType(PinConfirmPage, skipOffstage: false);

/// Navbatdagi javoblar (oxirgisi takrorlanadi); `null` — tarmoq uzildi (so'rov yetdi, javob yo'qoldi).
void replySequence(RecordingServer server, String method, String path, List<Reply? Function()> replies) {
  var index = 0;
  server.on(method, path, () {
    final reply = replies[index < replies.length ? index : replies.length - 1]();
    index++;
    if (reply == null) throw const SocketException('Connection reset by peer');
    return reply;
  });
}

/// [path] ga ketgan POST lar kaliti, tartib bilan.
List<String?> postKeys(RecordingServer server, String path) => [
  for (final request in server.requests)
    if (request.method == 'POST' && request.uri.path == '/api$path') request.headers[keyHeader] as String?,
];

// ─── To'lovlar, hisobotlar, audit (D16–D18) ───────────────────────────

const paymentsSummaryPath = '/school/leader/payments/summary';
const paymentsPath = '/school/leader/payments';
const verificationsPath = '/school/leader/payments/verifications';
const reportsPath = '/school/leader/reports';
const auditPath = '/school/leader/audit';

String verificationPath(String id, String action) => '$verificationsPath/$id/$action';

/// `{ items, pagination }` (+ cheklarda `counts`).
Map<String, Object?> pageJson(
  List<Map<String, Object?>> items, {
  int page = 1,
  int totalPages = 1,
  int limit = 20,
  Map<String, Object?>? counts,
}) => {
  'items': items,
  'pagination': {'page': page, 'limit': limit, 'total': items.length, 'totalPages': totalPages},
  'counts': ?counts,
};

Map<String, Object?> paymentSummaryJson({int open = 2, int families = 42, int overdue = 3}) => {
  'families': families,
  'dueSoon': 5,
  'overdue': overdue,
  'prepaid': 7,
  'paused': 1,
  'dueSoonDays': 7,
  'openVerifications': open,
  'nearestDate': '2026-12-15',
};

Map<String, Object?> verificationJson(
  String id, {
  String status = 'OPEN',
  String guardian = 'Aliyeva Dilnoza',
  String message = "To'ladim, tekshiring",
  bool hasReceipt = true,
  String? answer,
}) => {
  'id': id,
  'guardianName': guardian,
  'children': [
    {'name': 'Aliyev Ali', 'className': '6-B'},
  ],
  'message': message,
  'createdAt': '2026-12-09T03:00:00.000Z',
  'status': status,
  'answer': answer,
  'answeredByName': answer == null ? null : 'Karimova Dilnoza',
  'answeredAt': answer == null ? null : '2026-12-09T03:20:00.000Z',
  'hasReceipt': hasReceipt,
  'payment': {'nextDate': '2026-12-15', 'prepaidMonths': 0, 'paused': false},
};

Map<String, Object?> familyJson(String id, {String guardian = 'Boboyev Anvar', bool overdue = false}) => {
  'id': id,
  'guardianName': guardian,
  'children': [
    {'name': 'Boboyeva Malika', 'className': '7-A'},
  ],
  'nextDate': '2026-12-20',
  'prepaidMonths': 0,
  'paused': false,
  'dueSoon': false,
  'overdue': overdue,
  'openVerifications': 0,
};

/// Hafta: 4 kun, ikkita e'tibor talab sinf, kayfiyat [care] (sukut — 412 javob, 74 / 100). [trend] — oldingi davrga
/// nisbatan (`attendanceTrend`; sukut — yo'q, eski server kabi).
Map<String, Object?> reportJson({
  String period = 'WEEK',
  Map<String, Object?>? care,
  List<Map<String, Object?>>? attention,
  List<Map<String, Object?>>? byWeekday,
  Map<String, Object?>? trend,
}) => {
  'period': period,
  'attendanceTrend': ?trend,
  'first': '2026-12-07',
  'last': '2026-12-13',
  'until': '2026-12-08',
  'schoolDays': 2,
  'generatedAt': generatedAt,
  'attendance': {
    'rate': 94,
    'late': 12,
    'absent': 30,
    'excused': 8,
    'byClass': <Object?>[],
    'byWeekday':
        byWeekday ??
        [
          {'weekday': 1, 'rate': 94},
          {'weekday': 2, 'rate': 95},
          {'weekday': 3, 'rate': 87},
          {'weekday': 4, 'rate': 95},
        ],
  },
  'care': care ?? careJson(),
  'attentionClasses':
      attention ??
      [
        {
          'classId': 'c-9a',
          'className': '9-A',
          'attendanceRate': 86,
          'parentLinkRate': 40,
          'reasons': ['LOW_ATTENDANCE', 'LOW_PARENT_LINK'],
        },
        {
          'classId': 'c-5v',
          'className': '5-V',
          'attendanceRate': 88,
          'parentLinkRate': null,
          'reasons': ['LOW_ATTENDANCE'],
        },
      ],
};

/// `attendanceTrend` (backend `leader-mobile/leader-report-trend.ts`): [previous] `null` — oldingi davr yo'q; [delta]
/// `null` — solishtirilmaydi.
Map<String, Object?> trendJson({
  double rate = 94.3,
  double? previousRate = 93.1,
  double? delta = 1.2,
  bool previous = true,
}) => {
  'rate': rate,
  'previous': previous ? {'period': 'WEEK', 'first': '2026-11-30', 'last': '2026-12-06', 'rate': previousRate} : null,
  'delta': delta,
};

Map<String, Object?> careJson({
  int surveys = 1,
  int? respondents = 412,
  int? participation = 63,
  int? wellbeing = 74,
}) => {
  'surveys': surveys,
  'invited': respondents == null ? null : 650,
  'respondents': respondents,
  'participation': participation,
  'wellbeing': wellbeing,
};

/// Kam javob: server sonlarni yashiradi.
Map<String, Object?> fewAnswersCareJson() => {
  'surveys': 1,
  'invited': null,
  'respondents': null,
  'participation': null,
  'wellbeing': null,
};

Map<String, Object?> auditEntryJson(
  String id, {
  required DateTime at,
  String actor = 'Raximov Jasur',
  String module = 'ATTENDANCE',
  String summary = '6-B davomati tuzatildi',
  String? channel = 'MOBILE',
}) => {
  'id': id,
  'at': at.toUtc().toIso8601String(),
  'actorName': actor,
  'module': module,
  'action': 'UPDATE',
  'summary': summary,
  'channel': channel,
};

// ─── Ochish va bosish ─────────────────────────────────────────────────

/// Rahbar ilovasini ochib, «Boshqaruv» ichidagi sahifaga o'tadi (hub plitkasini bosmasdan).
Future<void> openManagePage(WidgetTester tester, RecordingServer server, String location, {FileSharer? sharer}) async {
  await pumpLeaderApp(tester, server, sharer: sharer);
  await goToManagePage(tester, location);
}

/// Ochiq ilovada boshqa manzilga o'tadi.
Future<void> goToManagePage(WidgetTester tester, String location) async {
  GoRouter.of(tester.element(find.byType(SchoolPage, skipOffstage: false))).go(location);
  await settle(tester);
}

/// Ko'rinmasa — aylantirib topadi.
Future<void> scrollTo(WidgetTester tester, Finder target) async {
  if (target.evaluate().isEmpty) {
    await tester.scrollUntilVisible(target, 200, scrollable: find.byType(Scrollable).first);
  }
  await tester.ensureVisible(target);
  await tester.pumpAndSettle();
}

/// «Boshqaruv» tabi.
Future<void> openManage(WidgetTester tester, RecordingServer server) async {
  await pumpLeaderApp(tester, server);
  await openTab(tester, 'Boshqaruv');
}

/// Ko'rinmasa — aylantirib, keyin bosadi.
Future<void> tapShown(WidgetTester tester, Finder target) async {
  await scrollTo(tester, target);
  await tester.tap(target);
  await settle(tester);
}

Future<void> tapKey(WidgetTester tester, String key) => tapShown(tester, find.byKey(Key(key)));

/// Ustki sahifadagi «Orqaga».
Future<void> goBack(WidgetTester tester) async {
  await tester.tap(find.byWidgetPredicate((widget) => widget is GIconButton && widget.label == 'Orqaga').last);
  await settle(tester);
}
