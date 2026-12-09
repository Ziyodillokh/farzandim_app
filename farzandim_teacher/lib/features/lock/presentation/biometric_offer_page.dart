// PIN o'rnatilgandan keyin (TZ U04): telefonda kuchli biometriya bo'lsa — ilovani barmoq izi / yuz bilan ochishni
// yoqish taklifi. Majburiy emas; keyin Profilda yoqish mumkin. Ko'rinish — E31 andozasi ([StatusView]).

import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/lock/presentation/lock_screen.dart';
import 'package:farzandim_teacher/features/status/status_view.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class BiometricOfferPage extends ConsumerStatefulWidget {
  const BiometricOfferPage({super.key});

  @override
  ConsumerState<BiometricOfferPage> createState() => _BiometricOfferPageState();
}

class _BiometricOfferPageState extends ConsumerState<BiometricOfferPage> {
  bool _busy = false;

  Future<void> _enable() async {
    setState(() => _busy = true);
    final controller = ref.read(lockControllerProvider.notifier);
    final messenger = ScaffoldMessenger.of(context);
    final result = await controller.enableBiometrics();
    // Natija qanday bo'lmasin, ilova ochiladi (qatlam yopiladi); yoqilmagan bo'lsa — sababini aytamiz.
    final message = biometricResultText(result, enabling: true);
    if (message != null) messenger.showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) => StatusView(
    icon: GIcons.fingerprint,
    hue: GHue.blue,
    title: 'Ilovani barmoq izi yoki yuz bilan ochasizmi?',
    message: "PIN kod baribir qoladi. Telefonga yangi barmoq izi yoki yuz qo'shilsa, ilova yana PIN so'raydi.",
    actions: [
      GButton(
        key: const Key('biometricOffer.enable'),
        label: 'Yoqish',
        icon: GIcons.fingerprint,
        onPressed: _busy ? null : _enable,
      ),
      GButton(
        key: const Key('biometricOffer.skip'),
        label: 'Keyinroq',
        kind: GButtonKind.ghost,
        size: GButtonSize.second,
        onPressed: _busy ? null : ref.read(lockControllerProvider.notifier).skipBiometricOffer,
      ),
    ],
  );
}
