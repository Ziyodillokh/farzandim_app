// Profil «Sozlamalar» (dizayn D19, TZ U41; barcha xodimlar): maktab sokin vaqti (faqat ko'rish, har doim amal qiladi),
// o'z sokin vaqtim (varaqda o'zgartiriladi yoki olib tashlanadi — maktabnikiga faqat qo'shiladi) va «Shoshilinch» — sokin
// vaqtda ham shoshilinch bildirishnomalar kelsinmi. PUT butun sozlamani almashtiradi: oyna saqlanganda «Shoshilinch»,
// «Shoshilinch» almashtirilganda oyna ham yuboriladi. Saqlash xatosi joyida ko'rsatiladi, holat o'zgarmaydi.

import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/profile/data/profile_repository.dart';
import 'package:farzandim_teacher/features/profile/domain/notify_settings.dart';
import 'package:farzandim_teacher/features/profile/presentation/profile_texts.dart';
import 'package:farzandim_teacher/features/profile/presentation/quiet_window_sheet.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class ProfileSettingsSection extends ConsumerStatefulWidget {
  const ProfileSettingsSection({super.key});

  @override
  ConsumerState<ProfileSettingsSection> createState() => _ProfileSettingsSectionState();
}

class _ProfileSettingsSectionState extends ConsumerState<ProfileSettingsSection> {
  bool _busy = false;
  String? _saveError;

  /// Server saqlagan oxirgi holat (qayta so'ramasdan ko'rsatiladi).
  NotifySettings? _saved;

  Future<void> _setUrgent(NotifySettings current, {required bool enabled}) async {
    final repository = ref.read(profileRepositoryProvider);
    setState(() {
      _busy = true;
      _saveError = null;
    });
    try {
      final saved = await repository.saveNotifySettings(current.copyWith(urgentDuringQuiet: enabled));
      if (mounted) setState(() => _saved = saved);
    } on ApiFailure catch (failure) {
      if (mounted) setState(() => _saveError = failureText(failure));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// O'z oynasi varaqda saqlanadi (xato bo'lsa varaq ochiq qoladi); «Shoshilinch» o'zgarmaydi.
  Future<void> _editWindow(NotifySettings current) async {
    final repository = ref.read(profileRepositoryProvider);
    setState(() => _saveError = null);
    await showGSheet<bool>(
      context,
      builder: (_) => QuietWindowSheet(
        settings: current,
        onSave: (window) async {
          try {
            final saved = await repository.saveNotifySettings(current.withOwnWindow(window));
            if (mounted) setState(() => _saved = saved);
            return null;
          } on ApiFailure catch (failure) {
            return quietSaveFailureText(failure, failureText);
          }
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final settings = ref.watch(notifySettingsProvider);
    return GSection(
      key: const Key('profile.settings'),
      title: 'Sozlamalar',
      child: switch (settings) {
        AsyncData(:final value) => _content(_saved ?? value),
        AsyncError(:final error) => GNote(
          key: const Key('profile.settings.error'),
          kind: GNoteKind.warn,
          text: error is ApiFailure ? failureText(error) : "Sozlamalarni yuklab bo'lmadi.",
          action: GLink(
            key: const Key('profile.settings.retry'),
            label: 'Qayta urinish',
            icon: GIcons.arrowCounterClockwise,
            onPressed: () => ref.invalidate(notifySettingsProvider),
          ),
        ),
        _ => const Padding(
          padding: EdgeInsets.all(16),
          child: Center(child: CircularProgressIndicator(strokeWidth: 2)),
        ),
      },
    );
  }

  Widget _content(NotifySettings settings) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      GList(
        children: [
          GListItem(
            key: const Key('profile.quiet'),
            leading: const GTile(icon: GIcons.bellSlash, hue: GHue.slate, size: 40),
            title: 'Maktab sokin vaqti',
            subtitle: '${schoolQuietText(settings)} · har doim amal qiladi',
          ),
          GListItem(
            key: const Key('profile.ownQuiet'),
            leading: const GTile(icon: GIcons.clockCountdown, size: 40),
            title: "O'z sokin vaqtim",
            subtitle: ownQuietText(settings),
            onTap: _busy ? null : () => _editWindow(settings),
          ),
          GListItem(
            key: const Key('profile.urgent'),
            leading: const GTile(icon: GIcons.siren, hue: GHue.rose, size: 40),
            title: 'Shoshilinch xabarlar',
            subtitle: urgentSubtitle(enabled: settings.urgentDuringQuiet),
            trailing: GSwitch(
              key: const Key('profile.urgentSwitch'),
              value: settings.urgentDuringQuiet,
              semanticLabel: 'Shoshilinch xabarlar',
              onChanged: _busy ? null : (value) => _setUrgent(settings, enabled: value),
            ),
          ),
        ],
      ),
      if (_saveError case final error?) ...[
        const SizedBox(height: 10),
        GNote(key: const Key('profile.settings.saveError'), kind: GNoteKind.warn, text: error),
      ],
    ],
  );
}
