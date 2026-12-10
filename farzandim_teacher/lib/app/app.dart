// Ilova ildizi: router, qulf qatlami (TZ U04) va hayot sikli (oldingi planga qaytganda sessiya qoldiqlari va majburiy
// yangilash tekshiriladi; fonda 5 daqiqadan ko'p turgan bo'lsa — qulf). Bosilgan push manzili (`push_taps.dart`) shu
// yerda ochiladi — faqat ulangan, to'siqsiz, qulfi ochiq ilovada; shartlardan biri o'zgarsa qayta tekshiriladi.
// Mavzu — «Tungi shisha» (`design/`, dizayn kanvasi kit.css bilan bir xil). Qayta tasdiq (PIN / barmoq izi) oynasi
// (`step_up_prompt.dart`) ham shu yerda yadroga beriladi.

import 'dart:async';

import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/app/push_taps.dart';
import 'package:farzandim_teacher/app/router.dart';
import 'package:farzandim_teacher/app/step_up_prompt.dart';
import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/design/theme.dart';
import 'package:farzandim_teacher/features/lock/presentation/lock_gate.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class UstozApp extends ConsumerStatefulWidget {
  const UstozApp({super.key});

  @override
  ConsumerState<UstozApp> createState() => _UstozAppState();
}

class _UstozAppState extends ConsumerState<UstozApp> {
  late final AppLifecycleListener _lifecycle;
  late final PushTaps _pushTaps;
  late final ApiClient _api;
  late final StepUpPrompt _stepUpPrompt;

  @override
  void initState() {
    super.initState();
    _api = ref.read(parvozCoreProvider).api;
    _stepUpPrompt = ref.read(stepUpPromptProvider).ask;
    _api.stepUpPrompt = _stepUpPrompt;
    final gate = ref.read(appGateProvider.notifier);
    final lock = ref.read(lockControllerProvider.notifier);
    _pushTaps = ref.read(pushTapsProvider)..pending.addListener(_schedulePushTarget);
    _lifecycle = AppLifecycleListener(
      onResume: () {
        unawaited(gate.refresh());
        _schedulePushTarget();
      },
      onHide: lock.onHidden,
      onShow: lock.onShown,
    );
    ref
      ..listenManual(appGateProvider, (previous, next) {
        // Xodim chiqdi (yoki chiqarildi) — eski push manzili keyingi ulanishda ochilmasin.
        if ((previous?.signedIn ?? false) && !next.signedIn) _pushTaps.clear();
        _schedulePushTarget();
      })
      ..listenManual(lockControllerProvider.select((state) => state.status), (_, _) => _schedulePushTarget());
    WidgetsBinding.instance.addPostFrameCallback((_) {
      unawaited(gate.refresh());
      _schedulePushTarget();
    });
  }

  @override
  void dispose() {
    _pushTaps.pending.removeListener(_schedulePushTarget);
    if (_api.stepUpPrompt == _stepUpPrompt) _api.stepUpPrompt = null;
    _lifecycle.dispose();
    super.dispose();
  }

  /// Holat o'zgarishi xabarlari qurilish paytida ham kelishi mumkin — navigatsiya keyinroq (mikrotopshiriqda).
  void _schedulePushTarget() => scheduleMicrotask(_openPushTarget);

  void _openPushTarget() {
    final target = _pushTaps.pending.value;
    if (!mounted || target == null) return;
    final ready = canOpenPushTarget(
      gate: ref.read(appGateProvider),
      lock: ref.read(lockControllerProvider).status,
      lifecycle: WidgetsBinding.instance.lifecycleState,
    );
    if (!ready) return;
    _pushTaps.clear();
    ref.read(routerProvider).go(target);
  }

  @override
  Widget build(BuildContext context) => MaterialApp.router(
    title: 'Parvoz Employees',
    debugShowCheckedModeBanner: false,
    theme: GTheme.dark,
    routerConfig: ref.watch(routerProvider),
    builder: (context, child) => LockGate(child: child ?? const SizedBox.shrink()),
  );
}
