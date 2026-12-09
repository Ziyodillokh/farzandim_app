// Sinf kuni ro'yxati (E17, E18, U29): belgilash optimistik — tugma darhol yangi holatni ko'rsatadi, so'rov ketayotganda
// shu o'quvchi tugmalari yopiq (ikki marta bosish e'tiborsiz). Server natijasi:
// - yozildi — server yozuvi qo'yiladi;
// - `409 STATUS_CHANGED` (oraliqda karta tegildi yoki boshqa xodim belgiladi) — ekranda joriy yozuv, `ActionStale`
//   (xodim yangi holatni ko'rib, xohlasa qayta belgilaydi — endi `expectedStatus` shu holat bo'ladi);
// - boshqa xato — oldingi holatga qaytadi, `ActionFailed`.

import 'package:farzandim_teacher/features/attendance/common/action_result.dart';
import 'package:farzandim_teacher/features/attendance/data/class_attendance_repository.dart';
import 'package:farzandim_teacher/features/attendance/domain/attendance_record.dart';
import 'package:farzandim_teacher/features/attendance/domain/class_day.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Ekrandagi bitta qator.
@immutable
final class ClassDayEntry {
  const ClassDayEntry({required this.student, required this.status, required this.isSaving});

  final ClassDayStudent student;

  /// Ekrandagi holat: yuborilayotgan belgi yoki server yozuvi; `null` — «Kutilmoqda».
  final AttendanceStatus? status;

  /// So'rov ketyapti — shu qator tugmalari yopiq.
  final bool isSaving;

  bool get isWaiting => status == null;
}

@immutable
final class ClassDayState {
  ClassDayState({required this.day, this.optimistic = const {}});

  /// Serverdan kelgan (va tasdiqlangan belgilar bilan yangilangan) kun.
  final ClassDay day;

  /// Yuborilayotgan belgilar: o'quvchi → yangi holat.
  final Map<String, AttendanceStatus> optimistic;

  /// Server tartibida («Kutilmoqda» yuqorida).
  late final List<ClassDayEntry> entries = List.unmodifiable(
    day.students.map(
      (student) => ClassDayEntry(
        student: student,
        status: optimistic[student.studentId] ?? student.record?.status,
        isSaving: optimistic.containsKey(student.studentId),
      ),
    ),
  );

  /// Halqa va belgilar: «26 keldi · 1 kechikdi · 3 kutilmoqda», «27 / 30».
  late final DayCounts counts = DayCounts.of(entries.map((entry) => entry.status));

  /// «Kutilmoqda · 3».
  List<ClassDayEntry> get waiting => _with((status) => status == null);

  /// «Keldi · 26» (kelgan va kechikkan).
  List<ClassDayEntry> get arrived =>
      _with((status) => status == AttendanceStatus.present || status == AttendanceStatus.late);

  List<ClassDayEntry> get absent => _with((status) => status == AttendanceStatus.absent);
  List<ClassDayEntry> get excused => _with((status) => status == AttendanceStatus.excused);
  List<ClassDayEntry> get leftEarly => _with((status) => status == AttendanceStatus.leftEarly);

  /// Eshikdan kirganlar (karta / kiosk / QR) — «Sinflarim» halqasi.
  int get enteredByDoor => day.students.where((student) => student.record?.enteredByDoor ?? false).length;

  ClassDayEntry? entry(String studentId) {
    for (final item in entries) {
      if (item.student.studentId == studentId) return item;
    }
    return null;
  }

  ClassDayState withDay(ClassDay next) => ClassDayState(day: next, optimistic: optimistic);

  ClassDayState withOptimistic(String studentId, AttendanceStatus status) =>
      ClassDayState(day: day, optimistic: Map.unmodifiable({...optimistic, studentId: status}));

  /// Server javobi qo'yiladi ([record] `null` — yozuv yo'q), optimistik belgi olinadi.
  ClassDayState settled(String studentId, AttendanceRecord? record) =>
      ClassDayState(day: day.withRecord(studentId, record), optimistic: _without(studentId));

  /// Xato: optimistik belgi olinadi, server yozuvi o'zgarmaydi.
  ClassDayState rolledBack(String studentId) => ClassDayState(day: day, optimistic: _without(studentId));

  Map<String, AttendanceStatus> _without(String studentId) => Map.unmodifiable(
    Map.fromEntries(optimistic.entries.where((entry) => entry.key != studentId)),
  );

  List<ClassDayEntry> _with(bool Function(AttendanceStatus? status) test) =>
      entries.where((entry) => test(entry.status)).toList(growable: false);
}

class ClassDayController extends AutoDisposeFamilyAsyncNotifier<ClassDayState, String> {
  late ClassAttendanceRepository _repository;

  @override
  Future<ClassDayState> build(String arg) async {
    _repository = ref.watch(classAttendanceRepositoryProvider);
    return ClassDayState(day: await _repository.classDay(arg));
  }

  /// Bugungi belgilash. Mavjud holatni o'zgartirish (masalan «Keldi» → «Kechikdi») — tuzatish: [reason] majburiy
  /// (bo'sh bo'lsa so'rov ketmaydi, `reasonRequired` — ekran sabab so'raydi).
  Future<ActionResult<AttendanceRecord>> mark(String studentId, AttendanceStatus status, {String reason = ''}) async {
    final current = state.valueOrNull;
    final entry = current?.entry(studentId);
    if (current == null || entry == null) return const ActionSkipped(ActionSkip.notFound);
    if (entry.isSaving) return const ActionSkipped(ActionSkip.busy);
    final expected = entry.student.record?.status;
    if (expected == status) return const ActionSkipped(ActionSkip.unchanged);
    final text = reason.trim();
    if (expected != null && text.isEmpty) return const ActionSkipped(ActionSkip.reasonRequired);
    if (text.length > attendanceReasonMaxLength) return const ActionSkipped(ActionSkip.reasonTooLong);

    state = AsyncData(current.withOptimistic(studentId, status));
    try {
      final outcome = await _repository.mark(studentId: studentId, status: status, expected: expected, reason: text);
      switch (outcome) {
        case MarkApplied(:final record):
          _update((day) => day.settled(studentId, record));
          return ActionDone(record);
        case MarkStatusChanged(current: final record):
          _update((day) => day.settled(studentId, record));
          return ActionStale(record);
      }
    } on ApiFailure catch (failure) {
      _update((day) => day.rolledBack(studentId));
      return ActionFailed(failure);
    }
  }

  /// Ro'yxatni qayta o'qish (pastga tortish, push). Ketayotgan belgilar ustida qoladi; xato — eski ro'yxat qoladi.
  /// Birinchi yuklash xato bo'lgan bo'lsa (ro'yxat yo'q) — yangi ro'yxat qo'yiladi (ekran xatodan chiqadi).
  Future<ActionResult<ClassDay>> refresh() async {
    try {
      final day = await _repository.classDay(arg);
      final current = state.valueOrNull;
      state = AsyncData(current == null ? ClassDayState(day: day) : current.withDay(day));
      return ActionDone(day);
    } on ApiFailure catch (failure) {
      return ActionFailed(failure);
    }
  }

  void _update(ClassDayState Function(ClassDayState current) change) {
    final current = state.valueOrNull;
    if (current != null) state = AsyncData(change(current));
  }
}

final AutoDisposeAsyncNotifierProviderFamily<ClassDayController, ClassDayState, String> classDayControllerProvider =
    AsyncNotifierProvider.autoDispose.family<ClassDayController, ClassDayState, String>(ClassDayController.new);
