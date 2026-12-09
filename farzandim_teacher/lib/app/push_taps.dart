// Bosilgan push → ilova ichidagi ekran. Ilova fonda (`onMessageOpenedApp`) yoki yopiq (`getInitialMessage`) turganda
// bosilgan bildirishnomaning manzili (`core/push/push_routes.dart`) navbatga qo'yiladi va faqat xodim ulangan, to'siq va
// majburiy yangilash yo'q, ilova qulfi ochiq va ilova oldingi planda bo'lganda ochiladi (`UstozApp`): qulf ustidan hech
// narsa ochilmaydi — PIN dan keyin xodim o'sha ekranga tushadi. Oldingi planda kelgan xabar ekranni almashtirmaydi.

import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/core/push/push_routes.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Bosilgan push manzili ochilishi mumkinmi: ulangan, to'siq va yangilash yo'q, qulf ochiq, ilova oldingi planda
/// (fondan qaytishda qulf avval o'z qoidasini qo'llaydi — `onShow` `onResume` dan oldin keladi).
bool canOpenPushTarget({required AppGate gate, required LockStatus lock, required AppLifecycleState? lifecycle}) =>
    gate.signedIn &&
    gate.blockCode == null &&
    gate.update == null &&
    lock == LockStatus.unlocked &&
    (lifecycle == null || lifecycle == AppLifecycleState.resumed);

/// Ochilishini kutayotgan push manzili (bittasi — oxirgi bosilgani).
class PushTaps {
  final ValueNotifier<String?> _pending = ValueNotifier(null);

  ValueListenable<String?> get pending => _pending;

  /// `PushController` dan: bosilgan push ma'lum manzilga olib borsa — navbatga.
  void open(PushOpen push) {
    final route = pushRoute(push.data);
    if (route != null) _pending.value = route;
  }

  void clear() => _pending.value = null;

  void dispose() => _pending.dispose();
}

/// `bootstrap()` `PushController` bilan bir xil nusxani beradi; push o'chiq build'da (va testlarda) — bo'sh navbat.
final pushTapsProvider = Provider<PushTaps>((ref) {
  final taps = PushTaps();
  ref.onDispose(taps.dispose);
  return taps;
});
