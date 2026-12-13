// Jadval katagidagi «O'qituvchi» tanlovi (panel `teacher-options.ts` soddalashtirilgan ko'chirmasi): fan tanlangach, shu
// fanni o'qitadiganlar ro'yxat boshida, sinfda (yoki qoralamada) shu fan o'qituvchisi bitta bo'lsa — o'zi tanlanadi.
// Manbalar: sinfning faol dars yuklamalari, shu haftaning boshqa kataklari va maktab o'qituvchilarining lavozimi.

import 'package:farzandim_teacher/features/timetable/domain/class_timetable.dart';
import 'package:farzandim_teacher/features/timetable/domain/timetable_grid.dart';
import 'package:farzandim_teacher/features/timetable/domain/timetable_subjects.dart';
import 'package:flutter/foundation.dart';

/// Maktabning faol fan o'qituvchisi yoki sinf rahbari (`teaching.manage` egasi istalganini tanlay oladi).
typedef SchoolTeacher = ({String staffId, String fullName, String position});

/// Tanlov qatori: `inClass` — shu sinfda faol yuklamasi bor.
typedef TeacherOption = ({String staffId, String fullName, bool inClass});

@immutable
final class TeacherChoices {
  const TeacherChoices({required this.suggested, required this.others, required this.preselect});

  /// Shu fanni o'qitadiganlar («yaqin»lar birinchi).
  final List<TeacherOption> suggested;

  /// Qolgan o'qituvchilar, ism bo'yicha.
  final List<TeacherOption> others;

  /// O'zi tanlanadigan o'qituvchi (bitta aniq nomzod bo'lsa).
  final String? preselect;

  List<TeacherOption> get all => [...suggested, ...others];

  String? nameOf(String staffId) => all.where((option) => option.staffId == staffId).firstOrNull?.fullName;
}

int _byName(TeacherOption a, TeacherOption b) {
  final names = a.fullName.toLowerCase().compareTo(b.fullName.toLowerCase());
  return names != 0 ? names : a.staffId.compareTo(b.staffId);
}

TeacherChoices teacherChoices({
  required String subject,
  required List<ClassTeacher> classTeachers,
  required List<SchoolTeacher> schoolTeachers,
  required Grid draft,
  required String editingKey,
}) {
  final pool = <String, TeacherOption>{
    for (final teacher in schoolTeachers)
      teacher.staffId: (staffId: teacher.staffId, fullName: teacher.fullName, inClass: false),
    for (final teacher in classTeachers)
      teacher.staffId: (staffId: teacher.staffId, fullName: teacher.fullName, inClass: true),
  };
  final options = pool.values.toList()..sort(_byName);
  if (subject.trim().isEmpty) {
    return TeacherChoices(
      suggested: options.where((option) => option.inClass).toList(),
      others: options.where((option) => !option.inClass).toList(),
      preselect: null,
    );
  }

  bool covers(ClassTeacher teacher) =>
      teachesSubject(subjects: teacher.subjects, customSubjects: teacher.customSubjects, text: subject);
  final classCovering = {
    for (final teacher in classTeachers)
      if (covers(teacher)) teacher.staffId,
  };
  final near = _nearTeachers(subject, classTeachers, classCovering, draft, editingKey)..retainAll(pool.keys);
  final positions = {for (final teacher in schoolTeachers) teacher.staffId: teacher.position};
  bool suggestedById(String id) =>
      near.contains(id) || classCovering.contains(id) || positionMentions(positions[id] ?? '', subject);

  final suggested = [
    ...options.where((option) => near.contains(option.staffId)),
    ...options.where((option) => !near.contains(option.staffId) && suggestedById(option.staffId)),
  ];
  return TeacherChoices(
    suggested: suggested,
    others: options.where((option) => !suggestedById(option.staffId)).toList(),
    preselect: near.length == 1 ? near.single : null,
  );
}

/// «Yaqin» o'qituvchilar — birinchi bo'sh bo'lmagani: qoralamada shu fanga tanlanganlar (eng yangi qaror) → sinfdagi shu
/// fan yuklamasi → boshlang'ich sinf o'qituvchisi.
Set<String> _nearTeachers(
  String subject,
  List<ClassTeacher> classTeachers,
  Set<String> classCovering,
  Grid draft,
  String editingKey,
) {
  final inDraft = {
    for (final MapEntry(:key, :value) in draft.entries)
      if (key != editingKey && value.teacherStaffId.isNotEmpty && sameSubject(value.subject, subject))
        value.teacherStaffId,
  };
  if (inDraft.isNotEmpty) return inDraft;
  if (classCovering.isNotEmpty) return {...classCovering};
  return {
    for (final teacher in classTeachers)
      if (teacher.subjects.contains(primarySubjectKey)) teacher.staffId,
  };
}

/// Fan tanlovining tez tugmalari (jadval matnlari, takrorsiz): hozirgi fan, sinf o'qituvchilari o'tadigan fanlar (lug'at
/// va maktab fanlari, «Boshlang'ich ta'lim» va «Boshqa»siz) va shu haftaning boshqa kataklaridagi fanlar.
List<String> suggestedSubjects({required List<ClassTeacher> classTeachers, required Grid draft, String current = ''}) {
  final fromTeachers = <String>[
    for (final teacher in classTeachers) ...[
      for (final key in teacher.subjects)
        if (timetableBuiltinSubjects.contains(key)) timetableTextOf(key),
      ...teacher.customSubjects,
    ],
  ]..sort((a, b) => timetableSubjectLabel(a).compareTo(timetableSubjectLabel(b)));
  final fromDraft = [for (final cell in draft.values) cell.subject]
    ..sort((a, b) => timetableSubjectLabel(a).compareTo(timetableSubjectLabel(b)));
  return distinctSubjects([current, ...fromTeachers, ...fromDraft]);
}

/// Bo'sh va bir xil fanlar (`math` = «Matematika») tashlanadi, tartib saqlanadi.
List<String> distinctSubjects(Iterable<String> subjects) {
  final result = <String>[];
  for (final subject in subjects.map((text) => text.trim())) {
    if (subject.isNotEmpty && !result.any((seen) => sameSubject(seen, subject))) result.add(subject);
  }
  return List.unmodifiable(result);
}
