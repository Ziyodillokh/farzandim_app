// Ilova qulfi (TZ U04): yangi ulangan xodim PIN o'rnatadi (va xohlasa kuchli biometriyani yoqadi); ilova noldan
// ochilganda va fonda 5 daqiqa turgach qulflanadi. 10-xato PIN'dan keyin sessiya serverda yopiladi va telefon
// tozalanadi. Xavfsiz tomonga og'adi:
// - ombor o'qilmasa — qulf ekrani (keyin qayta o'qiladi);
// - sessiya bor-u, qulf yozuvi yo'q yoki buzilgan — telefon tozalanadi (yozuvni yo'qotib, yangi PIN qo'yib bo'lmaydi);
// - PIN o'rnatish faqat yangi ulanishda (`PendingPin`) yoki shu daqiqada PIN tasdiqlangandan keyin;
// - urinishlar tugagan bo'lsa biometriya ham ochmaydi; barmoq izlari o'zgarsa biometriya o'chadi — PIN.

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

  /// PIN o'rnatildi: kuchli biometriyani yoqish taklifi.
  biometricOffer,

  /// Qulf ekrani.
  locked,

  /// Ilova ochiq.
  unlocked,
}

@immutable
final class AppLockState {
  const AppLockState(this.status, {this.failures = 0, this.biometrics = false});

  final LockStatus status;

  /// Ketma-ket xato PIN'lar (ekranda qolgan urinishlar uchun).
  final int failures;

  /// Qulfni barmoq izi / yuz bilan ochish yoqilgan.
  final bool biometrics;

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
final biometricGateProvider = Provider<BiometricGate>((ref) => PlatformBiometricGate());

final lockControllerProvider = NotifierProvider<LockController, AppLockState>(LockController.new);

class LockController extends Notifier<AppLockState> {
  static const backgroundTimeout = Duration(minutes: 5);
  static const biometricText = BiometricPromptText(
    title: 'Parvoz Employees',
    subtitle: 'Ilovani ochish',
    cancel: 'PIN kod',
  );

  /// Xavfsizlik sozlamasini o'zgartirish (PIN almashtirish, biometriyani yoqish): hozirgi PIN shuncha vaqt ichida
  /// tasdiqlangan bo'lishi kerak; tasdiq bir marta ishlatiladi.
  static const _changeWindow = Duration(minutes: 2);
  static const _wipeRevokeTimeout = Duration(seconds: 5);

  /// Biometriya oynasi javobi shuncha kutiladi — native tomon javob bermay qolsa ham PIN klaviaturasi bloklanmaydi.
  static const _promptTimeout = Duration(minutes: 2);

  DateTime? _hiddenAt;
  Duration? _hiddenUptime;
  Duration? _verifiedAt;
  bool _checking = false;

  LockStore get _store => ref.read(lockStoreProvider);
  LockClock get _clock => ref.read(lockClockProvider);
  BiometricGate get _biometrics => ref.read(biometricGateProvider);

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
      LockBoot.pinSet => _lockedThenResolve(),
      LockBoot.unreadable => const AppLockState(LockStatus.locked),
      LockBoot.exhausted => _wipeOnStart(SessionEndReason.lockFailed),
      LockBoot.missing => _wipeOnStart(SessionEndReason.lockUnavailable),
    };
  }

  /// Qulf darhol; biometriya yoqilganmi — ombordan (qulf ekrani uni bilgach tugmani ko'rsatadi).
  AppLockState _lockedThenResolve() {
    scheduleMicrotask(() => unawaited(_resolveStored()));
    return const AppLockState(LockStatus.locked);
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
      case LockRecord(:final failures, :final biometrics):
        state = AppLockState(LockStatus.locked, failures: failures, biometrics: biometrics);
    }
  }

  /// Yangi PIN: yangi ulanishda yoki «PIN almashtirish» da (hozirgi PIN yaqinda tasdiqlangan). Oson PIN —
  /// [ArgumentError]; ruxsatsiz holat — [StateError]; ombor xatosi o'tadi. Yangi ulanishda, telefonda kuchli
  /// biometriya bo'lsa — yoqish taklifi.
  Future<void> createPin(String pin) async {
    if (PinPolicy.isWeak(pin)) throw ArgumentError.value('***', 'pin', 'weak');
    final fresh = state.status == LockStatus.setup;
    if (!fresh && !_recentlyVerified) throw StateError('PIN change needs verification');
    final keepBiometrics = !fresh && state.biometrics;
    final hasher = ref.read(pinHasherProvider);
    final salt = hasher.newSalt();
    final hash = await hasher.hash(pin, salt);
    // Hisob paytida sessiya tugagan bo'lishi mumkin — tozalangan telefonga yozuv qaytmasin.
    if (state.status == LockStatus.off) return;
    await _store.write(
      LockRecord(salt: salt, hash: hash, iterations: hasher.iterations, biometrics: keepBiometrics),
    );
    _verifiedAt = null;
    final offer = fresh && await _biometrics.availability() == BiometricAvailability.available;
    if (state.status == LockStatus.off) return;
    state = AppLockState(offer ? LockStatus.biometricOffer : LockStatus.unlocked, biometrics: keepBiometrics);
  }

  bool get _recentlyVerified {
    final verifiedAt = _verifiedAt;
    return state.status == LockStatus.unlocked && verifiedAt != null && _clock.uptime() - verifiedAt <= _changeWindow;
  }

  /// Qulfni ochish va muhim amaldan oldingi tasdiq (bitta hisoblagich). Bir vaqtda bitta tekshiruv — ikkinchisi
  /// `unavailable` (boshqa PIN uchun birinchisining natijasi qaytmasin).
  Future<PinCheck> check(String pin) => _exclusive(PinCheck.unavailable, () => _check(pin));

  Future<T> _exclusive<T>(T busy, Future<T> Function() work) async {
    if (_checking) return busy;
    _checking = true;
    try {
      return await work();
    } finally {
      _checking = false;
    }
  }

  /// Ombordagi PIN yozuvi. Yozuv yo'q / buzilgan / urinishlar tugagan — tozalanadi, `null`; o'qib bo'lmasa — istisno.
  Future<LockRecord?> _usableRecord() async {
    final LockEntry? entry;
    try {
      entry = await _store.read();
    } on FormatException {
      await _wipe(SessionEndReason.lockUnavailable);
      return null;
    }
    switch (entry) {
      case null:
        await _wipe(SessionEndReason.lockUnavailable);
        return null;
      case PendingPin():
        state = const AppLockState(LockStatus.setup);
        return null;
      case LockRecord(:final failures) when failures >= PinPolicy.maxFailures:
        // Urinishlar tugagan (tozalash chala qolgan) — endi hech narsa bilan ochilmaydi.
        await _wipe(SessionEndReason.lockFailed);
        return null;
      case final LockRecord record:
        return record;
    }
  }

  Future<PinCheck> _check(String pin) async {
    final LockRecord record;
    final int attempt;
    try {
      final usable = await _usableRecord();
      if (usable == null) return state.status == LockStatus.setup ? PinCheck.unavailable : PinCheck.wiped;
      record = usable;
      // Urinish tekshiruvdan OLDIN yoziladi — tekshiruv paytida ilovani yopib, hisoblagichni chetlab bo'lmaydi.
      attempt = record.failures + 1;
      await _store.write(record.withFailures(attempt));
    } on Object catch (error) {
      debugPrint('ustoz: lock store unavailable — ${error.runtimeType}');
      return PinCheck.unavailable;
    }
    final hash = await ref.read(pinHasherProvider).hash(pin, record.salt, iterations: record.iterations);
    if (state.status == LockStatus.off) return PinCheck.unavailable;
    if (constantTimeEquals(hash, record.hash)) {
      await _accept(record);
      return PinCheck.accepted;
    }
    if (attempt >= PinPolicy.maxFailures) {
      await _wipe(SessionEndReason.lockFailed);
      return PinCheck.wiped;
    }
    state = AppLockState(state.status, failures: attempt, biometrics: record.biometrics);
    return PinCheck.rejected;
  }

  Future<void> _accept(LockRecord record) async {
    try {
      // Tekshiruv (biometriya oynasi) davomida yozuv o'zgargan yoki tozalangan bo'lishi mumkin — eskisi qaytarilmaydi.
      final current = await _store.read();
      if (current is LockRecord && constantTimeEquals(current.hash, record.hash)) {
        await _store.write(current.withFailures(0));
      }
    } on Object catch (error) {
      // Qabul qilinadi; hisoblagich keyingi muvaffaqiyatli kirishda tozalanadi.
      debugPrint('ustoz: lock failures not reset — ${error.runtimeType}');
    }
    _verifiedAt = _clock.uptime();
    state = AppLockState(LockStatus.unlocked, biometrics: record.biometrics);
  }

  /// Qulfni (yoki muhim amalni) barmoq izi / yuz bilan ochish. Ro'yxat o'zgargan — biometriya o'chadi, PIN qoladi.
  Future<BiometricResult> unlockWithBiometrics() => _exclusive(BiometricResult.unavailable, () async {
    final LockRecord? record;
    try {
      record = await _usableRecord();
    } on Object catch (error) {
      debugPrint('ustoz: lock store unavailable — ${error.runtimeType}');
      return BiometricResult.unavailable;
    }
    if (record == null) return BiometricResult.unavailable;
    if (!record.biometrics) return BiometricResult.invalidated;
    final result = await _biometrics
        .authenticate(biometricText)
        .timeout(_promptTimeout, onTimeout: () => BiometricResult.cancelled);
    if (state.status == LockStatus.off) return BiometricResult.unavailable;
    switch (result) {
      case BiometricResult.success:
        await _accept(record);
      case BiometricResult.invalidated:
        await _setBiometricsFlag(record, enabled: false);
      case BiometricResult.cancelled || BiometricResult.lockout || BiometricResult.unavailable:
        break;
    }
    return result;
  });

  /// Biometriyani yoqish: PIN o'rnatilgandan keyingi taklifda yoki PIN tasdiqlangandan keyin (Profil).
  Future<BiometricResult> enableBiometrics() {
    final started = state.status;
    final offer = started == LockStatus.biometricOffer;
    if (!offer && !_recentlyVerified) throw StateError('Enabling biometrics needs verification');
    _verifiedAt = null;
    return _exclusive(BiometricResult.unavailable, () async {
      final result = await _biometrics
          .enable(biometricText)
          .timeout(_promptTimeout, onTimeout: () => BiometricResult.cancelled);
      final enabled = result == BiometricResult.success && await _saveBiometricsEnabled();
      if (state.status == LockStatus.off) return BiometricResult.unavailable;
      final biometrics = enabled || (!offer && state.biometrics);
      // Oyna ochiq turganda holat o'zgargan bo'lsa (masalan, fonda 5 daqiqadan keyin qulf) — ochib yuborilmaydi.
      state = state.status == started
          ? AppLockState(LockStatus.unlocked, biometrics: biometrics)
          : AppLockState(state.status, failures: state.failures, biometrics: biometrics);
      if (result == BiometricResult.success && !enabled) return BiometricResult.unavailable;
      return result;
    });
  }

  /// Kalit yaratildi — yozuvda belgilanadi. Yozib bo'lmasa kalit ham o'chiriladi (yarim yoqilgan holat qolmasin).
  Future<bool> _saveBiometricsEnabled() async {
    try {
      final entry = await _store.read();
      if (entry is LockRecord) {
        await _store.write(entry.withBiometrics(enabled: true));
        return true;
      }
    } on Object catch (error) {
      debugPrint('ustoz: biometric flag not saved — ${error.runtimeType}');
    }
    try {
      await _biometrics.disable();
    } on Object catch (error) {
      debugPrint('ustoz: biometric key not deleted — ${error.runtimeType}');
    }
    return false;
  }

  /// Taklifdan voz kechish («Keyinroq»).
  void skipBiometricOffer() {
    if (state.status == LockStatus.biometricOffer) state = const AppLockState(LockStatus.unlocked);
  }

  /// Biometriyani o'chirish (Profil). Kalit o'chiriladi; PIN o'zgarmaydi.
  Future<void> disableBiometrics() async {
    try {
      await _biometrics.disable();
    } on Object catch (error) {
      debugPrint('ustoz: biometric key not deleted — ${error.runtimeType}');
    }
    try {
      final entry = await _store.read();
      if (entry is LockRecord) await _setBiometricsFlag(entry, enabled: false);
    } on Object catch (error) {
      debugPrint('ustoz: lock store unavailable — ${error.runtimeType}');
      state = AppLockState(state.status, failures: state.failures);
    }
  }

  Future<void> _setBiometricsFlag(LockRecord record, {required bool enabled}) async {
    try {
      await _store.write(record.withBiometrics(enabled: enabled));
    } on Object catch (error) {
      debugPrint('ustoz: biometric flag not saved — ${error.runtimeType}');
    }
    state = AppLockState(state.status, failures: state.failures, biometrics: enabled);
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
      state = AppLockState(LockStatus.locked, biometrics: state.biometrics);
    }
  }

  void _forget() {
    _hiddenAt = null;
    _hiddenUptime = null;
    _verifiedAt = null;
  }
}
