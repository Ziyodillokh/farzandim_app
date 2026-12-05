// PIN o'rnatilgandan keyin (TZ U04): telefonda kuchli biometriya bo'lsa — ilovani barmoq izi / yuz bilan ochishni
// yoqish taklifi. Majburiy emas; keyin Profilda yoqish mumkin. Vaqtinchalik ko'rinish — dizayn G1 dan keyin.

import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/features/lock/presentation/lock_screen.dart';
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
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Icon(Icons.fingerprint, size: 56, color: theme.colorScheme.primary),
                  const SizedBox(height: 16),
                  Text(
                    'Ilovani barmoq izi yoki yuz bilan ochasizmi?',
                    style: theme.textTheme.titleLarge,
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    "PIN kod baribir qoladi. Telefonga yangi barmoq izi yoki yuz qo'shilsa, ilova yana PIN so'raydi.",
                    style: theme.textTheme.bodyMedium,
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 24),
                  FilledButton(
                    key: const Key('biometricOffer.enable'),
                    onPressed: _busy ? null : _enable,
                    child: const Text('Yoqish'),
                  ),
                  const SizedBox(height: 8),
                  TextButton(
                    key: const Key('biometricOffer.skip'),
                    onPressed: _busy ? null : ref.read(lockControllerProvider.notifier).skipBiometricOffer,
                    child: const Text('Keyinroq'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
