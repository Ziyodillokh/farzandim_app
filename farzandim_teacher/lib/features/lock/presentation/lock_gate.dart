// Qulf qatlami: ilova ekranlari ustida (router o'zgarmaydi — ochilgandan keyin xodim qayerda bo'lsa, o'sha yerga
// qaytadi). Qulf turganda ostidagi ekranlar chizilmaydi, bosilmaydi va ekran o'quvchiga ko'rinmaydi (Offstage).
// Ilova faol bo'lmay qolganda (ilovalar ro'yxati, boshqa ilovaga o'tish) — yopqich: tizim olgan rasmda o'quvchi
// ma'lumoti ko'rinmasin (qulf esa 5 daqiqadan keyin).

import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/features/lock/presentation/biometric_offer_page.dart';
import 'package:farzandim_teacher/features/lock/presentation/lock_screen.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_setup.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class LockGate extends ConsumerStatefulWidget {
  const LockGate({required this.child, super.key});

  final Widget child;

  @override
  ConsumerState<LockGate> createState() => _LockGateState();
}

class _LockGateState extends ConsumerState<LockGate> {
  late final AppLifecycleListener _lifecycle;
  bool _foreground = true;

  @override
  void initState() {
    super.initState();
    final current = WidgetsBinding.instance.lifecycleState;
    _foreground = current == null || current == AppLifecycleState.resumed;
    _lifecycle = AppLifecycleListener(
      onStateChange: (state) => setState(() => _foreground = state == AppLifecycleState.resumed),
    );
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  static bool _covers(LockStatus status) =>
      status == LockStatus.setup || status == LockStatus.biometricOffer || status == LockStatus.locked;

  @override
  Widget build(BuildContext context) {
    ref.listen(lockControllerProvider.select((state) => _covers(state.status)), (previous, covered) {
      // Ostidagi matn maydoni klaviaturani ochiq qoldirmasin.
      if (covered) FocusManager.instance.primaryFocus?.unfocus();
    });
    final status = ref.watch(lockControllerProvider.select((state) => state.status));
    final covered = _covers(status);
    final hidden = covered || (status == LockStatus.unlocked && !_foreground);
    return Stack(
      fit: StackFit.expand,
      children: [
        Offstage(
          offstage: hidden,
          child: TickerMode(enabled: !hidden, child: widget.child),
        ),
        if (covered)
          // O'z Navigator'i — qulf ekranidagi oynalar (masalan, «PIN kodni unutdingizmi?») uchun.
          HeroControllerScope.none(
            child: Navigator(
              key: ValueKey(status),
              onGenerateRoute: (_) => MaterialPageRoute<void>(
                builder: (context) => switch (status) {
                  LockStatus.setup => const PinSetupPage(),
                  LockStatus.biometricOffer => const BiometricOfferPage(),
                  _ => const LockScreen(),
                },
              ),
            ),
          )
        else if (hidden)
          const _PrivacyCover(),
      ],
    );
  }
}

class _PrivacyCover extends StatelessWidget {
  const _PrivacyCover();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return ColoredBox(
      key: const Key('lock.privacy'),
      color: theme.colorScheme.surface,
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.lock_outline, size: 40, color: theme.colorScheme.primary),
            const SizedBox(height: 12),
            Text('Parvoz Employees', style: theme.textTheme.titleLarge),
          ],
        ),
      ),
    );
  }
}
