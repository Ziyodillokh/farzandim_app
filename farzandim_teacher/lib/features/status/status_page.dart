// Holat ekranlari: to'siq (TZ E31 — sessiya saqlanadi, «Qayta urinish») va majburiy yangilash. Vaqtinchalik ko'rinish
// (dizayn G1 dan keyin).

import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class BlockedPage extends ConsumerWidget {
  const BlockedPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final code = ref.watch(appGateProvider.select((gate) => gate.blockCode));
    return _StatusScaffold(
      message: code == null ? '' : blockText(code),
      actions: [
        FilledButton(
          key: const Key('blocked.retry'),
          onPressed: ref.read(appGateProvider.notifier).retryBlocked,
          child: const Text('Qayta urinish'),
        ),
        TextButton(
          onPressed: ref.read(parvozCoreProvider).session.signOut,
          child: const Text('Ilovadan chiqish'),
        ),
      ],
    );
  }
}

class UpdatePage extends ConsumerWidget {
  const UpdatePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final update = ref.watch(appGateProvider.select((gate) => gate.update));
    final minVersion = update?.minVersion;
    return _StatusScaffold(
      message: minVersion == null
          ? "Ilovaning yangi versiyasini o'rnating."
          : "Ilovaning yangi versiyasini o'rnating (kamida $minVersion).",
      actions: [
        if (update?.storeUrl case final url?) SelectableText(url, textAlign: TextAlign.center),
      ],
    );
  }
}

class _StatusScaffold extends StatelessWidget {
  const _StatusScaffold({required this.message, required this.actions});

  final String message;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(message, style: Theme.of(context).textTheme.titleMedium, textAlign: TextAlign.center),
                const SizedBox(height: 24),
                ...actions,
              ],
            ),
          ),
        ),
      ),
    ),
  );
}
