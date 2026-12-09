// Profil: «Barmoq izi yoki yuz bilan ochish» (TZ U04). Yoqish — avval PIN tasdig'i (qulfdan o'tgan odam ekanini);
// o'chirish — darhol. Telefonda kuchli biometriya bo'lmasa — ko'rinmaydi. Ko'rinish — Profil ro'yxati qatori (E27).

import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/lock/presentation/lock_screen.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_confirm_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

final AutoDisposeFutureProvider<BiometricAvailability> biometricAvailabilityProvider =
    FutureProvider.autoDispose<BiometricAvailability>((ref) => ref.watch(biometricGateProvider).availability());

/// Telefonda kuchli biometriya bo'lmasa (yoki hali bilinmasa) kalit ko'rsatilmaydi.
bool biometricSwitchVisible(BiometricAvailability? availability) =>
    availability != null && availability != BiometricAvailability.unsupported;

class BiometricSwitch extends ConsumerStatefulWidget {
  const BiometricSwitch({super.key});

  @override
  ConsumerState<BiometricSwitch> createState() => _BiometricSwitchState();
}

class _BiometricSwitchState extends ConsumerState<BiometricSwitch> {
  bool _busy = false;

  Future<void> _toggle({required bool enable}) async {
    final controller = ref.read(lockControllerProvider.notifier);
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      if (!enable) {
        await controller.disableBiometrics();
        return;
      }
      if (!await confirmWithPin(context, reason: 'Barmoq izi yoki yuzni yoqish uchun PIN kodni kiriting')) return;
      final message = biometricResultText(await controller.enableBiometrics(), enabling: true);
      if (message != null) messenger.showSnackBar(SnackBar(content: Text(message)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final availability = ref.watch(biometricAvailabilityProvider).valueOrNull;
    if (!biometricSwitchVisible(availability)) return const SizedBox.shrink();
    final enabled = ref.watch(lockControllerProvider.select((state) => state.biometrics));
    final enrolled = availability == BiometricAvailability.available;
    return GListItem(
      leading: const GTile(icon: GIcons.fingerprint, size: 40),
      title: 'Barmoq izi yoki yuz bilan ochish',
      subtitle: enrolled ? null : "Avval telefon sozlamalarida barmoq izi yoki yuz qo'shing.",
      trailing: GSwitch(
        key: const Key('profile.biometric'),
        value: enabled,
        onChanged: _busy || (!enrolled && !enabled) ? null : (value) => _toggle(enable: value),
      ),
    );
  }
}
