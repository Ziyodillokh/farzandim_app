// Dars jadvali API: rahbar telefonida sinflar, sinf jadvali (o'qish va butun haftani almashtirish), maktab fanlari,
// o'rinbosarlar (`timetable.manage`); har qanday xodim — o'z haftasi (`/school/me/week`).

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/home/data/today_repository.dart' show staffMeProvider;
import 'package:farzandim_teacher/features/leader/data/leader_staff_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_permission.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_staff.dart';
import 'package:farzandim_teacher/features/timetable/domain/class_timetable.dart';
import 'package:farzandim_teacher/features/timetable/domain/my_week.dart';
import 'package:farzandim_teacher/features/timetable/domain/substitution.dart';
import 'package:farzandim_teacher/features/timetable/domain/teacher_choices.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class TimetableRepository {
  TimetableRepository(this._api);

  static const _classes = '/school/classes';
  static const _substitutions = '/school/timetable/substitutions';

  final ApiClient _api;

  static String classPath(String classId) => '/school/timetable/classes/${Uri.encodeComponent(classId)}';

  Future<List<SchoolClassItem>> classes() async {
    final data = await _api.get(_classes);
    if (data is! List) throw const ProtocolFailure('classes: list expected');
    final items = <SchoolClassItem>[];
    for (final item in data) {
      try {
        items.add(SchoolClassItem.fromJson(jsonObject(item, 'class')));
      } on ProtocolFailure catch (failure) {
        debugPrint('ustoz: class skipped — ${failure.detail}');
      }
    }
    return List.unmodifiable(items);
  }

  Future<ClassTimetable> timetable(String classId) async =>
      ClassTimetable.fromJson(jsonObject(await _api.get(classPath(classId)), 'timetable'));

  /// Butun haftani almashtiradi (atomik). Javob — yangi jadval va jadvaldan tuzilgan dars yuklamalari soni.
  Future<({ClassTimetable timetable, TeachingSync sync})> replace(
    String classId,
    List<Map<String, Object?>> lessons,
  ) async {
    final data = jsonObject(await _api.put(classPath(classId), data: {'lessons': lessons}), 'timetable');
    return (timetable: ClassTimetable.fromJson(data), sync: teachingSyncOf(data['teachingSync']));
  }

  /// Maktab fanlari; ruxsat yo'q yoki xato — bo'sh ro'yxat (tanlovda faqat lug'at fanlari qoladi).
  Future<List<CustomSubject>> customSubjects() async {
    final data = await _api.get('/school/custom-subjects');
    if (data is! List) return const [];
    return List.unmodifiable([
      for (final item in data)
        if (item is Map && item['id'] is String && item['name'] is String)
          CustomSubject.fromJson(jsonObject(item, 'subject')),
    ]);
  }

  Future<SubstitutionBoard> substitutions(String classId) async => SubstitutionBoard.fromJson(
    jsonObject(await _api.get(_substitutions, query: {'classId': classId}), 'substitutions'),
  );

  Future<Substitution> addSubstitution({
    required String classId,
    required String date,
    required int periodNo,
    required String staffId,
  }) async => Substitution.fromJson(
    jsonObject(
      await _api.post(
        _substitutions,
        data: {'classId': classId, 'date': date, 'periodNo': periodNo, 'staffId': staffId},
      ),
      'substitution',
    ),
  );

  Future<void> removeSubstitution(String id) => _api.delete('$_substitutions/${Uri.encodeComponent(id)}');

  /// [date] tushgan hafta (bo'sh — joriy hafta).
  Future<MyWeek> myWeek(String? date) async => MyWeek.fromJson(
    jsonObject(await _api.get('/school/me/week', query: date == null ? null : {'date': date}), 'week'),
  );
}

final timetableRepositoryProvider = Provider<TimetableRepository>(
  (ref) => TimetableRepository(ref.watch(parvozCoreProvider).api),
);

/// Sinflar (sinf tanlovi).
final AutoDisposeFutureProvider<List<SchoolClassItem>> timetableClassesProvider =
    FutureProvider.autoDispose<List<SchoolClassItem>>((ref) => ref.watch(timetableRepositoryProvider).classes());

/// Maktab fanlari — xato bo'lsa bo'sh (fan tanlovi baribir ishlaydi).
final AutoDisposeFutureProvider<List<CustomSubject>> customSubjectsProvider =
    FutureProvider.autoDispose<List<CustomSubject>>((ref) async {
      try {
        return await ref.watch(timetableRepositoryProvider).customSubjects();
      } on ApiFailure {
        return const [];
      }
    });

/// Maktabning faol fan o'qituvchilari, sinf rahbarlari va zavuch (`staff.view` bo'lsa — «Xodimlar» ro'yxatidan). Ruxsat yo'q yoki
/// xato — bo'sh: tanlovda faqat sinf o'qituvchilari qoladi (server boshqa rolni baribir qabul qilmaydi).
final AutoDisposeFutureProvider<List<SchoolTeacher>> schoolTeachersProvider =
    FutureProvider.autoDispose<List<SchoolTeacher>>((ref) async {
      final me = await ref.watch(staffMeProvider.future);
      if (!leaderCan(me, LeaderPermission.staffView)) return const [];
      try {
        final directory = await ref.watch(leaderStaffListProvider.future);
        return List.unmodifiable([
          for (final item in directory.items)
            if (item.active && _teachingRoles.contains(item.role))
              (staffId: item.id, fullName: item.fullName, position: item.position),
        ]);
      } on ApiFailure {
        return const [];
      }
    });

/// Dars yuklamasi berilishi mumkin bo'lgan rollar (server `TEACHING_ROLES`).
const Set<String> _teachingRoles = {StaffRole.teacher, StaffRole.homeroom, StaffRole.academicDeputy};

/// Sinf o'rinbosarlari.
final AutoDisposeFutureProviderFamily<SubstitutionBoard, String> substitutionsProvider = FutureProvider.autoDispose
    .family<SubstitutionBoard, String>((ref, classId) => ref.watch(timetableRepositoryProvider).substitutions(classId));

/// O'z haftam: kalit — haftaning istalgan kuni (`null` — joriy hafta).
final AutoDisposeFutureProviderFamily<MyWeek, String?> myWeekProvider = FutureProvider.autoDispose
    .family<MyWeek, String?>((ref, date) => ref.watch(timetableRepositoryProvider).myWeek(date));
