// Rahbar «Xabarlar»i uchun server javoblari: soxta, lekin shakli aynan serverniki — `LeaderEscalationsService`
// (ustozning suhbat ko'rinishi `unread`siz, `teacher` bilan) va `LeaderAnnouncementsService` (vasiy e'loni — `stats`,
// xodim e'loni — `recipients`; `scheduledAt` — Toshkent devor soati, zonasiz), e'lon qamrovi (`/reach`, backend PR #120)
// va menyu nishoni uchun `/parent-threads/summary`. E'lon sinflari (D08) — `/school-mode/overview` dan (har doim bor).

import '../../support/fake_core.dart' show Reply;
import '../attendance/support.dart';
import '../messages/thread_fixtures.dart';
import 'manage_support.dart' show modeClassJson, overviewJson, overviewPath;
import 'support.dart';

const escalationsPath = '/school/leader/escalations';
const announcementsPath = '/school/leader/announcements';
const announcementReachPath = '$announcementsPath/reach';
const threadSummaryPath = '$threadsPath/summary';

String escalationPath(String id) => '$escalationsPath/$id';

String escalationReplyPath(String id) => '${escalationPath(id)}/messages';

String escalationResolvePath(String id) => '${escalationPath(id)}/resolve';

/// Ustoz bildirgan suhbat qatori (direktorga `unread` berilmaydi).
Map<String, Object?> escalationJson(
  String id, {
  String status = 'OPEN',
  String guardian = 'Rahimova Gulnora',
  String student = 'Rahimov Diyor',
  String className = '7-A',
  String teacher = 'Tosheva Malika',
  String escalatedAt = '2026-12-09T04:40:00.000Z',
  Map<String, Object?>? preview,
}) {
  final row = {
    ...threadJson(id, status: status, escalatedAt: escalatedAt),
    'guardian': {'id': 'g-$id', 'fullName': guardian, 'relation': 'MOTHER'},
    'student': {'id': 's-$id', 'name': student, 'className': className},
    'teacher': {'id': 't-$id', 'fullName': teacher},
    'preview':
        preview ??
        {'author': 'PARENT', 'text': 'Direktor bilan gaplashmoqchiman', 'at': escalatedAt, 'topic': 'PROBLEM'},
  }..remove('unread');
  return row;
}

/// Suhbat: ota-ona, ustoz (adresat — `byName` yo'q), ota-ona.
Map<String, Object?> escalationDetailJson(
  String id, {
  String status = 'OPEN',
  String teacher = 'Tosheva Malika',
  String guardian = 'Rahimova Gulnora',
  List<Map<String, Object?>>? messages,
}) {
  final row = {
    ...escalationJson(id, status: status, teacher: teacher, guardian: guardian),
    'parentReadAt': null,
    'messages':
        messages ??
        [
          messageJson(
            'm1',
            body: 'Diyorga uy ishi juda koʻp, kechgacha oʻtiradi.',
            topic: 'HOMEWORK',
            createdAt: '2026-12-09T02:41:00.000Z',
          ),
          messageJson(
            'm2',
            author: 'STAFF',
            topic: null,
            body: 'Kuniga 20 daqiqalik topshiriq beraman. Keling, gaplashamiz.',
            createdAt: '2026-12-09T03:02:00.000Z',
          ),
          messageJson(
            'm3',
            body: 'Direktor bilan gaplashmoqchiman.',
            topic: 'PROBLEM',
            createdAt: '2026-12-09T04:35:00.000Z',
          ),
        ],
  }..remove('preview');
  return row;
}

Map<String, Object?> escalationPageJson(List<Map<String, Object?>> items, {int open = 2, int totalPages = 1}) => {
  'items': items,
  'pagination': {'page': 1, 'limit': 30, 'total': items.length, 'totalPages': totalPages},
  'counts': {'open': open},
};

/// Vasiylarga e'lon (`SCHOOL` / `CLASSES`).
Map<String, Object?> guardianAnnouncementJson(
  String id, {
  String target = 'SCHOOL',
  String title = 'Qisqartirilgan kun',
  String body = 'Juma, 4-dekabr — darslar 12:30 da tugaydi.',
  String status = 'SENT',
  String? scheduledAt,
  String? sentAt = '2026-12-09T05:55:00.000Z',
  bool urgent = false,
  List<String> audienceNames = const [],
  bool includeStudents = false,
  String authorName = 'Karimova Dilnoza',
  Map<String, Object?> stats = const {'recipients': 648, 'delivered': 612, 'read': 400},
}) => {
  'id': id,
  'target': target,
  'title': title,
  'body': body,
  'urgent': urgent,
  'status': status,
  'scheduledAt': scheduledAt,
  'sentAt': status == 'SENT' ? sentAt : null,
  'authorName': authorName,
  'audienceNames': audienceNames,
  'includeStudents': includeStudents,
  'stats': stats,
};

/// Xodimlarga e'lon.
Map<String, Object?> staffAnnouncementJson(
  String id, {
  String title = 'Pedagogik kengash',
  String body = 'Bugun 15:00 da majlislar zalida.',
  bool urgent = false,
  int recipients = 54,
  String authorName = 'Karimova Dilnoza',
}) => {
  'id': id,
  'target': 'STAFF',
  'title': title,
  'body': body,
  'urgent': urgent,
  'status': 'SENT',
  'scheduledAt': null,
  'sentAt': '2026-12-09T04:10:00.000Z',
  'authorName': authorName,
  'audienceNames': <String>[],
  'includeStudents': false,
  'recipients': recipients,
};

Map<String, Object?> announcementPageJson(List<Map<String, Object?>> items, {int page = 1, int totalPages = 1}) => {
  'items': items,
  'pagination': {'page': page, 'limit': 30, 'total': items.length, 'totalPages': totalPages},
};

/// Qamrov vasiylarga: 312 ota-ona (280 ilovada, 32 SMS), 540 o'quvchi; [breakAt] — tanaffus (Toshkent devor soati),
/// `null` — darhol.
Map<String, Object?> guardianReachJson({
  String target = 'SCHOOL',
  int guardians = 312,
  int linked = 280,
  int sms = 32,
  int students = 540,
  bool includeStudents = false,
  String? breakAt = '2026-12-09T08:45',
}) => {
  'target': target,
  'students': students,
  'guardians': guardians,
  'linked': linked,
  'sms': sms,
  'includeStudents': includeStudents,
  'breakAt': breakAt,
};

/// Qamrov xodimlarga: har biriga o'z tanaffusida (`breakAt` — har doim `null`).
Map<String, Object?> staffReachJson({int staff = 54}) => {'target': 'STAFF', 'staff': staff, 'breakAt': null};

/// So'rovga qarab (server kabi): xodimlarga yoki vasiylarga, o'quvchilar bayrog'i so'rovdan.
Reply reachReplyFor(Map<String, Object?> query) => (
  status: 200,
  body: query['target'] == 'STAFF'
      ? staffReachJson()
      : guardianReachJson(target: '${query['target']}', includeStudents: query['includeStudents'] == 'true'),
);

/// Rahbar: [role] — `DIRECTOR` yoki `ADMIN`. Ikki bildirilgan suhbat (ikkalasi ochiq), bitta to'g'ridan-to'g'ri suhbat
/// (o'qilmagan — nishonda 1), ikki e'lon; qamrov so'rovga qarab.
RecordingServer leaderMessagesServer({String role = 'DIRECTOR'}) {
  final server = _leaderMessagesServer(role);
  return server
    ..on('GET', announcementReachPath, () => reachReplyFor(server.queries.last))
    ..on('GET', threadSummaryPath, () => (status: 200, body: {'unread': 1, 'open': 1}))
    ..on('GET', overviewPath, () => (status: 200, body: overviewJson(classes: announceClasses)));
}

/// Maktab sinflari server tartibida (tartiblanmagan) — e'lon tanlovida sinf tartibida chiqishi kerak.
final List<Map<String, Object?>> announceClasses = [
  modeClassJson('c-9b', '9-B'),
  modeClassJson('c-5a', '5-A'),
  modeClassJson('c-7a', '7-A'),
  modeClassJson('c-6b', '6-B'),
];

RecordingServer _leaderMessagesServer(String role) => leaderServer()
  ..on('GET', mePath, () => (status: 200, body: leaderMe(['LEADER'], role: role)))
  ..on(
    'GET',
    escalationsPath,
    () => (
      status: 200,
      body: escalationPageJson([
        escalationJson('x1'),
        escalationJson(
          'x2',
          guardian: 'Karimova Dilnoza',
          student: 'Karimova Aziza',
          className: '6-B',
          escalatedAt: '2026-12-08T09:00:00.000Z',
          preview: {
            'author': 'STAFF',
            'text': 'Ertaga gaplashamiz',
            'at': '2026-12-08T09:00:00.000Z',
            'topic': 'ABSENCE',
          },
        ),
      ]),
    ),
  )
  ..on('GET', escalationPath('x1'), () => (status: 200, body: escalationDetailJson('x1')))
  ..on(
    'GET',
    threadsPath,
    () => (
      status: 200,
      body: pageJson(
        [
          threadJson(
            'd1',
            unread: 1,
            preview: {
              'author': 'PARENT',
              'text': 'Karta yoʻqoldi, nima qilamiz?',
              'at': '2026-12-09T03:05:00.000Z',
              'topic': 'OTHER',
            },
          ),
        ],
        open: 1,
      ),
    ),
  )
  ..on(
    'GET',
    announcementsPath,
    () => (
      status: 200,
      body: announcementPageJson([
        guardianAnnouncementJson('a1'),
        staffAnnouncementJson('a2'),
        guardianAnnouncementJson(
          'a3',
          target: 'CLASSES',
          title: 'Ekskursiya',
          status: 'SCHEDULED',
          scheduledAt: '2026-12-09T10:55',
          audienceNames: ['7-A', '6-B'],
          stats: {'recipients': 58, 'delivered': 0, 'read': 0},
        ),
      ]),
    ),
  );
