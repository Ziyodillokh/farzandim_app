// «Sinflarim» ro'yxati — `GET /school/auth/me` dagi `classes` va `permissions` (backend `staffClassesOf`, `meOf`).
// `parvoz_core` dagi `StaffMe` `classes` ni o'qimaydi (paket bu PR da o'zgartirilmaydi) — shu bo'lim o'zi o'qiydi.
// Telefonda huquq — rol ruxsati VA vakolat (docs/USTOZ-AUTH-API.md «Telefonda huquq»): fan o'qituvchisi ruxsatlari
// (`attendance.view`) dars yuklamasi bor har sinfda; qolganlari (`attendance.mark`, `.correct`, `.earlyExit`) faqat
// rahbarlik sinfida. Rahbar sessiyasida (admin) — butun maktabda.

import 'package:farzandim_teacher/features/attendance/common/json_fields.dart';
import 'package:farzandim_teacher/features/attendance/common/wire_enum.dart';
import 'package:flutter/foundation.dart';

/// Davomat ruxsatlari (`me.permissions`).
abstract final class AttendancePermission {
  static const view = 'attendance.view';
  static const mark = 'attendance.mark';
  static const correct = 'attendance.correct';
  static const earlyExit = 'attendance.earlyExit';
}

/// Xodim sinfdagi «qalpog'i»: sinf rahbari va / yoki fan o'qituvchisi.
enum ClassHat { homeroom, teacher }

@immutable
final class TeacherClass {
  const TeacherClass({required this.id, required this.name, required this.hats, required this.subjects});

  /// Noma'lum qalpoq (yangi server, eski ilova) e'tiborsiz qoldiriladi — `StaffMe.shells` kabi.
  factory TeacherClass.fromJson(Map<String, Object?> json) => TeacherClass(
    id: json.text('id'),
    name: json.text('name'),
    hats: Set.unmodifiable(json.texts('hats').map((hat) => enumFromWire(ClassHat.values, hat)).nonNulls),
    subjects: json.texts('subjects'),
  );

  final String id;

  /// «6-B».
  final String name;
  final Set<ClassHat> hats;

  /// Shu sinfdagi fanlar kaliti (`MATH`, …) — ekranda «Matematika».
  final List<String> subjects;

  bool get isHomeroom => hats.contains(ClassHat.homeroom);
  bool get isTeaching => hats.contains(ClassHat.teacher);
}

@immutable
final class TeacherClasses {
  const TeacherClasses({required this.classes, required this.permissions, this.isLeader = false});

  /// `/auth/me` javobi. Buzuq javob — `ProtocolFailure`.
  factory TeacherClasses.fromMe(Map<String, Object?> me) {
    final shells = me['shells'] == null ? const <String>[] : me.texts('shells');
    return TeacherClasses(
      classes: jsonItems(me['classes'], 'me.classes', TeacherClass.fromJson),
      permissions: Set.unmodifiable(me.texts('permissions')),
      isLeader: shells.contains('LEADER'),
    );
  }

  /// Sinf raqami va harfi bo'yicha (server tartibi).
  final List<TeacherClass> classes;
  final Set<String> permissions;

  /// Rahbar sessiyasi (panel kodi bilan ulangan admin / direktor) — ruxsatlar butun maktabda.
  final bool isLeader;

  TeacherClass? byId(String classId) {
    for (final item in classes) {
      if (item.id == classId) return item;
    }
    return null;
  }

  /// Kun ro'yxatini ko'rish — ro'yxatdagi har bir sinfda (fan o'qituvchisi ham).
  bool get canViewAttendance => permissions.contains(AttendancePermission.view);

  /// «Keldi / Kechikdi / Kelmadi / Sababli» tugmalari.
  bool canMark(TeacherClass item) => _homeroomBound(item, AttendancePermission.mark);

  /// Mavjud holatni o'zgartirish (sabab bilan) va o'tgan kunni tuzatish.
  bool canCorrect(TeacherClass item) => _homeroomBound(item, AttendancePermission.correct);

  /// Erta ketish ro'yxati va qarori.
  bool canDecideEarlyExits(TeacherClass item) => _homeroomBound(item, AttendancePermission.earlyExit);

  /// «Erta ketish» navbati — kamida bitta sinfda ruxsat bor.
  bool get hasEarlyExits => permissions.contains(AttendancePermission.earlyExit);

  /// Ziddiyatlar va «Sababli» arizalari (`attendance.correct`).
  bool get hasCorrections => permissions.contains(AttendancePermission.correct);

  bool _homeroomBound(TeacherClass item, String permission) =>
      permissions.contains(permission) && (item.isHomeroom || isLeader);
}
