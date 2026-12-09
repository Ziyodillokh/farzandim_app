// Navbat ekranlari (erta ketish, ziddiyatlar, «Sababli») uchun umumiy holat: ro'yxat va so'rovi ketayotgan yozuvlar.
// Bitta yozuvga bir vaqtda bitta so'rov (ikki marta bosish e'tiborsiz); 409 — ro'yxat serverdan qayta o'qiladi.

import 'package:farzandim_teacher/features/attendance/common/action_result.dart';
import 'package:farzandim_teacher/features/attendance/common/attendance_errors.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

@immutable
final class GuardedList<T> {
  const GuardedList(this.items, {this.busy = const {}});

  final List<T> items;

  /// So'rovi ketayotgan yozuvlar id'lari — tugmalar yopiq, aylanuvchi belgi.
  final Set<String> busy;

  bool isBusy(String id) => busy.contains(id);

  GuardedList<T> withItems(List<T> next) => GuardedList(List.unmodifiable(next), busy: busy);

  GuardedList<T> withBusy(String id, {required bool busy}) => GuardedList(
    items,
    busy: Set.unmodifiable(busy ? {...this.busy, id} : this.busy.where((item) => item != id)),
  );
}

/// Umumiy xato xaritasi: qayta tasdiq bekor qilindi, telefon sanasidan tashqarida, boshqa joyda hal qilingan, xato.
ActionResult<R> actionResultOf<R>(ApiFailure failure) {
  if (failure is StepUpCancelledFailure) return ActionCancelled<R>();
  if (isOutsideMobileWindow(failure)) return ActionOutsideWindow<R>();
  if (isAlreadyHandled(failure)) return ActionStale<R>();
  return ActionFailed<R>(failure);
}

abstract class GuardedListController<T> extends AutoDisposeAsyncNotifier<GuardedList<T>> {
  String idOf(T item);

  /// Serverdan ro'yxat (repozitoriy `build()` da olinadi).
  Future<List<T>> fetch();

  @override
  Future<GuardedList<T>> build() async => GuardedList(List.unmodifiable(await fetch()));

  T? itemById(String id) {
    for (final item in state.valueOrNull?.items ?? <T>[]) {
      if (idOf(item) == id) return item;
    }
    return null;
  }

  /// Qayta o'qish (pastga tortish, 409 dan keyin). Ketayotgan so'rovlar belgisi saqlanadi; xato — eski ro'yxat qoladi
  /// va xato qaytariladi.
  Future<ApiFailure?> refresh() async {
    try {
      final items = await fetch();
      applyChange((list) => list.withItems(items));
      return null;
    } on ApiFailure catch (failure) {
      return failure;
    }
  }

  /// [id] bo'yicha bitta amal: ro'yxatda yo'q — `notFound`; ketayotgan bo'lsa — `busy`. 409 da ro'yxat yangilanadi va
  /// joriy yozuv `ActionStale.current` da qaytadi.
  @protected
  Future<ActionResult<T>> guarded(String id, Future<T> Function(T item) action) async {
    final item = itemById(id);
    if (item == null) return ActionSkipped<T>(ActionSkip.notFound);
    if (state.requireValue.isBusy(id)) return ActionSkipped<T>(ActionSkip.busy);
    applyChange((list) => list.withBusy(id, busy: true));
    try {
      return ActionDone<T>(await action(item));
    } on ApiFailure catch (failure) {
      final result = actionResultOf<T>(failure);
      if (result is! ActionStale<T>) return result;
      await refresh();
      return ActionStale<T>(itemById(id));
    } finally {
      applyChange((list) => list.withBusy(id, busy: false));
    }
  }

  @protected
  void replace(T item) => applyChange(
    (list) => list.withItems([for (final existing in list.items) idOf(existing) == idOf(item) ? item : existing]),
  );

  @protected
  void remove(String id) =>
      applyChange((list) => list.withItems(list.items.where((existing) => idOf(existing) != id).toList()));

  /// Eng so'nggi holatga qo'llanadi (so'rov davomida boshqa yangilanishlar yo'qolmaydi).
  @protected
  void applyChange(GuardedList<T> Function(GuardedList<T> list) change) {
    final current = state.valueOrNull;
    if (current != null) state = AsyncData(change(current));
  }
}
