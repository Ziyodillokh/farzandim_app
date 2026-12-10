// Rahbar qobig'i testlari: haqiqiy ilova (router, ikkala qobiq) soxta server bilan, telefon o'lchamida. Javob namunalari
// serverdagi shakl bo'yicha (`school-leader.service.ts`, `leader-attendance.service.ts`): `/leader/home`, `/leader/attendance`,
// `/leader/attendance/classes/:id`, `/leader/attendance/students`.

import 'package:farzandim_teacher/app/app.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/app/push_taps.dart';
import 'package:farzandim_teacher/core/export/file_sharer.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/leader/data/leader_repository.dart';
import 'package:farzandim_teacher/features/leader/shell/shell_choice_store.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../../support/fake_lock.dart';
import '../attendance/support.dart';

const mePath = '/school/auth/me';
const homePath = '/school/leader/home';
const attendancePath = '/school/leader/attendance';
const attendanceStudentsPath = '/school/leader/attendance/students';

String classDayPath(String classId) => '/school/leader/attendance/classes/$classId';

const generatedAt = '2026-12-09T03:40:00.000Z';

/// `/auth/me`: [shells] — `TEACHER` / `LEADER`.
Map<String, Object?> leaderMe(List<String> shells, {String name = 'Karimova Dilnoza', String role = 'DIRECTOR'}) => {
  ...FakeServer.me(name: name, role: role),
  'shells': shells,
};

Map<String, Object?> countsJson({
  int present = 0,
  int late = 0,
  int absent = 0,
  int leftEarly = 0,
  int excused = 0,
  int pending = 0,
}) => {
  'present': present,
  'late': late,
  'absent': absent,
  'leftEarly': leftEarly,
  'excused': excused,
  'pending': pending,
  'total': present + late + absent + leftEarly + excused + pending,
};

Map<String, Object?> attentionJson(String kind, {int count = 1, List<String> classIds = const []}) => {
  'kind': kind,
  'count': count,
  'ids': [for (var i = 0; i < count; i++) '$kind-$i'],
  'classIds': classIds,
};

/// Maktab: 648 o'quvchi, 618 keldi (95%); «Diqqat» — server tartibida. [trend] — `{ previousDate, delta }` yoki yo'q.
Map<String, Object?> homeJson({
  bool schoolDay = true,
  int? rate = 95,
  Map<String, Object?>? counts,
  List<Map<String, Object?>>? attention,
  Object? trend,
}) => {
  'generatedAt': generatedAt,
  'date': '2026-12-09',
  'schoolDay': schoolDay,
  'attendance': schoolDay
      ? {
          'counts': counts ?? countsJson(present: 600, late: 18, absent: 21, excused: 9),
          'rate': rate,
          'arrived': 618,
          'decided': 648,
          'trend': trend,
        }
      : null,
  'attention':
      attention ??
      [
        attentionJson('EMERGENCY'),
        attentionJson('EARLY_EXIT_PENDING', count: 2, classIds: ['c-7a', 'c-9b']),
        attentionJson('ROLLCALL_LATE', count: 2, classIds: ['c-5a', 'c-6b']),
      ],
};

/// Sinflar server tartibida: yo'qlamasi kechikkan → eng past foiz.
Map<String, Object?> attendanceJson({List<Map<String, Object?>>? classes}) => {
  'generatedAt': generatedAt,
  'date': '2026-12-09',
  'totals': countsJson(present: 600, late: 18, absent: 21, excused: 9),
  'classes':
      classes ??
      [
        classRowJson('c-5a', '5-A', counts: countsJson(pending: 28), rate: null, rollcallLate: true),
        classRowJson('c-6b', '6-B', counts: countsJson(present: 22, late: 2, absent: 4, excused: 1), rate: 83),
        classRowJson('c-7a', '7-A', counts: countsJson(present: 25, late: 1, absent: 1), rate: 96),
        classRowJson('c-9b', '9-B', counts: countsJson(present: 30), rate: 100),
      ],
};

Map<String, Object?> classRowJson(
  String id,
  String name, {
  required Map<String, Object?> counts,
  required int? rate,
  bool rollcallLate = false,
}) => {
  'classId': id,
  'className': name,
  'grade': int.parse(name.split('-').first),
  'letter': name.split('-').last,
  'shiftName': '1-smena',
  'counts': counts,
  'rate': rate,
  'rollcallLate': rollcallLate,
};

Map<String, Object?> guardianJson(String name, String relation, String phone) => {
  'name': name,
  'relation': relation,
  'phone': phone,
};

Map<String, Object?> missingJson(
  String id,
  String name, {
  String? status,
  String? outAt,
  String? reason,
  List<Map<String, Object?>> guardians = const [],
  String? parentNotifiedAt,
  bool? parentApp,
}) => {
  'studentId': id,
  'name': name,
  'status': status,
  'inAt': null,
  'outAt': outAt,
  'reason': reason,
  'guardians': guardians,
  'parentNotifiedAt': parentNotifiedAt,
  'parentApp': parentApp,
};

/// Kechikib kelgan (D05 `late`).
Map<String, Object?> lateJson(String id, String name, {String? inAt}) => {'studentId': id, 'name': name, 'inAt': inAt};

/// `/leader/attendance/students` qatori (D04).
Map<String, Object?> attendanceRowJson(
  String id,
  String name, {
  String status = 'ABSENT',
  String classId = 'c-6b',
  String className = '6-B',
  String? inAt,
  String? parentNotifiedAt,
  bool parentApp = true,
}) => {
  'studentId': id,
  'name': name,
  'classId': classId,
  'className': className,
  'status': status,
  'inAt': inAt,
  'parentNotifiedAt': parentNotifiedAt,
  'parentApp': parentApp,
};

/// `/leader/attendance/students` sahifasi (`pageOf`).
Map<String, Object?> attendanceStudentsJson(
  String status,
  List<Map<String, Object?>> items, {
  int page = 1,
  int totalPages = 1,
}) => {
  'generatedAt': generatedAt,
  'date': '2026-12-09',
  'status': status,
  'items': items,
  'pagination': {'page': page, 'limit': 30, 'total': items.length, 'totalPages': totalPages},
};

/// 6-B: kelmagan (bitta vasiy), sababli, erta ketgan (ikki vasiy), belgilanmagan (raqamsiz).
Map<String, Object?> leaderClassDayJson({
  bool schoolDay = true,
  List<Map<String, Object?>>? missing,
  List<Map<String, Object?>> late = const [],
}) => {
  'generatedAt': generatedAt,
  'classId': 'c-6b',
  'className': '6-B',
  'date': '2026-12-09',
  'schoolDay': schoolDay,
  'counts': countsJson(present: 22, late: 2, absent: 1, excused: 1, leftEarly: 1, pending: 1),
  'missing':
      missing ??
      [
        missingJson(
          's1',
          'Aliyev Ali',
          status: 'ABSENT',
          guardians: [guardianJson('Aliyeva Dilnoza', 'MOTHER', '+998901234567')],
        ),
        missingJson(
          's2',
          'Boboyeva Malika',
          status: 'EXCUSED',
          reason: 'Kasal',
          guardians: [guardianJson('Boboyev Anvar', 'FATHER', '+998935551122')],
        ),
        missingJson(
          's3',
          'Karimov Sardor',
          status: 'LEFT_EARLY',
          outAt: '11:20',
          guardians: [
            guardianJson('Karimova Zulfiya', 'MOTHER', '+998971112233'),
            guardianJson('Karimov Bobur', 'FATHER', '+998974445566'),
          ],
        ),
        missingJson('s4', 'Davronov Jasur'),
      ],
  'late': late,
};

/// Ikki vakolat ham (direktor dars ham beradi) — standart rahbar tomonidan ochiladi.
RecordingServer leaderServer({List<String> shells = const ['LEADER']}) => RecordingServer()
  ..on('GET', mePath, () => (status: 200, body: leaderMe(shells)))
  ..on('GET', homePath, () => (status: 200, body: homeJson()))
  ..on('GET', attendancePath, () => (status: 200, body: attendanceJson()))
  ..on('GET', classDayPath('c-6b'), () => (status: 200, body: leaderClassDayJson()));

/// Qo'ng'iroqlar yozib boriladi; [succeeds] — telefon ilovasi ochildimi.
class FakeDialer {
  FakeDialer({this.succeeds = true});

  final bool succeeds;
  final calls = <String>[];

  Future<bool> call(String phone) async {
    calls.add(phone);
    return succeeds;
  }
}

/// «Ulashish» oynasi o'rniga: fayllarni yozib oladi; [fails] — platforma xatosi (oyna ochilmadi).
class FakeFileSharer implements FileSharer {
  final List<({Uint8List bytes, String fileName, String mimeType, Rect? origin})> shared = [];
  bool fails = false;

  @override
  Future<void> share(Uint8List bytes, {required String fileName, required String mimeType, Rect? origin}) async {
    if (fails) throw PlatformException(code: 'share_failed');
    shared.add((bytes: bytes, fileName: fileName, mimeType: mimeType, origin: origin));
  }
}

/// 360 × 780 dp telefon. [store] — qobiq tanlovi (qayta ochishni tekshirish uchun bir xil ombor beriladi). [sharer] —
/// «Ulashish» (sukut — yozib oluvchi soxta; platforma kanaliga chiqilmaydi).
Future<void> pumpLeaderApp(
  WidgetTester tester,
  RecordingServer server, {
  ShellChoiceStore? store,
  FakeDialer? dialer,
  PushTaps? taps,
  FileSharer? sharer,
  bool settleApp = true,
}) async {
  tester.view
    ..physicalSize = const Size(1080, 2340)
    ..devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        parvozCoreProvider.overrideWithValue(signedInCore(server)),
        initialSignedInProvider.overrideWithValue(true),
        ...openLockOverrides(),
        attendanceClockProvider.overrideWithValue(() => testNow),
        shellChoiceStoreProvider.overrideWithValue(store ?? ShellChoiceStore()),
        phoneDialerProvider.overrideWithValue((dialer ?? FakeDialer()).call),
        if (taps != null) pushTapsProvider.overrideWithValue(taps),
        fileSharerProvider.overrideWithValue(sharer ?? FakeFileSharer()),
      ],
      child: const UstozApp(),
    ),
  );
  if (settleApp) await settle(tester);
}

/// So'rov ekranni o'zgartirmasa ham javobini kutish (Dio 0 ms taymer bilan yuboradi).
Future<void> settle(WidgetTester tester) async {
  await tester.pumpAndSettle();
  await tester.pump(const Duration(milliseconds: 1));
  await tester.pumpAndSettle();
}

/// Pastki menyudagi tab.
Future<void> openTab(WidgetTester tester, String label) async {
  await tester.tap(find.descendant(of: find.byKey(const Key('shell.tabs')), matching: find.text(label)));
  await settle(tester);
}

/// Tab menyusidagi yozuvlar.
List<String> tabLabels(WidgetTester tester) => [
  for (final text in tester.widgetList<Text>(
    find.descendant(of: find.byKey(const Key('shell.tabs')), matching: find.byType(Text)),
  ))
    ?text.data,
];
