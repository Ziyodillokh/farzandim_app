// Ilova ildizi: router va hayot sikli (oldingi planga qaytganda sessiya qoldiqlari va majburiy yangilash tekshiriladi).
// Mavzu vaqtinchalik — «Tungi shisha» (`parvoz_glass`) dizayn tasdig'idan (G1) keyin keladi.

import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/app/router.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class UstozApp extends ConsumerStatefulWidget {
  const UstozApp({super.key});

  @override
  ConsumerState<UstozApp> createState() => _UstozAppState();
}

class _UstozAppState extends ConsumerState<UstozApp> {
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    final gate = ref.read(appGateProvider.notifier);
    _lifecycle = AppLifecycleListener(onResume: gate.refresh);
    WidgetsBinding.instance.addPostFrameCallback((_) => gate.refresh());
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MaterialApp.router(
    title: 'Parvoz Ustoz',
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      brightness: Brightness.dark,
      colorSchemeSeed: const Color(0xFF3B6CFF),
    ),
    routerConfig: ref.watch(routerProvider),
  );
}
