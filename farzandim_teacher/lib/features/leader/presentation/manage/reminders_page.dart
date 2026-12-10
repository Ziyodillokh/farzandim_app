// «Eslatmalar» (TZ U57, dizayn D10 «Eslatmalar · 3 faol»): yoqilgan va hali yuborilishi kutilayotgan eslatmalar, eng
// yaqini birinchi — nima, qachon, kimga. Telefonda faqat ko'rish: yaratish, tahrirlash va to'xtatish — Maktab panelida.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart' show WordSafeText;
import 'package:farzandim_teacher/features/leader/data/leader_reminders_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_reminder.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show classLabel, countOf, dot, nbsp;
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show leaderStateChildren;
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

const _months = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentabr',
  'oktabr',
  'noyabr',
  'dekabr',
];

String reminderKindTitle(ReminderKind kind) => switch (kind) {
  ReminderKind.meeting => 'Majlis',
  ReminderKind.exam => 'Imtihon',
  ReminderKind.event => 'Tadbir',
  ReminderKind.holiday => 'Bayram',
  ReminderKind.announcement => "E'lon",
  ReminderKind.scheduleChange => "Jadval o'zgarishi",
};

/// «Bugun, 09:00», «Ertaga, 09:00» yoki «12-dekabr, 09:00» (+ «har hafta»). Server vaqti — Toshkent devor soati.
String reminderWhenText(LeaderReminder reminder, {DateTime? now}) {
  final match = RegExp(r'^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})').firstMatch(reminder.nextAt);
  if (match == null) return reminder.nextAt;
  final day = DateTime.utc(int.parse(match[1]!), int.parse(match[2]!), int.parse(match[3]!));
  final wall = tashkentWallClock(now ?? DateTime.now());
  final today = DateTime.utc(wall.year, wall.month, wall.day);
  final time = '${match[4]}:${match[5]}';
  final date = switch (day.difference(today).inDays) {
    0 => 'Bugun',
    1 => 'Ertaga',
    _ => '${day.day}-${_months[day.month - 1]}',
  };
  final repeat = switch (reminder.repeat) {
    ReminderRepeat.none => '',
    ReminderRepeat.weekly => '${dot}har hafta',
    ReminderRepeat.monthly => '${dot}har oy',
  };
  return '$date, $time$repeat';
}

/// Kimga: «Butun maktab · 642 vasiy», «7-A, 8-B · 54 vasiy», «Tanlangan vasiylar · 3».
String reminderAudienceText(LeaderReminder reminder) {
  final who = switch (reminder.audience) {
    ReminderAudience.school => 'Butun maktab',
    ReminderAudience.classes =>
      reminder.audienceNames.isEmpty ? 'Tanlangan sinflar' : reminder.audienceNames.map(classLabel).join(', '),
    ReminderAudience.guardians => 'Tanlangan vasiylar',
  };
  return '$who$dot${countOf(reminder.recipients, 'vasiy')}';
}

class RemindersPage extends ConsumerWidget {
  const RemindersPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    Future<void> reload() async {
      ref.invalidate(leaderRemindersProvider);
      try {
        await ref.read(leaderRemindersProvider.future);
      } on ApiFailure {
        return;
      }
    }

    return ManageScaffold(
      title: 'Eslatmalar',
      subtitle: 'Faol${nbsp}va kelgusi',
      fallback: AppRoutes.leaderManage,
      onRefresh: reload,
      children: leaderStateChildren(
        value: ref.watch(leaderRemindersProvider),
        keyPrefix: 'reminders',
        onRetry: reload,
        content: (list) => [
          if (list.items.isEmpty)
            const GNote(
              key: Key('reminders.empty'),
              kind: GNoteKind.plain,
              icon: GIcons.bell,
              text: "Faol eslatma yo'q.",
            )
          else
            for (final reminder in list.items) _ReminderCard(reminder: reminder),
          const GNote(
            key: Key('reminders.panelOnly'),
            kind: GNoteKind.plain,
            icon: GIcons.laptop,
            text: "Eslatma qo'shish, o'zgartirish va to'xtatish — Maktab panelida.",
          ),
        ],
      ),
    );
  }
}

class _ReminderCard extends StatelessWidget {
  const _ReminderCard({required this.reminder});

  final LeaderReminder reminder;

  @override
  Widget build(BuildContext context) => GGlass(
    key: Key('reminders.item.${reminder.id}'),
    padding: const EdgeInsets.all(14),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          spacing: 8,
          runSpacing: 6,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            GChip(label: reminderKindTitle(reminder.kind)),
            Text(reminderWhenText(reminder), style: GText.caption),
          ],
        ),
        const SizedBox(height: 8),
        WordSafeText(reminder.title, style: GText.itemTitle, maxLines: 3),
        if (reminder.body.trim().isNotEmpty) ...[
          const SizedBox(height: 4),
          Text(reminder.body, style: GText.caption, maxLines: 4, overflow: TextOverflow.ellipsis),
        ],
        const SizedBox(height: 6),
        Text(reminderAudienceText(reminder), style: GText.caption),
      ],
    ),
  );
}
