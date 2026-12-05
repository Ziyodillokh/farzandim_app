// Qulf ekrani (TZ E05, U04): PIN yoki (yoqilgan bo'lsa) barmoq izi / yuz bilan ochiladi — biometriya oynasi ekran
// ochilganda o'zi chiqadi; qolgan urinishlar ko'rsatiladi; «PIN kodni unutdingizmi?» — telefon tozalanib, xodim qayta
// ulanadi. Vaqtinchalik ko'rinish — dizayn G1 dan keyin.

import 'dart:async';

import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/core/lock/pin_hash.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_pad.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// PIN tekshiruvi natijasi uchun matn (`null` — xabar yo'q).
String? pinCheckText(PinCheck result, int remainingAttempts) => switch (result) {
  PinCheck.accepted || PinCheck.wiped => null,
  PinCheck.rejected =>
    "PIN kod noto'g'ri. Yana $remainingAttempts ta urinish qoldi — "
        '${PinPolicy.maxFailures} ta xatodan keyin ilovadan chiqarilasiz.',
  PinCheck.unavailable => "Telefon xotirasini o'qib bo'lmadi. Qayta urinib ko'ring.",
};

/// Biometriya natijasi uchun matn (`null` — xabar yo'q: muvaffaqiyat yoki foydalanuvchi o'zi bekor qildi).
String? biometricResultText(BiometricResult result, {bool enabling = false}) => switch (result) {
  BiometricResult.success || BiometricResult.cancelled => null,
  BiometricResult.lockout => "Barmoq izi / yuz vaqtincha to'xtatildi (ko'p urinish). PIN kodni kiriting.",
  BiometricResult.invalidated =>
    enabling
        ? "Barmoq izi yoki yuz yozilmagan. Telefon sozlamalarida qo'shib, Profilda yoqing."
        : "Telefondagi barmoq izlari yoki yuz o'zgargan — xavfsizlik uchun PIN kodni kiriting. Biometriyani "
              'Profilda qayta yoqishingiz mumkin.',
  BiometricResult.unavailable => "Barmoq izi / yuz bilan ochib bo'lmadi. PIN kodni kiriting.",
};

class LockScreen extends ConsumerStatefulWidget {
  const LockScreen({super.key});

  @override
  ConsumerState<LockScreen> createState() => _LockScreenState();
}

class _LockScreenState extends ConsumerState<LockScreen> {
  String? _message;
  bool _prompted = false;

  @override
  void initState() {
    super.initState();
    // Ekran ochilganda biometriya oynasi o'zi chiqadi (bir marta; qayta — tugma bilan).
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && ref.read(lockControllerProvider).biometrics) _promptOnce();
    });
  }

  void _promptOnce() {
    if (_prompted) return;
    _prompted = true;
    unawaited(_biometric());
  }

  Future<void> _biometric() async {
    final result = await ref.read(lockControllerProvider.notifier).unlockWithBiometrics();
    if (!mounted) return;
    setState(() => _message = biometricResultText(result));
  }

  Future<void> _check(String pin) async {
    final controller = ref.read(lockControllerProvider.notifier);
    final result = await controller.check(pin);
    if (!mounted) return;
    setState(() => _message = pinCheckText(result, ref.read(lockControllerProvider).remainingAttempts));
  }

  Future<void> _forgot() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('PIN kodni unutdingizmi?'),
        content: const Text(
          'Ilovadan chiqasiz. Qayta kirish uchun rahbaringizdan yangi ulanish kodi oling yoki login va parol bilan '
          "kiring, keyin yangi PIN kod o'rnatasiz.",
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Bekor qilish')),
          TextButton(
            key: const Key('lock.forgot.confirm'),
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Chiqish'),
          ),
        ],
      ),
    );
    if (confirmed ?? false) await ref.read(lockControllerProvider.notifier).forgetPin();
  }

  @override
  Widget build(BuildContext context) {
    // Noldan ochilganda biometriya belgisi ombordan keyinroq keladi.
    ref.listen(lockControllerProvider.select((state) => state.biometrics), (previous, enabled) {
      if (enabled) _promptOnce();
    });
    final failures = ref.watch(lockControllerProvider.select((state) => state.failures));
    final biometrics = ref.watch(lockControllerProvider.select((state) => state.biometrics));
    final theme = Theme.of(context);
    final message =
        _message ?? (failures > 0 ? pinCheckText(PinCheck.rejected, PinPolicy.maxFailures - failures) : null);
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.lock_outline, size: 40, color: theme.colorScheme.primary),
                const SizedBox(height: 12),
                Text('PIN kodni kiriting', style: theme.textTheme.titleLarge),
                const SizedBox(height: 8),
                SizedBox(
                  height: 48,
                  child: message == null
                      ? null
                      : Text(
                          message,
                          key: const Key('lock.message'),
                          textAlign: TextAlign.center,
                          style: TextStyle(color: theme.colorScheme.error),
                        ),
                ),
                PinPad(onCompleted: _check),
                const SizedBox(height: 8),
                if (biometrics)
                  TextButton.icon(
                    key: const Key('lock.biometric'),
                    onPressed: _biometric,
                    icon: const Icon(Icons.fingerprint),
                    label: const Text('Barmoq izi yoki yuz bilan ochish'),
                  ),
                TextButton(
                  key: const Key('lock.forgot'),
                  onPressed: _forgot,
                  child: const Text('PIN kodni unutdingizmi?'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
