// Qulf ekrani (TZ E05, U04): PIN bilan ochiladi; qolgan urinishlar ko'rsatiladi; «PIN kodni unutdingizmi?» — telefon
// tozalanib, xodim qayta ulanadi. Vaqtinchalik ko'rinish — dizayn G1 dan keyin.

import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/core/lock/pin_hash.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_pad.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// PIN tekshiruvi natijasi uchun matn (`null` — xabar yo'q).
String? pinCheckText(PinCheck result, int remainingAttempts) => switch (result) {
  PinCheck.accepted || PinCheck.wiped => null,
  PinCheck.rejected =>
    "PIN kod noto'g'ri. Yana $remainingAttempts ta urinish qoldi — "
        '${PinPolicy.maxFailures} ta xatodan keyin ilovadan chiqarilasiz.',
  PinCheck.unavailable => "Telefon xotirasini o'qib bo'lmadi. Qayta urinib ko'ring.",
};

class LockScreen extends ConsumerStatefulWidget {
  const LockScreen({super.key});

  @override
  ConsumerState<LockScreen> createState() => _LockScreenState();
}

class _LockScreenState extends ConsumerState<LockScreen> {
  String? _message;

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
    final failures = ref.watch(lockControllerProvider.select((state) => state.failures));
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
