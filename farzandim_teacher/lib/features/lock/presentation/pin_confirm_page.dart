// Muhim amaldan oldin PIN qayta so'raladi (hisobni o'chirish — server MOBILE so'rovida parol talab qilmaydi va shunga
// tayanadi; PIN almashtirish). Urinishlar qulf ekrani bilan bitta hisoblagichda — bu yerda PIN topib bo'lmaydi.

import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/features/lock/presentation/lock_screen.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_pad.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// `true` — PIN to'g'ri. Yopilsa yoki urinishlar tugasa (telefon tozalanadi) — `false`.
Future<bool> confirmWithPin(BuildContext context, {required String reason}) async {
  final confirmed = await Navigator.of(context).push<bool>(
    MaterialPageRoute(fullscreenDialog: true, builder: (context) => PinConfirmPage(reason: reason)),
  );
  return confirmed ?? false;
}

class PinConfirmPage extends ConsumerStatefulWidget {
  const PinConfirmPage({required this.reason, super.key});

  final String reason;

  @override
  ConsumerState<PinConfirmPage> createState() => _PinConfirmPageState();
}

class _PinConfirmPageState extends ConsumerState<PinConfirmPage> {
  String? _message;

  Future<void> _biometric() async {
    final result = await ref.read(lockControllerProvider.notifier).unlockWithBiometrics();
    if (!mounted) return;
    if (result == BiometricResult.success) {
      Navigator.of(context).pop(true);
      return;
    }
    setState(() => _message = biometricResultText(result));
  }

  Future<void> _check(String pin) async {
    final result = await ref.read(lockControllerProvider.notifier).check(pin);
    if (!mounted) return;
    if (result == PinCheck.accepted) {
      Navigator.of(context).pop(true);
      return;
    }
    setState(() => _message = pinCheckText(result, ref.read(lockControllerProvider).remainingAttempts));
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('PIN kodni kiriting')),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(widget.reason, style: theme.textTheme.titleMedium, textAlign: TextAlign.center),
                SizedBox(
                  height: 48,
                  child: _message == null
                      ? null
                      : Center(
                          child: Text(
                            _message!,
                            key: const Key('pinConfirm.message'),
                            textAlign: TextAlign.center,
                            style: TextStyle(color: theme.colorScheme.error),
                          ),
                        ),
                ),
                PinPad(onCompleted: _check),
                if (ref.watch(lockControllerProvider.select((state) => state.biometrics)))
                  TextButton.icon(
                    key: const Key('pinConfirm.biometric'),
                    onPressed: _biometric,
                    icon: const Icon(Icons.fingerprint),
                    label: const Text('Barmoq izi yoki yuz bilan tasdiqlash'),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
