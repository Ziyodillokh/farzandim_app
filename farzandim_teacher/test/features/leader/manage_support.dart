// «Boshqaruv» ekranlari (D16–D18) testlari uchun: server javob namunalari (backend shakli bo'yicha —
// `leader-views.ts`, `leader-reports.service.ts`, `verifications.service.ts`) va ekranni router orqali ochish.

import 'package:farzandim_teacher/features/leader/presentation/school_page.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import '../attendance/support.dart';
import 'support.dart';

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

Map<String, Object?> paymentSummaryJson({int open = 2}) => {
  'families': 42,
  'dueSoon': 5,
  'overdue': 3,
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

/// Hafta: 4 kun, ikkita e'tibor talab sinf, kayfiyat [care] (sukut — 412 javob, 74 / 100).
Map<String, Object?> reportJson({
  String period = 'WEEK',
  Map<String, Object?>? care,
  List<Map<String, Object?>>? attention,
  List<Map<String, Object?>>? byWeekday,
}) => {
  'period': period,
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

/// Rahbar ilovasini ochib, «Boshqaruv» ichidagi sahifaga o'tadi (hub tugmalari boshqa PR da).
Future<void> openManagePage(WidgetTester tester, RecordingServer server, String location) async {
  await pumpLeaderApp(tester, server);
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
