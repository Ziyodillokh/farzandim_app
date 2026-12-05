// Ilovaning o'z tozalash qadamlari (TZ U06) — `parvoz_core` qadamlaridan (sessiya, qurilma kaliti) keyin. Bir joyda:
// `bootstrap()` ham, fon push ishlovchisi (`onBackgroundPush`) ham shuni chaqiradi — ikkalasida bir xil tozalanadi.

import 'package:farzandim_teacher/core/lock/lock_store.dart';
import 'package:parvoz_core/parvoz_core.dart';

void registerAppWipeSteps(ParvozCore core, {required LockStore lockStore, required BiometricGate biometrics}) {
  core.wipe
    ..register('app-biometric', biometrics.disable)
    // Oxirida: qolgan qadamlardan biri bajarilmasa ham, «yozuv yo'q» keyingi ochilishda yana tozalashga olib keladi.
    ..register('app-lock', lockStore.clear);
}
