// Tasdiq varag'i (dizayn D09): kimga (va server hisobi — necha ota-ona, ilovada / SMS, o'quvchi yoki xodim), qachon
// (server tanaffus vaqti) va sarlavha. Qamrov varaq ochilganda so'raladi; yuklanmasa yoki xato bo'lsa varaq sonlarsiz
// ko'rinadi — yuborishni hech qachon to'xtatmaydi. «Tasdiqlash» → PIN / barmoq izi oynasi (so'rovning o'zi so'raydi).

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart'
    show WordSafeText, usesLargeText;
import 'package:farzandim_teacher/features/leader/application/leader_messages_providers.dart';
import 'package:farzandim_teacher/features/leader/domain/announcement_reach.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_announcement.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_message_texts.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class AnnounceConfirmSheet extends ConsumerWidget {
  const AnnounceConfirmSheet({required this.draft, required this.classNames, super.key});

  final AnnouncementDraft draft;

  /// Tanlangan sinflar nomi (`CLASSES`).
  final List<String> classNames;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final preview = ref.watch(announcementReachProvider(draft.audience));
    final reach = preview.valueOrNull;
    final now = ref.watch(attendanceClockProvider)();
    return Column(
      key: const Key('announce.sheet'),
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Tasdiqlang', style: GText.h2),
        const SizedBox(height: 12),
        GList(
          children: [
            _SheetFact(
              key: const Key('announce.sheet.audience'),
              icon: GIcons.users,
              label: 'Kimga',
              value: audienceText(draft.target, classNames, includeStudents: draft.includeStudents),
              details: _reachDetails(reach, loading: preview.isLoading),
            ),
            _SheetFact(
              key: const Key('announce.sheet.when'),
              icon: GIcons.clock,
              label: 'Qachon',
              value: draftWhenText(draft.target, urgent: draft.urgent, reach: reach, now: now),
            ),
            _SheetFact(icon: GIcons.megaphoneSimple, label: 'Sarlavha', value: draft.title),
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

  /// Server hisobi: kimga (va o'quvchilar), ota-onalarga qanday yetadi. Yuklanayotganda — izoh, xato — hech narsa.
  static List<Widget> _reachDetails(AnnouncementReach? reach, {required bool loading}) {
    if (reach == null) {
      return [
        if (loading) Text('Hisoblanmoqda…', key: const Key('announce.sheet.reach.loading'), style: GText.caption),
      ];
    }
    final channels = reachChannels(reach);
    return [
      WordSafeText(reachWho(reach), key: const Key('announce.sheet.reach'), style: _reachStyle, maxLines: 2),
      if (channels != null)
        WordSafeText(channels, key: const Key('announce.sheet.channels'), style: GText.caption, maxLines: 2),
    ];
  }
}

final TextStyle _reachStyle = GText.onest(13.5, weight: FontWeight.w600, color: GColors.textLabel);

/// Varaq qatori: belgi, kichik yorliq, qiymat va (bo'lsa) qo'shimcha qatorlar. Katta shriftda belgi olib tashlanadi —
/// qiymatga joy qoladi.
class _SheetFact extends StatelessWidget {
  const _SheetFact({required this.icon, required this.label, required this.value, super.key, this.details = const []});

  final GIconData icon;
  final String label;
  final String value;
  final List<Widget> details;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: ConstrainedBox(
      constraints: const BoxConstraints(minHeight: GSpace.minTap),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Row(
          children: [
            if (!usesLargeText(context)) ...[GTile(icon: icon, size: 40), const SizedBox(width: 12)],
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(label, style: GText.caption),
                  const SizedBox(height: 2),
                  Text(value, style: GText.itemTitle),
                  for (final detail in details) ...[const SizedBox(height: 2), detail],
                ],
              ),
            ),
          ],
        ),
      ),
    ),
  );
}
