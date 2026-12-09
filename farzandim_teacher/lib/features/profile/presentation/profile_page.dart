// Profil (TZ U06, U08): «Qurilmalarim», ilovadan chiqish va hisobni o'chirish. Vaqtinchalik ko'rinish — dizayn G1 dan
// keyin (3-qism E27–E29).
//
// `await` dan keyin `ref` ishlatilmaydi: so'rov ketayotganda sahifa yopilishi mumkin (orqaga, yoki server tozalash pushi
// sessiyani tugatib, router ulanish ekraniga o'tkazadi) — kerakli obyektlar so'rovdan oldin olinadi.

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/features/lock/presentation/biometric_switch.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_confirm_page.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_setup.dart';
import 'package:farzandim_teacher/features/profile/data/profile_repository.dart';
import 'package:farzandim_teacher/features/profile/domain/device_session.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class ProfilePage extends ConsumerStatefulWidget {
  const ProfilePage({super.key});

  @override
  ConsumerState<ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends ConsumerState<ProfilePage> {
  /// Chiqish yoki o'chirish so'rovi ketmoqda — ikkinchi bosish yangi so'rov yubormaydi.
  bool _busy = false;

  Future<void> _run(Future<void> Function() action) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await action();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _requestDeletion() async {
    final confirmed = await showDialog<bool>(context: context, builder: (context) => const _DeletionDialog());
    if (confirmed != true || !mounted) return;
    // Server MOBILE so'rovida parol so'ramaydi — qulfdan o'tgan odam ekanini PIN tasdiqlaydi (TZ U04, U08).
    if (!await confirmWithPin(context, reason: "Hisobni o'chirishni PIN kod bilan tasdiqlang") || !mounted) return;
    final repository = ref.read(profileRepositoryProvider);
    final session = ref.read(parvozCoreProvider).session;
    final messenger = ScaffoldMessenger.of(context);
    await _run(() async {
      try {
        await repository.requestDeletion();
      } on ApiFailure catch (failure) {
        if (mounted) messenger.showSnackBar(SnackBar(content: Text(_deletionFailureText(failure))));
        return;
      }
      // Server barcha sessiyalarni yopdi — telefon ham tozalanadi, router ulanish ekraniga o'tkazadi.
      await session.endSession(SessionEndReason.accountDeleted);
    });
  }

  Future<void> _changePin() async {
    if (!await confirmWithPin(context, reason: 'Avval hozirgi PIN kodni kiriting') || !mounted) return;
    await Navigator.of(context).push<void>(
      MaterialPageRoute(builder: (context) => PinSetupPage(onCreated: () => Navigator.of(context).pop())),
    );
  }

  static String _deletionFailureText(ApiFailure failure) => switch (failure) {
    RequestFailure(code: ApiErrorCode.conflict) =>
      "Direktor va psixolog hisoblari Parvoz operatori orqali o'chiriladi. Operatorga murojaat qiling.",
    _ => failureText(failure),
  };

  @override
  Widget build(BuildContext context) {
    final sessions = ref.watch(deviceSessionsProvider);
    final session = ref.read(parvozCoreProvider).session;
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Profil')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text('Qurilmalarim', style: theme.textTheme.titleMedium),
            const SizedBox(height: 4),
            Text('Hisobingiz ochiq turgan telefon va brauzerlar.', style: theme.textTheme.bodySmall),
            const SizedBox(height: 8),
            ...switch (sessions) {
              AsyncData(:final value) => [
                for (final item in value) _SessionTile(key: ValueKey(item.id), session: item),
              ],
              AsyncError(:final error) => [
                Text(error is ApiFailure ? failureText(error) : "Ro'yxatni yuklab bo'lmadi."),
                TextButton(
                  onPressed: () => ref.invalidate(deviceSessionsProvider),
                  child: const Text('Qayta urinish'),
                ),
              ],
              _ => [const Center(child: CircularProgressIndicator())],
            },
            const Divider(height: 32),
            const BiometricSwitch(),
            const SizedBox(height: 8),
            OutlinedButton(
              key: const Key('profile.changePin'),
              onPressed: _busy ? null : _changePin,
              child: const Text('PIN kodni almashtirish'),
            ),
            const SizedBox(height: 12),
            OutlinedButton(
              key: const Key('profile.signOut'),
              onPressed: _busy ? null : () => _run(session.signOut),
              child: const Text('Ilovadan chiqish'),
            ),
            const SizedBox(height: 12),
            TextButton(
              key: const Key('profile.delete'),
              style: TextButton.styleFrom(foregroundColor: theme.colorScheme.error),
              onPressed: _busy ? null : _requestDeletion,
              child: const Text("Hisobni o'chirish"),
            ),
          ],
        ),
      ),
    );
  }
}

class _DeletionDialog extends StatelessWidget {
  const _DeletionDialog();

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text("Hisobni o'chirish"),
    content: const Text(
      'Hisobingiz darhol yopiladi: ilovadan ham, Maktab panelidan ham chiqasiz, direktorga xabar boradi. '
      "30 kun ichida direktor hisobingizni qayta faollashtirsa, so'rov bekor bo'ladi. 30 kundan keyin ismingiz, "
      "telefon, rasm va kirish ma'lumotlaringiz o'chiriladi; maktab yozuvlari «Sobiq xodim» nomi bilan qoladi.",
    ),
    actions: [
      TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Bekor qilish')),
      TextButton(
        key: const Key('profile.delete.confirm'),
        onPressed: () => Navigator.pop(context, true),
        child: const Text("O'chirish"),
      ),
    ],
  );
}

class _SessionTile extends ConsumerStatefulWidget {
  const _SessionTile({required this.session, super.key});

  final DeviceSession session;

  @override
  ConsumerState<_SessionTile> createState() => _SessionTileState();
}

class _SessionTileState extends ConsumerState<_SessionTile> {
  bool _busy = false;

  Future<void> _revoke() async {
    final repository = ref.read(profileRepositoryProvider);
    final container = ProviderScope.containerOf(context, listen: false);
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      await repository.revoke(widget.session.id);
    } on ApiFailure catch (failure) {
      if (mounted) messenger.showSnackBar(SnackBar(content: Text(failureText(failure))));
    } finally {
      if (mounted) setState(() => _busy = false);
      // Muvaffaqiyatli yoki yo'q — ro'yxat serverdagi holatga tenglashadi (eskirgan qator qolmasin).
      container.invalidate(deviceSessionsProvider);
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = widget.session;
    return ListTile(
      contentPadding: EdgeInsets.zero,
      leading: Icon(session.isMobile ? Icons.smartphone : Icons.computer),
      title: Text(session.title),
      subtitle: Text(
        '${session.isMobile ? '«Parvoz Employees» ilovasi' : 'Maktab paneli'} · ${_when(session.lastUsedAt)}',
      ),
      trailing: session.isCurrent
          ? const Text('Shu telefon')
          : TextButton(
              key: Key('profile.revoke.${session.id}'),
              onPressed: _busy ? null : _revoke,
              child: const Text('Chiqarish'),
            ),
    );
  }

  static String _when(DateTime at) {
    final local = at.toLocal();
    String two(int value) => value.toString().padLeft(2, '0');
    return '${two(local.day)}.${two(local.month)}.${local.year} ${two(local.hour)}:${two(local.minute)}';
  }
}
