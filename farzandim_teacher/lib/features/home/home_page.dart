// Bosh sahifa — vaqtinchalik: kim ulangani va «Chiqish». «Bugun» (E06) va boshqa bo'limlar 3-bosqichda (P26).

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Bosh sahifadagi qisqa ma'lumot.
typedef StaffSummary = ({String name, String school});

/// `/auth/me` dan xodim va maktab nomi (telefonda doim `OWN_CLASS`).
final AutoDisposeFutureProvider<StaffSummary> meProvider = FutureProvider.autoDispose<StaffSummary>((ref) async {
  final me = _object(await ref.watch(parvozCoreProvider).api.get('/school/auth/me'));
  return (name: '${_object(me['staff'])['fullName'] ?? ''}', school: '${_object(me['school'])['name'] ?? ''}');
});

Map<Object?, Object?> _object(Object? value) => value is Map ? value : const <Object?, Object?>{};

class HomePage extends ConsumerWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final me = ref.watch(meProvider);
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Parvoz Ustoz'),
        actions: [
          IconButton(
            key: const Key('home.profile'),
            tooltip: 'Profil',
            icon: const Icon(Icons.person_outline),
            onPressed: () => context.push(AppRoutes.profile),
          ),
        ],
      ),
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                switch (me) {
                  AsyncData(:final value) => Column(
                    children: [
                      Text(value.name, key: const Key('home.name'), style: theme.textTheme.titleLarge),
                      const SizedBox(height: 4),
                      Text(value.school, style: theme.textTheme.bodyMedium),
                    ],
                  ),
                  AsyncError(:final error) => Column(
                    children: [
                      Text(
                        error is ApiFailure ? failureText(error) : "Xatolik yuz berdi. Qayta urinib ko'ring.",
                        textAlign: TextAlign.center,
                      ),
                      TextButton(
                        key: const Key('home.retry'),
                        onPressed: () => ref.invalidate(meProvider),
                        child: const Text('Qayta urinish'),
                      ),
                    ],
                  ),
                  _ => const CircularProgressIndicator(),
                },
                const SizedBox(height: 32),
                OutlinedButton(
                  key: const Key('home.signOut'),
                  onPressed: ref.read(parvozCoreProvider).session.signOut,
                  child: const Text('Chiqish'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
