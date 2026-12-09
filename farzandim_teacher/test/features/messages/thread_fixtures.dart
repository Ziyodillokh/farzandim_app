// Ota-ona suhbatlari uchun server javoblari (docs/USTOZ-AUTH-API.md «Ota-onalar xabarlari»): soxta, lekin shakli aynan
// `StaffThreadsService.view` / `detail` niki.

const threadsPath = '/school/parent-threads';

Map<String, Object?> threadJson(
  String id, {
  String status = 'OPEN',
  int unread = 0,
  String? escalatedAt,
  String lastMessageAt = '2026-12-09T04:58:00.000Z',
  Map<String, Object?>? preview,
}) => {
  'id': id,
  'status': status,
  'guardian': {'id': 'g-$id', 'fullName': 'Karimova Dilnoza', 'relation': 'MOTHER'},
  'student': {'id': 's-$id', 'name': 'Karimova Aziza', 'className': '6-B'},
  'lastAuthor': 'PARENT',
  'lastMessageAt': lastMessageAt,
  'unread': unread,
  'escalatedAt': escalatedAt,
  'createdAt': '2026-12-01T08:00:00.000Z',
  'preview': ?preview,
};

Map<String, Object?> messageJson(
  String id, {
  String author = 'PARENT',
  String body = 'Aziza bugun shifokorga boradi',
  String? topic = 'ABSENCE',
  String createdAt = '2026-12-09T02:52:00.000Z',
  bool seen = false,
  String? byName,
}) => {
  'id': id,
  'author': author,
  'topic': topic,
  'body': body,
  'createdAt': createdAt,
  'seen': seen,
  'byName': byName,
};

Map<String, Object?> detailJson(
  String id, {
  List<Map<String, Object?>>? messages,
  String status = 'OPEN',
  int unread = 0,
  String? escalatedAt,
}) => {
  ...threadJson(id, status: status, unread: unread, escalatedAt: escalatedAt),
  'parentReadAt': null,
  'messages': messages ?? [messageJson('m1')],
};

Map<String, Object?> pageJson(
  List<Map<String, Object?>> items, {
  int page = 1,
  int totalPages = 1,
  int unread = 1,
  int open = 5,
}) => {
  'items': items,
  'pagination': {'page': page, 'limit': 30, 'total': items.length, 'totalPages': totalPages},
  'counts': {'unread': unread, 'open': open},
};
