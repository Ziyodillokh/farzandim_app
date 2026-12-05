// Ilova qulfi (TZ U04): yangi ulangan xodim PIN o'rnatadi; ilova noldan ochilganda va fonda 5 daqiqa turgach qulflanadi.
// 10-xato PIN'dan keyin sessiya serverda yopiladi va telefon tozalanadi. Xavfsiz tomonga og'adi:
// - ombor o'qilmasa — qulf ekrani (keyin qayta o'qiladi);
// - sessiya bor-u, qulf yozuvi yo'q yoki buzilgan — telefon tozalanadi (yozuvni yo'qotib, yangi PIN qo'yib bo'lmaydi);
// - PIN o'rnatish faqat yangi ulanishda (`PendingPin`) yoki shu daqiqada PIN tasdiqlangandan keyin.

import 'dart:async';

import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/core/lock/lock_store.dart';
import 'package:farzandim_teacher/core/lock/pin_hash.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

enum LockStatus {
  /// Xodim ulanmagan — qulf yo'q.
  off,

  /// Yangi ulanish: PIN o'rnatish.
  setup,

  /// Qulf ekrani.
  locked,

  /// Ilova ochiq.
  unlocked,
}

@immutable
final class AppLockState {
  const AppLockState(this.status, {this.failures = 0});

  final LockStatus status;

  /// Ketma-ket xato PIN'lar (ekranda qolgan urinishlar uchun).
  final int failures;

  int get remainingAttempts => PinPolicy.maxFailures - failures;
}

/// Ishga tushishda ombordagi qulf yozuvi (`bootstrap()` o'qiydi; sessiya bo'lgandagina ahamiyatli).
enum LockBoot { pending, pinSet, exhausted, missing, unreadable }

enum PinCheck {
  accepted,
  rejected,

  /// Urinishlar tugadi yoki yozuv yo'qolgan — sessiya yopildi, telefon tozalandi.
  wiped,

  /// Omborni o'qib / yozib bo'lmadi yoki boshqa tekshiruv ketmoqda — urinish hisoblanmadi.
  unavailable,
}

/// Vaqt manbalari: devor soati va monoton soat. Android'da monoton soat telefon uxlaganda to'xtaydi, devor soatini
/// esa foydalanuvchi o'zgartirishi mumkin — fon vaqti ikkalasi bilan o'lchanadi.
class LockClock {
  LockClock({DateTime Function()? now, Duration Function()? uptime})
    : _now = now ?? DateTime.now,
      _uptime = uptime ?? _processUptime;

  static final Stopwatch _stopwatch = Stopwatch()..start();
  static Duration _processUptime() => _stopwatch.elapsed;

  final DateTime Function() _now;
  final Duration Function() _uptime;

  DateTime now() => _now();
  Duration uptime() => _uptime();
}

final lockStoreProvider = Provider<LockStore>((ref) => throw UnimplementedError('bootstrap() beradi'));
final initialLockProvider = Provider<LockBoot>((ref) => LockBoot.missing);
final pinHasherProvider = Provider<PinHasher>((ref) => const PinHasher());
final lockClockProvider = Provider<LockClock>((ref) => LockClock());

final lockControllerProvider = NotifierProvider<LockController, AppLockState>(LockController.new);

class LockController extends Notifier<AppLockState> {
  static const backgroundTimeout = Duration(minutes: 5);

  /// PIN almashtirish: hozirgi PIN shuncha vaqt ichida tasdiqlangan bo'lishi kerak.
  static const _changeWindow = Duration(minutes: 2);
  static const _wipeRevokeTimeout = Duration(seconds: 5);

  DateTime? _hiddenAt;
  Duration? _hiddenUptime;
  Duration? _verifiedAt;
  bool _checking = false;

  LockStore get _store => ref.read(lockStoreProvider);
  LockClock get _clock => ref.read(lockClockProvider);

  @override
  AppLockState build() {
    ref.listen(appGateProvider, (previous, gate) {
      if (previous?.signedIn == gate.signedIn) return;
      if (!gate.signedIn) {
        _forget();
        state = const AppLockState(LockStatus.off);
      } else if (gate.freshSignIn) {
        state = const AppLockState(LockStatus.setup);
        unawaited(_markPending());
      } else {
        // Kech topilgan sessiya (ishga tushishda ombor o'qilmagan edi): ombordagi yozuv aniqlanguncha — qulf.
        state = const AppLockState(LockStatus.locked);
        unawaited(_resolveStored());
      }
    });
    if (!ref.read(appGateProvider).signedIn) return const AppLockState(LockStatus.off);
    return switch (ref.read(initialLockProvider)) {
      LockBoot.pending => const AppLockState(LockStatus.setup),
      LockBoot.pinSet || LockBoot.unreadable => const AppLockState(LockStatus.locked),
      LockBoot.exhausted => _wipeOnStart(SessionEndReason.lockFailed),
      LockBoot.missing => _wipeOnStart(SessionEndReason.lockUnavailable),
    };
  }

  AppLockState _wipeOnStart(SessionEndReason reason) {
    scheduleMicrotask(() => unawaited(_wipe(reason)));
    return const AppLockState(LockStatus.locked, failures: PinPolicy.maxFailures);
  }

  Future<void> _markPending() async {
    try {
      await _store.write(const PendingPin());
    } on Object catch (error) {
      // PIN baribir so'raladi; ilova hozir yopilsa — keyingi ochilishda yozuv yo'q, telefon tozalanadi.
      debugPrint('ustoz: lock pending mark failed — ${error.runtimeType}');
    }
  }

  Future<void> _resolveStored() async {
    final LockEntry? entry;
    try {
      entry = await _store.read();
    } on FormatException {
      if (state.status == LockStatus.locked) await _wipe(SessionEndReason.lockUnavailable);
      return;
    } on Object catch (error) {
      debugPrint('ustoz: lock store unreadable — ${error.runtimeType}');
      return;
    }
    if (state.status != LockStatus.locked) return;
    switch (entry) {
      case null:
        await _wipe(SessionEndReason.lockUnavailable);
      case PendingPin():
        state = const AppLockState(LockStatus.setup);
      case LockRecord(:final failures) when failures >= PinPolicy.maxFailures:
        await _wipe(SessionEndReason.lockFailed);
      case LockRecord(:final failures):
        state = AppLockState(LockStatus.locked, failures: failures);
    }
  }

  /// Yangi PIN: yangi ulanishda yoki «PIN almashtirish» da (hozirgi PIN yaqinda tasdiqlangan). Oson PIN —
  /// [ArgumentError]; ruxsatsiz holat — [StateError]; ombor xatosi o'tadi.
  Future<void> createPin(String pin) async {
    if (PinPolicy.isWeak(pin)) throw ArgumentError.value('***', 'pin', 'weak');
    if (state.status != LockStatus.setup && !_recentlyVerified) throw StateError('PIN change needs verification');
    final hasher = ref.read(pinHasherProvider);
    final salt = hasher.newSalt();
    final hash = await hasher.hash(pin, salt);
    // Hisob paytida sessiya tugagan bo'lishi mumkin — tozalangan telefonga yozuv qaytmasin.
    if (state.status == LockStatus.off) return;
    await _store.write(LockRecord(salt: salt, hash: hash, iterations: hasher.iterations));
    _verifiedAt = null;
    state = const AppLockState(LockStatus.unlocked);
  }

  bool get _recentlyVerified {
    final verifiedAt = _verifiedAt;
    return state.status == LockStatus.unlocked && verifiedAt != null && _clock.uptime() - verifiedAt <= _changeWindow;
  }

  /// Qulfni ochish va muhim amaldan oldingi tasdiq (bitta hisoblagich). Bir vaqtda bitta tekshiruv — ikkinchisi
  /// `unavailable` (boshqa PIN uchun birinchisining natijasi qaytmasin).
  Future<PinCheck> check(String pin) async {
    if (_checking) return PinCheck.unavailable;
    _checking = true;
    try {
      return await _check(pin);
    } finally {
      _checking = false;
    }
  }

  Future<PinCheck> _check(String pin) async {
    final LockRecord record;
    final int attempt;
    try {
      final entry = await _store.read();
      switch (entry) {
        case null:
          await _wipe(SessionEndReason.lockUnavailable);
          return PinCheck.wiped;
        case PendingPin():
          state = const AppLockState(LockStatus.setup);
          return PinCheck.unavailable;
        case LockRecord(:final failures) when failures >= PinPolicy.maxFailures:
          // Urinishlar tugagan (tozalash chala qolgan) — PIN endi tekshirilmaydi.
          await _wipe(SessionEndReason.lockFailed);
          return PinCheck.wiped;
        case final LockRecord stored:
          record = stored;
      }
      // Urinish tekshiruvdan OLDIN yoziladi — tekshiruv paytida ilovani yopib, hisoblagichni chetlab bo'lmaydi.
      attempt = record.failures + 1;
      await _store.write(record.withFailures(attempt));
    } on FormatException {
      await _wipe(SessionEndReason.lockUnavailable);
      return PinCheck.wiped;
    } on Object catch (error) {
      debugPrint('ustoz: lock store unavailable — ${error.runtimeType}');
      return PinCheck.unavailable;
    }
    final hash = await ref.read(pinHasherProvider).hash(pin, record.salt, iterations: record.iterations);
    if (state.status == LockStatus.off) return PinCheck.unavailable;
    if (constantTimeEquals(hash, record.hash)) {
      await _resetFailures(record);
      _verifiedAt = _clock.uptime();
      state = const AppLockState(LockStatus.unlocked);
      return PinCheck.accepted;
    }
    if (attempt >= PinPolicy.maxFailures) {
      await _wipe(SessionEndReason.lockFailed);
      return PinCheck.wiped;
    }
    state = AppLockState(state.status, failures: attempt);
    return PinCheck.rejected;
  }

  Future<void> _resetFailures(LockRecord record) async {
    try {
      await _store.write(record.withFailures(0));
    } on Object catch (error) {
      // To'g'ri PIN qabul qilinadi; hisoblagich keyingi muvaffaqiyatli kirishda tozalanadi.
      debugPrint('ustoz: lock failures not reset — ${error.runtimeType}');
    }
  }

  /// «PIN kodni unutdim»: telefon tozalanadi, xodim qayta ulanadi (kod yoki login bilan).
  Future<void> forgetPin() => ref.read(parvozCoreProvider).session.signOut();

  /// Sessiya serverda yopiladi (tarmoq bo'lsa) va telefon tozalanadi. Qulf yozuvi har holda o'chiriladi: sessiya qolib
  /// ketsa ham, keyingi ochilishda «yozuv yo'q» — yana tozalanadi.
  Future<void> _wipe(SessionEndReason reason) async {
    final session = ref.read(parvozCoreProvider).session;
    try {
      await session.signOut(reason: reason, timeout: _wipeRevokeTimeout);
    } on Object catch (error) {
      debugPrint('ustoz: lock sign-out failed — ${error.runtimeType}');
      try {
        await session.endSession(reason);
      } on Object catch (error) {
        debugPrint('ustoz: lock wipe failed — ${error.runtimeType}');
      }
    } finally {
      try {
        await _store.clear();
      } on Object catch (error) {
        debugPrint('ustoz: lock record not cleared — ${error.runtimeType}');
      }
    }
  }

  /// Ilova ko'rinmay qoldi (fon, boshqa ilova).
  void onHidden() {
    if (state.status != LockStatus.unlocked) return;
    _hiddenAt = _clock.now();
    _hiddenUptime = _clock.uptime();
  }

  /// Ilova qaytdi: fonda [backgroundTimeout] dan ko'p turgan bo'lsa (yoki soat orqaga surilgan bo'lsa) — qulf.
  void onShown() {
    final hiddenAt = _hiddenAt;
    final hiddenUptime = _hiddenUptime;
    _hiddenAt = null;
    _hiddenUptime = null;
    if (state.status != LockStatus.unlocked || hiddenAt == null || hiddenUptime == null) return;
    final wall = _clock.now().difference(hiddenAt);
    final monotonic = _clock.uptime() - hiddenUptime;
    if (wall.isNegative || wall >= backgroundTimeout || monotonic >= backgroundTimeout) {
      _verifiedAt = null;
      state = const AppLockState(LockStatus.locked);
    }
  }

  void _forget() {
    _hiddenAt = null;
    _hiddenUptime = null;
    _verifiedAt = null;
  }
}
