// Davomat bo'limining umumiy qiymatlari: soat va taymer (testlarda almashtiriladi — 10 soniyalik «ortga qaytarish» va
// «17 daq qoldi» aniq tekshiriladi), o'qituvchi sinflari («Sinflarim») va «Bugun» uchun yo'qlamalar.

import 'dart:async';

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/attendance/data/class_attendance_repository.dart';
import 'package:farzandim_teacher/features/attendance/data/roll_call_repository.dart';
import 'package:farzandim_teacher/features/attendance/domain/roll_call.dart';
import 'package:farzandim_teacher/features/attendance/domain/teacher_class.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Hozirgi vaqt (UTC).
typedef AttendanceClock = DateTime Function();

/// Bir martalik taymer (`Timer.new` bilan bir xil imzo).
typedef UndoTimerFactory = Timer Function(Duration duration, void Function() callback);

/// Server soati bo'yicha (telefon soati noto'g'ri bo'lsa ham oyna va ketish vaqtlari to'g'ri hisoblanadi).
final attendanceClockProvider = Provider<AttendanceClock>((ref) {
  final clock = ref.watch(parvozCoreProvider).clock;
  return () => DateTime.fromMillisecondsSinceEpoch(clock.nowMs(), isUtc: true);
});

final attendanceTimerProvider = Provider<UndoTimerFactory>((ref) => Timer.new);

/// «Sinflarim»: sinflar (rahbarlik va dars yuklamasi) va telefondagi ruxsatlar.
final AutoDisposeFutureProvider<TeacherClasses> teacherClassesProvider = FutureProvider.autoDispose<TeacherClasses>(
  (ref) => ref.watch(classAttendanceRepositoryProvider).teacherClasses(),
);

/// «Bugun» kartasi: rejim va men oladigan yo'qlamalar (ochiq yoki bugun tasdiqlangan).
final AutoDisposeFutureProvider<RollCallBoard> rollCallBoardProvider = FutureProvider.autoDispose<RollCallBoard>(
  (ref) => ref.watch(rollCallRepositoryProvider).current(),
);
