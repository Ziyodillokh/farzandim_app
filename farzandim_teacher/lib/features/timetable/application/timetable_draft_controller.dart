// Sinf jadvali qoralamasi (rahbar «Dars jadvali»): tahrirlar avval telefonda (qoralama), «Saqlash» — butun hafta bitta
// `PUT` bilan. Saqlashdan oldin ilovaning o'zi tekshiradi; server 400 qaytarsa — xato kataklarga bog'lanadi. Saqlangach
// qoralama server javobidan qayta quriladi (o'qituvchilar ham server aniqlagani bilan).

import 'package:farzandim_teacher/features/timetable/data/timetable_repository.dart';
import 'package:farzandim_teacher/features/timetable/domain/class_timetable.dart';
import 'package:farzandim_teacher/features/timetable/domain/timetable_grid.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

@immutable
final class TimetableDraft {
  TimetableDraft({
    required this.saved,
    required this.savedGrid,
    required this.grid,
    this.errors = const {},
    this.saving = false,
  });

  factory TimetableDraft.of(ClassTimetable timetable) {
    final grid = gridOf(timetable);
    return TimetableDraft(saved: timetable, savedGrid: grid, grid: grid);
  }

  /// Serverdagi jadval (o'qituvchilar, smena, sinf o'qituvchilari).
  final ClassTimetable saved;
  final Grid savedGrid;

  /// Qoralama.
  final Grid grid;

  /// Katak → xato (ilova tekshiruvi yoki server 400).
  final Map<String, CellError> errors;
  final bool saving;

  ShiftInfo get shift => saved.shift;

  /// Saqlanmagan o'zgargan kataklar.
  late final Set<String> changed = changedCells(savedGrid, grid);

  bool get dirty => changed.isNotEmpty;

  /// Katakda ko'rsatiladigan o'qituvchi: o'zgarmagan saqlangan katak — server aniqlagani (avtomatik ham); aks holda
  /// tanlangani yoki yozilgan ism. Bo'sh — o'qituvchi belgilanmagan.
  String teacherNameAt(int weekday, int periodNo) {
    final key = cellKey(weekday, periodNo);
    final cell = grid[key];
    if (cell == null) return '';
    if (!changed.contains(key)) {
      final resolved = saved.lessonAt(weekday, periodNo)?.teacher?.fullName;
      if (resolved != null) return resolved;
    }
    return cell.teacherName;
  }

  /// O'zgarmagan katakning server aniqlagan o'qituvchisi (tahrirda boshlang'ich tanlov).
  LessonTeacher? resolvedTeacherAt(int weekday, int periodNo) {
    final key = cellKey(weekday, periodNo);
    return changed.contains(key) ? null : saved.lessonAt(weekday, periodNo)?.teacher;
  }

  TimetableDraft copyWith({Grid? grid, Map<String, CellError>? errors, bool? saving}) => TimetableDraft(
    saved: saved,
    savedGrid: savedGrid,
    grid: grid ?? this.grid,
    errors: errors ?? this.errors,
    saving: saving ?? this.saving,
  );
}

/// Saqlash natijasi.
sealed class SaveOutcome {
  const SaveOutcome();
}

/// Saqlandi; [sync] — jadvaldan qo'shilgan / tugatilgan dars yuklamalari.
final class SaveDone extends SaveOutcome {
  const SaveDone(this.sync);

  final TeachingSync sync;
}

/// O'zgarish yo'q yoki saqlash ketmoqda.
final class SaveSkipped extends SaveOutcome {
  const SaveSkipped();
}

/// Kataklarda xato (ilova tekshiruvi yoki server 400): [firstKey] — birinchi xatoli katak; [unmapped] — server xabarining
/// bir qismi katakka bog'lanmadi.
final class SaveInvalid extends SaveOutcome {
  const SaveInvalid({required this.firstKey, this.unmapped = false});

  final String? firstKey;
  final bool unmapped;
}

final class SaveFailed extends SaveOutcome {
  const SaveFailed(this.failure);

  final ApiFailure failure;
}

class TimetableDraftController extends AutoDisposeFamilyAsyncNotifier<TimetableDraft, String> {
  @override
  Future<TimetableDraft> build(String arg) async =>
      TimetableDraft.of(await ref.watch(timetableRepositoryProvider).timetable(arg));

  void editCell(int weekday, int periodNo, CellValue? value) => _edit((draft) {
    final key = cellKey(weekday, periodNo);
    return draft.copyWith(
      grid: setCell(draft.grid, weekday, periodNo, value),
      errors: Map.unmodifiable({...draft.errors}..remove(key)),
    );
  });

  void copyDayTo({required int from, required int to}) => _edit((draft) {
    final periods = draft.shift.periodNos;
    return draft.copyWith(
      grid: copyDay(draft.grid, from: from, to: to, periodNos: periods),
      errors: Map.unmodifiable({
        for (final MapEntry(:key, :value) in draft.errors.entries)
          if (parseCellKey(key)?.weekday != to) key: value,
      }),
    );
  });

  /// «Bekor qilish»: qoralama saqlangan holatga qaytadi.
  void discard() => _edit((draft) => draft.copyWith(grid: draft.savedGrid, errors: const {}));

  /// Serverdan qayta o'qish (faqat saqlanmagan o'zgarish bo'lmasa — qoralama yo'qolmasin).
  Future<void> reload() async {
    final current = state.valueOrNull;
    if (current != null && (current.dirty || current.saving)) return;
    try {
      state = AsyncData(TimetableDraft.of(await ref.read(timetableRepositoryProvider).timetable(arg)));
    } on ApiFailure catch (failure, stack) {
      if (current == null) state = AsyncError(failure, stack);
    }
  }

  Future<SaveOutcome> save() async {
    final draft = state.valueOrNull;
    if (draft == null || draft.saving || !draft.dirty) return const SaveSkipped();
    final invalid = validateGrid(draft.grid, draft.shift);
    if (invalid.isNotEmpty) {
      state = AsyncData(draft.copyWith(errors: Map.unmodifiable(invalid)));
      return SaveInvalid(firstKey: _first(draft, invalid.keys));
    }
    final payload = lessonsPayload(draft.grid, draft.shift);
    state = AsyncData(draft.copyWith(saving: true, errors: const {}));
    try {
      final result = await ref.read(timetableRepositoryProvider).replace(arg, payload.lessons);
      state = AsyncData(TimetableDraft.of(result.timetable));
      return SaveDone(result.sync);
    } on ValidationFailure catch (failure) {
      final message = failure.field == null ? failure.message : '${failure.field}: ${failure.message}';
      final mapped = mapSaveError(message, payload.slots);
      _settle((current) => current.copyWith(saving: false, errors: mapped.cells));
      return SaveInvalid(firstKey: _first(draft, mapped.cells.keys), unmapped: mapped.hasUnmapped);
    } on ApiFailure catch (failure) {
      _settle((current) => current.copyWith(saving: false));
      return SaveFailed(failure);
    }
  }

  /// Hafta tartibida birinchi xatoli katak.
  String? _first(TimetableDraft draft, Iterable<String> keys) {
    final wanted = keys.toSet();
    for (final weekday in draft.shift.weekdays) {
      for (final no in draft.shift.periodNos) {
        if (wanted.contains(cellKey(weekday, no))) return cellKey(weekday, no);
      }
    }
    return wanted.firstOrNull;
  }

  void _edit(TimetableDraft Function(TimetableDraft draft) change) {
    final current = state.valueOrNull;
    if (current == null || current.saving) return;
    state = AsyncData(change(current));
  }

  void _settle(TimetableDraft Function(TimetableDraft draft) change) {
    final current = state.valueOrNull;
    if (current != null) state = AsyncData(change(current));
  }
}

final AutoDisposeAsyncNotifierProviderFamily<TimetableDraftController, TimetableDraft, String> timetableDraftProvider =
    AsyncNotifierProvider.autoDispose.family<TimetableDraftController, TimetableDraft, String>(
      TimetableDraftController.new,
    );
