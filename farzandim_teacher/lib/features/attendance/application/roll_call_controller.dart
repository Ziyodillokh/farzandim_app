// 1-dars yo'qlamasi ekrani (E23, E23·b; U37–U39). Bosqichlar:
//   editing ──«Tasdiqlash · N kelmadi»──▶ undoWindow (10 s, hech narsa yuborilmagan) ──10 s──▶ sending ──▶ sent
//      ▲                                       │ «Bekor qilish»
//      └───────────────────────────────────────┘
// «Bekor qilish» faqat yuborishdan oldin ishlaydi (server qaytarishni bilmaydi). Oyna davomida ekran yopilsa ham
// yuborish to'xtamaydi (provayder `keepAlive` bilan ushlanadi); ilova jarayoni o'ldirilsa — yuborilmaydi, server oyna
// yopilgach eshik ma'lumotidan «kelmadi» yuboradi (U40). Xatolar:
// - `409 ROLLCALL_OFF / NOT_OPEN / CLOSED` — `blocked` (sabab bilan);
// - `409 ROLLCALL_TAKEN` (javobi yo'qolgan oldingi yuborish yoki boshqa qurilma) — ro'yxat qayta o'qiladi: `sent`;
// - `400` (oraliqda o'quvchi eshikdan kirdi — belgi endi mos emas) — ro'yxat qayta o'qiladi, mos belgilar saqlanadi;
// - `403 rollCall.taker` / `404` (oraliqda oluvchi almashdi yoki sinfda bugun 1-dars yo'q) — ro'yxat qayta o'qiladi:
//   sinf endi unda yo'q — `blocked(missing)` (qayta tasdiqlash baribir rad etilardi);
// - tarmoq / server — `editing` + `failure` (xodim qayta tasdiqlaydi; takror yuborish `TAKEN` bilan himoyalangan).

import 'dart:async';

import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/attendance/common/attendance_errors.dart';
import 'package:farzandim_teacher/features/attendance/data/roll_call_repository.dart';
import 'package:farzandim_teacher/features/attendance/domain/roll_call.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// «Ortga qaytarish» oynasi.
const Duration rollCallUndoDelay = Duration(seconds: 10);

enum RollCallPhase {
  /// Belgilash mumkin.
  editing,

  /// «Tasdiqlash» bosildi, 10 soniya ichida bekor qilish mumkin; so'rov hali ketmagan.
  undoWindow,

  /// So'rov ketdi — bekor qilib bo'lmaydi.
  sending,

  /// Tasdiqlangan (shu yoki oldingi yuborishda) — natija ekrani.
  sent,

  /// Yo'qlamani olib bo'lmaydi ([RollCallState.block]).
  blocked,
}

@immutable
final class RollCallState {
  const RollCallState({
    required this.mode,
    required this.phase,
    this.rollCall,
    this.marks = const {},
    this.undoDeadline,
    this.block,
    this.failure,
  });

  /// [classId] yo'qlamasi; `auto` rejimi — `off`, ro'yxatda yo'q — `missing`.
  factory RollCallState.fromBoard(RollCallBoard board, String classId, {ApiFailure? failure}) {
    if (board.mode == AbsenceMode.auto) {
      return RollCallState(mode: board.mode, phase: RollCallPhase.blocked, block: RollCallBlock.off, failure: failure);
    }
    final item = board.itemFor(classId);
    if (item == null) {
      return RollCallState(
        mode: board.mode,
        phase: RollCallPhase.blocked,
        block: RollCallBlock.missing,
        failure: failure,
      );
    }
    return RollCallState(
      mode: board.mode,
      rollCall: item,
      phase: item.isConfirmed ? RollCallPhase.sent : RollCallPhase.editing,
      failure: failure,
    );
  }

  /// `shadow` — tepada «Sinov rejimi — ota-onaga yuborilmaydi».
  final AbsenceMode mode;
  final RollCallPhase phase;
  final RollCall? rollCall;

  /// O'qituvchi belgilari — faqat standartdan farqlilari (serverga shular ketadi).
  final Map<String, RollCallOutcome> marks;

  /// «Bekor qilish» doirasidagi hisoblagich shu paytgacha (8, 7, …).
  final DateTime? undoDeadline;
  final RollCallBlock? block;

  /// Oxirgi yuborish xatosi (bir marta xabar); keyingi amal bilan tozalanadi.
  final ApiFailure? failure;

  bool get isShadow => mode == AbsenceMode.shadow;
  bool get canEdit => phase == RollCallPhase.editing && rollCall != null && !rollCall!.isConfirmed;

  /// Ekrandagi natija: belgilangan yoki standart (tasdiqlanganda — serverning yakuniy natijasi).
  RollCallOutcome outcomeOf(RollCallStudent student) => marks[student.id] ?? student.outcome;

  /// «Tasdiqlash · N kelmadi» va natija ekrani; yo'qlama yo'q — `null`.
  RollCallSummary? get summary {
    final current = rollCall;
    return current == null ? null : RollCallSummary.of(current, outcomeOf);
  }

  /// Qolgan soniyalar (hisoblagich uchun; oyna tashqarisida — 0).
  int undoSecondsLeft(DateTime now) {
    final deadline = undoDeadline;
    if (phase != RollCallPhase.undoWindow || deadline == null) return 0;
    final millis = deadline.difference(now).inMilliseconds;
    return millis <= 0 ? 0 : (millis + 999) ~/ 1000;
  }

  RollCallState withMarks(Map<String, RollCallOutcome> next) =>
      RollCallState(mode: mode, phase: phase, rollCall: rollCall, marks: Map.unmodifiable(next));

  RollCallState pending(DateTime deadline) => RollCallState(
    mode: mode,
    phase: RollCallPhase.undoWindow,
    rollCall: rollCall,
    marks: marks,
    undoDeadline: deadline,
  );

  RollCallState editing({ApiFailure? failure}) =>
      RollCallState(mode: mode, phase: RollCallPhase.editing, rollCall: rollCall, marks: marks, failure: failure);

  RollCallState sending() => RollCallState(mode: mode, phase: RollCallPhase.sending, rollCall: rollCall, marks: marks);

  /// Tasdiqlangan yo'qlama — natijalar serverdan, belgilar tozalanadi.
  RollCallState sent(RollCall confirmed) => RollCallState(mode: mode, phase: RollCallPhase.sent, rollCall: confirmed);

  RollCallState blockedBy(RollCallBlock reason, {ApiFailure? failure}) =>
      RollCallState(mode: mode, phase: RollCallPhase.blocked, rollCall: rollCall, block: reason, failure: failure);

  /// Qayta o'qilgan ro'yxat; hali tahrirda bo'lsa — yangi ro'yxatga mos belgilar saqlanadi.
  RollCallState reloaded(RollCallBoard board, String classId, {ApiFailure? failure}) {
    final next = RollCallState.fromBoard(board, classId, failure: failure);
    final item = next.rollCall;
    if (next.phase != RollCallPhase.editing || item == null) return next;
    final kept = <String, RollCallOutcome>{
      for (final entry in marks.entries)
        if (item.student(entry.key) case final student?)
          if (student.allowedMarks.contains(entry.value) && student.outcome != entry.value) entry.key: entry.value,
    };
    return RollCallState(
      mode: next.mode,
      phase: next.phase,
      rollCall: item,
      marks: Map.unmodifiable(kept),
      failure: failure,
    );
  }
}

class RollCallController extends AutoDisposeFamilyAsyncNotifier<RollCallState, String> {
  late RollCallRepository _repository;
  late AttendanceClock _clock;
  late UndoTimerFactory _startTimer;
  Timer? _undoTimer;
  KeepAliveLink? _keepAlive;

  @override
  Future<RollCallState> build(String arg) async {
    _repository = ref.watch(rollCallRepositoryProvider);
    _clock = ref.watch(attendanceClockProvider);
    _startTimer = ref.watch(attendanceTimerProvider);
    ref.onDispose(_cancelUndo);
    return RollCallState.fromBoard(await _repository.current(), arg);
  }

  /// Belgi qo'yish (faqat `editing` va o'quvchiga ruxsat etilgan belgi). Standart natijaga qaytarish — istisno olinadi.
  bool setMark(String studentId, RollCallOutcome outcome) {
    final current = state.valueOrNull;
    final student = current?.rollCall?.student(studentId);
    if (current == null || !current.canEdit || student == null || !student.allowedMarks.contains(outcome)) return false;
    final others = {
      for (final entry in current.marks.entries)
        if (entry.key != studentId) entry.key: entry.value,
    };
    state = AsyncData(current.withMarks(outcome == student.outcome ? others : {...others, studentId: outcome}));
    return true;
  }

  /// «Tasdiqlash · N kelmadi»: 10 soniyalik oyna boshlanadi, so'rov keyin ketadi. Ikkinchi bosish — `false`.
  bool confirm() {
    final current = state.valueOrNull;
    if (current == null || !current.canEdit) return false;
    _keepAlive ??= ref.keepAlive();
    _undoTimer = _startTimer(rollCallUndoDelay, () => unawaited(_send()));
    state = AsyncData(current.pending(_clock().add(rollCallUndoDelay)));
    return true;
  }

  /// «Bekor qilish» — faqat oyna ichida (so'rov hali ketmagan). Belgilar saqlanadi.
  bool undo() {
    final current = state.valueOrNull;
    if (current == null || current.phase != RollCallPhase.undoWindow) return false;
    _cancelUndo();
    state = AsyncData(current.editing());
    return true;
  }

  /// Ro'yxatni qayta o'qish (pastga tortish) — faqat tahrirda yoki to'siqda; belgilar saqlanadi.
  Future<ApiFailure?> refresh() async {
    final phase = state.valueOrNull?.phase;
    if (phase != RollCallPhase.editing && phase != RollCallPhase.blocked) return null;
    try {
      final board = await _repository.current();
      _update((current) => current.reloaded(board, arg));
      return null;
    } on ApiFailure catch (failure) {
      return failure;
    }
  }

  Future<void> _send() async {
    _undoTimer = null;
    final current = state.valueOrNull;
    final rollCall = current?.rollCall;
    if (current == null || rollCall == null || current.phase != RollCallPhase.undoWindow) {
      _release();
      return;
    }
    state = AsyncData(current.sending());
    try {
      final confirmed = await _repository.confirm(rollCall.classId, current.marks);
      _update((latest) => latest.sent(confirmed));
    } on ApiFailure catch (failure) {
      await _recover(failure);
    } finally {
      _release();
    }
  }

  Future<void> _recover(ApiFailure failure) async {
    final block = rollCallBlockOf(failure);
    if (block == RollCallBlock.taken || failure is ValidationFailure || _notMineAnymore(failure)) {
      try {
        final board = await _repository.current();
        _update((latest) => latest.reloaded(board, arg, failure: failure));
        return;
      } on ApiFailure {
        // Qayta o'qib bo'lmadi — quyidagi holat (xodim qayta urinadi yoki yangilaydi).
      }
    }
    _update((latest) => block == null ? latest.editing(failure: failure) : latest.blockedBy(block, failure: failure));
  }

  /// Oluvchi almashdi (`403 rollCall.taker`) yoki sinfda bugun 1-dars topilmadi (`404`).
  static bool _notMineAnymore(ApiFailure failure) =>
      isNamedError(failure, 403, AttendanceErrorName.rollCallTaker) ||
      (failure is RequestFailure && failure.statusCode == 404);

  void _update(RollCallState Function(RollCallState current) change) {
    final current = state.valueOrNull;
    if (current != null) state = AsyncData(change(current));
  }

  void _cancelUndo() {
    _undoTimer?.cancel();
    _undoTimer = null;
    _release();
  }

  void _release() {
    _keepAlive?.close();
    _keepAlive = null;
  }
}

final AutoDisposeAsyncNotifierProviderFamily<RollCallController, RollCallState, String> rollCallControllerProvider =
    AsyncNotifierProvider.autoDispose.family<RollCallController, RollCallState, String>(RollCallController.new);
