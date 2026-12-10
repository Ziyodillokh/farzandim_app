// Profil (TZ U06, U08, dizayn E27/E28; rahbar — D19): qulf sozlamalari, «Qurilmalarim», ilovadan chiqish va hisobni
// o'chirish, «Sozlamalar» (sokin vaqt, shoshilinch — barcha xodimlar). Rahbarda qo'shimcha: lavozim va «Xavfsizlik» (2FA
// holati — Maktab panelida yoqiladi). Ikki vakolatli xodimda — «Rejim» (Rahbar ↔ Ustoz).
//
// `await` dan keyin `ref` ishlatilmaydi: so'rov ketayotganda sahifa yopilishi mumkin (orqaga, yoki server tozalash pushi
// sessiyani tugatib, router ulanish ekraniga o'tkazadi) — kerakli obyektlar so'rovdan oldin olinadi.

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart'
    show WordSafeText, usesLargeText;
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/leader/shell/shell_mode.dart';
import 'package:farzandim_teacher/features/leader/shell/shell_mode_sheet.dart';
import 'package:farzandim_teacher/features/lock/presentation/biometric_switch.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_confirm_page.dart';
import 'package:farzandim_teacher/features/lock/presentation/pin_setup.dart';
import 'package:farzandim_teacher/features/messages/presentation/thread_texts.dart' show initialsOf;
import 'package:farzandim_teacher/features/profile/data/profile_repository.dart';
import 'package:farzandim_teacher/features/profile/domain/device_session.dart';
import 'package:farzandim_teacher/features/profile/presentation/profile_settings.dart';
import 'package:farzandim_teacher/features/profile/presentation/profile_texts.dart';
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
    final confirmed = await showGSheet<bool>(context, builder: (_) => const _DeletionSheet());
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
    final me = ref.watch(staffMeProvider).valueOrNull;
    final showBiometrics = biometricSwitchVisible(ref.watch(biometricAvailabilityProvider).valueOrNull);
    final session = ref.read(parvozCoreProvider).session;
    final leader = me?.isLeader ?? false;
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen(
        top: GTopBar(
          title: 'Profil',
          leading: GTopBar.back(label: 'Orqaga', onPressed: () => Navigator.of(context).maybePop()),
        ),
        children: [
          if (me != null) _Header(me: me),
          // Ikki vakolatli xodim (direktor ham dars beradi) — rejim shu yerdan ham almashadi (D02).
          if (ref.watch(shellModeProvider).canSwitch) const ShellModeSection(),
          GSection(
            title: leader ? 'Xavfsizlik' : 'Qulf',
            child: GList(
              children: [
                if (me != null && leader) _TotpRow(enabled: me.totpEnabled),
                GListItem(
                  key: const Key('profile.changePin'),
                  leading: const GTile(icon: GIcons.password, hue: GHue.slate, size: 40),
                  title: 'PIN kodni almashtirish',
                  onTap: _busy ? null : _changePin,
                ),
                if (showBiometrics) const BiometricSwitch(),
              ],
            ),
          ),
          const GSection(title: 'Qurilmalarim', child: _Sessions()),
          const ProfileSettingsSection(),
          GButton(
            key: const Key('profile.signOut'),
            label: 'Ilovadan chiqish',
            kind: GButtonKind.ghost,
            icon: GIcons.signOut,
            onPressed: _busy ? null : () => _run(session.signOut),
          ),
          Center(
            child: GLink(
              key: const Key('profile.delete'),
              label: "Hisobni o'chirish",
              color: GColors.errorText,
              onPressed: _busy ? null : _requestDeletion,
            ),
          ),
        ],
      ),
    );
  }
}

/// Avatar, ism va maktab (dizayn E27).
class _Header extends StatelessWidget {
  const _Header({required this.me});

  final StaffMe me;

  @override
  Widget build(BuildContext context) {
    final initials = initialsOf(me.fullName);
    return Row(
      children: [
        GAvatar(initials: initials.isEmpty ? '•' : initials, size: 64),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Egasi qoidasi: ism so'z o'rtasidan uzilmaydi — sig'masa shrift kichrayadi.
              WordSafeText(me.fullName, key: const Key('profile.name'), style: GText.h3, maxLines: 2),
              if (profileSubtitle(me) case final subtitle when subtitle.isNotEmpty) ...[
                const SizedBox(height: 4),
                Text(
                  subtitle,
                  key: const Key('profile.subtitle'),
                  style: GText.caption,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }
}

/// 2FA holati (faqat ko'rish): Maktab panelida yoqiladi — direktor va administrator uchun majburiy. Katta shriftda holat
/// izohga tushadi (sarlavha so'z o'rtasidan uzilmasin).
class _TotpRow extends StatelessWidget {
  const _TotpRow({required this.enabled});

  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final state = enabled ? 'Yoqilgan' : "O'chiq";
    final hint = enabled ? 'Maktab paneliga kirishda' : 'Maktab panelida yoqiladi';
    final large = usesLargeText(context);
    return GListItem(
      key: const Key('profile.totp'),
      leading: const GTile(icon: GIcons.shieldCheck, hue: GHue.green, size: 40),
      title: 'Ikki bosqichli kirish (2FA)',
      subtitle: large ? '$state · $hint' : hint,
      trailing: large ? null : GChip(label: state, kind: enabled ? GChipKind.ok : GChipKind.warn),
    );
  }
}

/// «Qurilmalarim»: hisob ochiq turgan telefon va brauzerlar.
class _Sessions extends ConsumerWidget {
  const _Sessions();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final sessions = ref.watch(deviceSessionsProvider);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Hisobingiz ochiq turgan telefon va brauzerlar.', style: GText.caption),
        const SizedBox(height: 10),
        switch (sessions) {
          AsyncData(:final value) => GList(
            children: [for (final item in value) _SessionTile(key: ValueKey(item.id), session: item)],
          ),
          AsyncError(:final error) => GNote(
            kind: GNoteKind.warn,
            text: error is ApiFailure ? failureText(error) : "Ro'yxatni yuklab bo'lmadi.",
            action: GLink(
              label: 'Qayta urinish',
              icon: GIcons.arrowCounterClockwise,
              onPressed: () => ref.invalidate(deviceSessionsProvider),
            ),
          ),
          _ => const Padding(
            padding: EdgeInsets.all(16),
            child: Center(child: CircularProgressIndicator(strokeWidth: 2)),
          ),
        },
      ],
    );
  }
}

class _DeletionSheet extends StatelessWidget {
  const _DeletionSheet();

  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text("Hisobni o'chirish", style: GText.h2),
      const SizedBox(height: 8),
      Text(
        'Hisobingiz darhol yopiladi: ilovadan ham, Maktab panelidan ham chiqasiz, direktorga xabar boradi. '
        "30 kun ichida direktor hisobingizni qayta faollashtirsa, so'rov bekor bo'ladi. 30 kundan keyin ismingiz, "
        "telefon, rasm va kirish ma'lumotlaringiz o'chiriladi; maktab yozuvlari «Sobiq xodim» nomi bilan qoladi.",
        style: GText.caption,
      ),
      const SizedBox(height: 20),
      GButton(
        key: const Key('profile.delete.confirm'),
        label: "O'chirish",
        kind: GButtonKind.sos,
        icon: GIcons.trash,
        onPressed: () => Navigator.of(context).pop(true),
      ),
      const SizedBox(height: 10),
      GButton(
        label: 'Bekor qilish',
        kind: GButtonKind.ghost,
        size: GButtonSize.second,
        onPressed: () => Navigator.of(context).pop(false),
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
    return GListItem(
      key: Key('profile.session.${session.id}'),
      leading: GTile(icon: session.isMobile ? GIcons.deviceMobile : GIcons.laptop, hue: GHue.slate, size: 40),
      title: session.title,
      subtitle: '${session.isMobile ? '«Parvoz Employees» ilovasi' : 'Maktab paneli'} · ${_when(session.lastUsedAt)}',
      trailing: session.isCurrent
          ? const GChip(label: 'Shu telefon', kind: GChipKind.ok)
          : GButton(
              key: Key('profile.revoke.${session.id}'),
              label: 'Chiqarish',
              kind: GButtonKind.ghost,
              size: GButtonSize.md,
              expand: false,
              onPressed: _busy ? null : _revoke,
            ),
    );
  }

  static String _when(DateTime at) {
    final local = at.toLocal();
    String two(int value) => value.toString().padLeft(2, '0');
    return '${two(local.day)}.${two(local.month)}.${local.year} ${two(local.hour)}:${two(local.minute)}';
  }
}
