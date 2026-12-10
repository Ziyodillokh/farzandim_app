// Muhim amaldan oldin PIN qayta so'raladi (hisobni o'chirish — server MOBILE so'rovida parol talab qilmaydi va shunga
// tayanadi; PIN almashtirish). Urinishlar qulf ekrani bilan bitta hisoblagichda — bu yerda PIN topib bo'lmaydi.

import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/lock/presentation/lock_screen.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_pad.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// `true` — PIN to'g'ri. Yopilsa yoki urinishlar tugasa (telefon tozalanadi) — `false`.
Future<bool> confirmWithPin(BuildContext context, {required String reason}) async {
  final confirmed = await Navigator.of(context).push<bool>(pinConfirmRoute(reason: reason));
  return confirmed ?? false;
}

/// Tasdiq sahifasi (to'liq ekran oyna): `true` — PIN / biometriya to'g'ri; yopilsa — `false` yoki `null`.
Route<bool> pinConfirmRoute({required String reason}) =>
    MaterialPageRoute(fullscreenDialog: true, builder: (context) => PinConfirmPage(reason: reason));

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
    final biometrics = ref.watch(lockControllerProvider.select((state) => state.biometrics));
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen.fill(
        top: GTopBar(
          title: 'PIN kodni kiriting',
          leading: GIconButton(
            key: const Key('pinConfirm.close'),
            icon: GIcons.x,
            label: 'Yopish',
            onPressed: () => Navigator.of(context).pop(false),
          ),
        ),
        body: Center(
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(widget.reason, style: GText.h3, textAlign: TextAlign.center),
                PinMessage(text: _message, messageKey: const Key('pinConfirm.message')),
                PinPad(
                  onCompleted: _check,
                  leading: biometrics
                      ? BiometricKey(
                          key: const Key('pinConfirm.biometric'),
                          label: 'Barmoq izi yoki yuz bilan tasdiqlash',
                          onTap: _biometric,
                        )
                      : null,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
