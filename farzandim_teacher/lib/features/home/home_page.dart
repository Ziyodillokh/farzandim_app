// «Bugun» (TZ U10, E06): hozirgi / keyingi dars, qaror kutayotgan ishlar (javobsiz xabarlar, tekshirish, erta ketish) va
// kunning darslari; darsni bosganda — «Dars varag'i» (E07). Avatar — profil, qo'ng'iroqcha — bildirishnomalar. Pastga
// tortsa — yangilanadi.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/core/text/person_name.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/home/data/today_repository.dart';
import 'package:farzandim_teacher/features/home/lesson_sheet.dart';
import 'package:farzandim_teacher/features/notifications/data/notifications_repository.dart';
import 'package:farzandim_teacher/features/timetable/domain/timetable_subjects.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class HomePage extends ConsumerWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final me = ref.watch(staffMeProvider);
    final today = ref.watch(todayProvider);
    final hasUnread = ref.watch(hasUnreadNotificationsProvider);
    // Xato bo'lsa — ekranning o'zida ko'rinadi (bu yerda tashqariga otilmaydi).
    Future<void> refresh() async {
      ref
        ..invalidate(staffMeProvider)
        ..invalidate(todayProvider)
        ..invalidate(notificationsProvider);
      try {
        await ref.read(todayProvider.future);
      } on ApiFailure {
        return;
      }
    }

    return GScreen(
      onRefresh: refresh,
      top: _Header(me: me.valueOrNull, hasUnread: hasUnread),
      children: switch (today) {
        AsyncData(:final value) => _content(value),
        // Qayta urinish paytida — xato emas, kutish belgisi.
        AsyncError(:final error) when !today.isLoading => [
          GNote(
            key: const Key('home.error'),
            kind: GNoteKind.warn,
            text: error is ApiFailure ? failureText(error) : "Ma'lumotni yuklab bo'lmadi. Qayta urinib ko'ring.",
          ),
          GButton(key: const Key('home.retry'), label: 'Qayta urinish', kind: GButtonKind.ghost, onPressed: refresh),
        ],
        _ => const [
          Padding(
            padding: EdgeInsets.all(32),
            child: Center(child: CircularProgressIndicator()),
          ),
        ],
      },
    );
  }

  List<Widget> _content(TodayView view) {
    final focus = view.focus;
    return [
      if (view.dayOff)
        GNote(text: view.dayOffName == null ? 'Bugun dam olish kuni.' : 'Bugun bayram: ${view.dayOffName}.'),
      if (focus != null) _FocusCard(lesson: focus),
      _QueueRow(queue: view.queue),
      const _WeekEntry(),
      if (view.lessons.isNotEmpty)
        GSection(
          title: 'Bugungi darslar',
          child: GList(children: [for (final lesson in view.lessons) _LessonRow(lesson: lesson)]),
        )
      else if (!view.dayOff)
        const GNote(kind: GNoteKind.plain, text: "Bugun jadvalda sizning darsingiz yo'q."),
    ];
  }
}

// Vaqt oralig'i (U+2060 — so'z bog'lovchi) bir qatorda qoladi: «08:30–» / «09:15» bo'lib bo'linmaydi.
// Boshqa o'qituvchining o'rniga o'tiladigan dars — oxirida «o'rinbosar».
String _lessonMeta(TodayLesson lesson) => [
  '${lesson.periodNo}-dars',
  '${lesson.start}\u2060–\u2060${lesson.end}',
  ?lesson.room,
  if (lesson.substitute) "o'rinbosar",
].join(' · ');

/// «Haftalik jadval» — butun hafta darslari (o'rinbosarliklar va bayramlar bilan).
class _WeekEntry extends StatelessWidget {
  const _WeekEntry();

  @override
  Widget build(BuildContext context) => GList(
    children: [
      GListItem(
        key: const Key('home.week'),
        leading: const GTile(icon: GIcons.calendarDots, hue: GHue.sky, size: 40),
        title: 'Haftalik jadval',
        subtitle: 'Butun hafta darslari',
        onTap: () => context.push(AppRoutes.myWeek),
      ),
    ],
  );
}

class _Header extends StatelessWidget {
  const _Header({required this.me, required this.hasUnread});

  final StaffMe? me;
  final bool hasUnread;

  @override
  Widget build(BuildContext context) {
    final fullName = me?.fullName ?? '';
    final parts = fullName.split(' ').where((p) => p.isNotEmpty).toList();
    final first = givenName(fullName);
    final initials = parts.take(2).map((p) => p.characters.first).join();
    return Padding(
      padding: const EdgeInsets.fromLTRB(GSpace.screenH, 8, GSpace.screenH, 4),
      child: Row(
        children: [
          GPressable(
            key: const Key('home.profile'),
            semanticLabel: 'Profil',
            onTap: () => context.push(AppRoutes.profile),
            child: GAvatar(initials: initials.isEmpty ? '•' : initials),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(me?.schoolName ?? '', style: GText.caption, maxLines: 1, overflow: TextOverflow.ellipsis),
                Text(
                  first.isEmpty ? 'Xush kelibsiz' : 'Xush kelibsiz, $first',
                  key: const Key('home.greeting'),
                  style: GText.h3,
                  // Egasi qoidasi: ism kesilmaydi — katta shriftda ikki qatorgacha.
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
              ],
            ),
          ),
          GIconButton(
            key: const Key('home.notifications'),
            icon: GIcons.bell,
            label: hasUnread ? "Bildirishnomalar, o'qilmagani bor" : 'Bildirishnomalar',
            badge: hasUnread,
            onPressed: () => context.push(AppRoutes.notifications),
          ),
        ],
      ),
    );
  }
}

class _FocusCard extends StatelessWidget {
  const _FocusCard({required this.lesson});

  final TodayLesson lesson;

  @override
  Widget build(BuildContext context) {
    final now = lesson.state == LessonState.now;
    return GPressable(
      key: const Key('home.focus'),
      semanticLabel:
          "${now ? 'Hozir darsda' : 'Keyingi dars'}: ${lesson.className} · ${timetableSubjectLabel(lesson.subject)}",
      onTap: () => showLessonSheet(context, lesson),
      child: GGlass(
        kind: GGlassKind.feat,
        child: Row(
          children: [
            GTile(icon: now ? GIcons.playCircle : GIcons.clock, hue: now ? GHue.green : GHue.blue),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(now ? 'Hozir darsda' : 'Keyingi dars', style: GText.label),
                  const SizedBox(height: 4),
                  Text(
                    '${lesson.className} · ${timetableSubjectLabel(lesson.subject)}',
                    style: GText.h3,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  Text(_lessonMeta(lesson), style: GText.caption),
                ],
              ),
            ),
            const SizedBox(width: 8),
            const GIcon(GIcons.caretRight, size: 18, color: GColors.textMuted),
          ],
        ),
      ),
    );
  }
}

typedef _QueueItem = ({String key, String label, int count, GIconData icon, String route});

class _QueueRow extends StatelessWidget {
  const _QueueRow({required this.queue});

  final TodayQueue queue;

  @override
  Widget build(BuildContext context) {
    final items = <_QueueItem>[
      if (queue.unreadThreads case final count?)
        (
          key: 'home.queue.messages',
          label: 'Xabarlar',
          count: count,
          icon: GIcons.chatsCircle,
          route: AppRoutes.messages,
        ),
      if (queue.toReview case final count?)
        (
          key: 'home.queue.review',
          label: 'Tekshirish',
          count: count,
          icon: GIcons.clipboardText,
          route: AppRoutes.homework,
        ),
      if (queue.earlyExitsToDecide case final count?)
        (
          key: 'home.queue.exits',
          label: 'Erta ketish',
          count: count,
          icon: GIcons.doorOpen,
          route: AppRoutes.earlyExits,
        ),
    ];
    if (items.isEmpty) return const SizedBox.shrink();
    return Row(
      children: [
        for (final (index, item) in items.indexed) ...[
          if (index > 0) const SizedBox(width: 10),
          Expanded(child: _QueueTile(item: item)),
        ],
      ],
    );
  }
}

class _QueueTile extends StatelessWidget {
  const _QueueTile({required this.item});

  final _QueueItem item;

  @override
  Widget build(BuildContext context) => GPressable(
    key: Key(item.key),
    semanticLabel: '${item.label}: ${item.count}',
    onTap: () => context.go(item.route),
    child: GGlass(
      padding: const EdgeInsets.fromLTRB(12, 14, 12, 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          GTile(icon: item.icon, size: 36, hue: item.count > 0 ? GHue.blue : GHue.slate),
          const SizedBox(height: 12),
          Text('${item.count}', style: GText.display(26)),
          const SizedBox(height: 4),
          Text(item.label, style: GText.caption, maxLines: 1, overflow: TextOverflow.ellipsis),
        ],
      ),
    ),
  );
}

class _LessonRow extends StatelessWidget {
  const _LessonRow({required this.lesson});

  final TodayLesson lesson;

  @override
  Widget build(BuildContext context) {
    final (chip, kind) = switch (lesson.state) {
      LessonState.now => ('Hozir', GChipKind.ok),
      LessonState.next => ('Keyingi', GChipKind.info),
      LessonState.done => ("O'tdi", GChipKind.neutral),
      LessonState.later => (null, GChipKind.neutral),
    };
    return GListItem(
      // Vaqt «08 / :3 / 0» bo'lib bo'linmasin: katta shriftda ustunga sig'guncha kichrayadi.
      leading: SizedBox(
        width: 48,
        child: FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerLeft,
          child: Text(lesson.start, maxLines: 1, softWrap: false, style: GText.display(14)),
        ),
      ),
      title: '${lesson.className} · ${timetableSubjectLabel(lesson.subject)}',
      subtitle: _lessonMeta(lesson),
      trailing: chip == null ? null : GChip(label: chip, kind: kind),
      showChevron: false,
      onTap: () => showLessonSheet(context, lesson),
    );
  }
}
