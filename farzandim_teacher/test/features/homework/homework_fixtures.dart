// Uy ishi uchun server javoblari (docs/USTOZ-AUTH-API.md «Uy ishi»): shakli `TeacherAssignmentsService.mine` /
// `HomeworkStaffService.submissions` niki.

const learningPath = '/school/learning';

Map<String, Object?> assignmentJson(
  String id, {
  String? title = 'Kasrlarni qoʻshish, 45-bet',
  String subjectKey = 'MATH',
  List<String> classNames = const ['7-A'],
  String dueDate = '2026-12-10',
  int submitted = 12,
  int accepted = 6,
  int returned = 0,
}) => {
  'id': id,
  'materialKind': 'WRITTEN',
  'title': title,
  'subjectKey': subjectKey,
  'classIds': ['c-7a'],
  'classNames': classNames,
  'dueDate': dueDate,
  'note': null,
  'estimatedMinutes': 20,
  'createdAt': '2026-12-09T04:00:00.000Z',
  'counts': {'submitted': submitted, 'accepted': accepted, 'returned': returned},
};

Map<String, Object?> assignmentsPageJson(List<Map<String, Object?>> items, {int page = 1, int total = 1}) => {
  'page': page,
  'pageSize': 20,
  'total': total,
  'items': items,
};

Map<String, Object?> submissionJson(
  String id, {
  String status = 'SUBMITTED',
  String? reviewNote,
  String submittedAt = '2026-12-09T13:00:00.000Z',
}) => {
  'id': id,
  'assignmentId': 'a1',
  'status': status,
  'comment': null,
  'submittedAt': submittedAt,
  'reviewedAt': status == 'SUBMITTED' ? null : '2026-12-09T14:00:00.000Z',
  'reviewNote': reviewNote,
  'reviewedByStaffId': status == 'SUBMITTED' ? null : 'staff-1',
  'photos': [
    {
      'id': 'p2',
      'url': 'https://api.test/api/school/homework/photos/p2?exp=1&sig=x',
      'contentType': 'image/jpeg',
      'size': 2048,
      'position': 1,
    },
    {
      'id': 'p1',
      'url': 'https://api.test/api/school/homework/photos/p1?exp=1&sig=x',
      'contentType': 'image/jpeg',
      'size': 1024,
      'position': 0,
    },
  ],
};

Map<String, Object?> studentJson(String id, String name, {Map<String, Object?>? submission}) => {
  'studentId': id,
  'name': name,
  'classId': 'c-7a',
  'className': '7-A',
  'submission': submission,
};

Map<String, Object?> sheetJson({List<Map<String, Object?>>? students, bool canReview = true}) {
  final rows =
      students ??
      [
        studentJson('st1', 'Karimova Aziza', submission: submissionJson('sub1')),
        studentJson('st2', 'Olimov Bobur', submission: submissionJson('sub2', status: 'ACCEPTED')),
        studentJson('st3', 'Rasulova Dilnoza', submission: submissionJson('sub3')),
        studentJson('st4', 'Yusupov Jasur'),
      ];
  String? statusOf(Map<String, Object?> row) => (row['submission'] as Map?)?['status'] as String?;
  int count(String? status) => rows.where((row) => statusOf(row) == status).length;
  return {
    'assignment': {
      'id': 'a1',
      'title': 'Kasrlarni qoʻshish',
      'dueDate': '2026-12-10',
      'estimatedMinutes': 20,
      'note': null,
      'classIds': ['c-7a'],
    },
    'canReview': canReview,
    'counts': {
      'total': rows.length,
      'submitted': count('SUBMITTED'),
      'accepted': count('ACCEPTED'),
      'returned': count('RETURNED'),
      'missing': count(null),
    },
    'students': rows,
  };
}
