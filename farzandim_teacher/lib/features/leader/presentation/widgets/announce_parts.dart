// «Yangi e'lon» qismlari (dizayn D08, D09): kalitli qator, sinf tugmachasi va tasdiq varag'i.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart'
    show WordSafeText, usesLargeText;
import 'package:farzandim_teacher/features/leader/domain/leader_announcement.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_message_texts.dart';
import 'package:flutter/material.dart';

/// Belgi, sarlavha va izoh, o'ngda — kalit. Butun qator bosiladi. Katta shriftda belgi olib tashlanadi va uzun so'z
/// («O'quvchilarga») sig'adigan qilib kichrayadi — so'z o'rtasidan uzilmaydi.
class AnnounceSwitchRow extends StatelessWidget {
  const AnnounceSwitchRow({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.value,
    required this.onChanged,
    super.key,
    this.hue = GHue.blue,
  });

  final GIconData icon;
  final GHue hue;
  final String title;
  final String subtitle;
  final bool value;
  final ValueChanged<bool>? onChanged;

  @override
  Widget build(BuildContext context) {
    final onChanged = this.onChanged;
    final large = usesLargeText(context);
    final row = ConstrainedBox(
      constraints: const BoxConstraints(minHeight: GSpace.minTap),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Row(
          children: [
            if (!large) ...[GTile(icon: icon, hue: hue, size: 40), const SizedBox(width: 12)],
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  WordSafeText(title, style: GText.itemTitle, maxLines: 3),
                  const SizedBox(height: 2),
                  WordSafeText(subtitle, style: GText.caption, maxLines: 6),
                ],
              ),
            ),
            const SizedBox(width: 12),
            GSwitch(value: value, onChanged: onChanged, semanticLabel: title),
          ],
        ),
      ),
    );
    return GList(
      children: [
        MergeSemantics(
          child: onChanged == null ? row : GPressable(onTap: () => onChanged(!value), pressedScale: .985, child: row),
        ),
      ],
    );
  }
}

const _chipOn = Color(0x384F86FF);
const _chipOnBorder = Color(0x738CB4FF);

/// Tanlanadigan sinf («7-A»).
class AnnounceClassChip extends StatelessWidget {
  const AnnounceClassChip({required this.label, required this.selected, required this.onTap, super.key});

  final String label;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => GPressable(
    onTap: onTap,
    selected: selected,
    semanticLabel: label,
    haptic: true,
    child: AnimatedContainer(
      duration: const Duration(milliseconds: 150),
      constraints: const BoxConstraints(minHeight: GSpace.minTap, minWidth: 64),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
      decoration: BoxDecoration(
        color: selected ? _chipOn : GColors.fieldFill,
        borderRadius: BorderRadius.circular(GRadius.segment),
        border: Border.all(color: selected ? _chipOnBorder : const Color(0x17FFFFFF)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          if (selected) ...[
            const GIcon(GIcons.check, size: 15, color: GColors.white),
            const SizedBox(width: 6),
          ],
          Text(
            label,
            softWrap: false,
            style: GText.onest(15, weight: FontWeight.w600, color: selected ? GColors.white : GColors.textLabel),
          ),
        ],
      ),
    ),
  );
}

/// Tasdiq varag'i (D09): kimga, qachon, sarlavha. «Tasdiqlash» → PIN / barmoq izi oynasi (so'rovning o'zi so'raydi).
class AnnounceConfirmSheet extends StatelessWidget {
  const AnnounceConfirmSheet({required this.draft, required this.classNames, super.key});

  final AnnouncementDraft draft;

  /// Tanlangan sinflar nomi (`CLASSES`).
  final List<String> classNames;

  @override
  Widget build(BuildContext context) => Column(
    key: const Key('announce.sheet'),
    mainAxisSize: MainAxisSize.min,
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Text('Tasdiqlang', style: GText.h2),
      const SizedBox(height: 12),
      GList(
        children: [
          GListItem(
            key: const Key('announce.sheet.audience'),
            leading: const GTile(icon: GIcons.users, size: 40),
            title: 'Kimga',
            subtitle: audienceText(draft.target, classNames, includeStudents: draft.includeStudents),
          ),
          GListItem(
            key: const Key('announce.sheet.when'),
            leading: const GTile(icon: GIcons.clock, size: 40),
            title: 'Qachon',
            subtitle: draftWhenText(draft.target, urgent: draft.urgent),
          ),
          GListItem(
            leading: const GTile(icon: GIcons.megaphoneSimple, size: 40),
            title: 'Sarlavha',
            subtitle: draft.title,
          ),
        ],
      ),
      if (draft.urgent) ...[
        const SizedBox(height: 12),
        const GNote(
          key: Key('announce.sheet.urgent'),
          kind: GNoteKind.sos,
          icon: GIcons.siren,
          text: 'Shoshilinch: darhol, sokin soatda ham boradi va jurnalda alohida belgilanadi.',
        ),
      ],
      const SizedBox(height: 12),
      Text("Yuborishdan oldin PIN kod yoki barmoq izi so'raladi.", style: GText.caption),
      const SizedBox(height: 16),
      GButton(
        key: const Key('announce.confirm'),
        label: 'Tasdiqlash',
        icon: GIcons.fingerprint,
        onPressed: () => Navigator.of(context).pop(true),
      ),
      const SizedBox(height: 8),
      GButton(
        key: const Key('announce.cancel'),
        label: 'Bekor qilish',
        kind: GButtonKind.ghost,
        onPressed: () => Navigator.of(context).pop(false),
      ),
    ],
  );
}
