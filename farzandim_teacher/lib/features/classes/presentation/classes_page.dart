// «Sinflarim» (E16, TZ U10): o'qituvchining sinflari (`/auth/me` → `classes`; shu javobda ruxsatlar ham bor) — har sinf
// o'z vakolati bilan («Sinf rahbari · Matematika»). Halqa — bugun kelganlar (sinf kuni ro'yxatidan; belgilash bilan
// jonli yangilanadi), belgilar — kutilayotganlar va bugun erta ketadiganlar (tasdiqlangan so'rovlar, faqat erta ketish
// huquqi bo'lgan sinfda). Pastga tortsa — hammasi qayta o'qiladi.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/attendance/application/class_day_controller.dart';
import 'package:farzandim_teacher/features/attendance/application/early_exits_controller.dart';
import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart';
import 'package:farzandim_teacher/features/attendance/domain/roll_call.dart';
import 'package:farzandim_teacher/features/attendance/domain/teacher_class.dart';
import 'package:farzandim_teacher/features/attendance/presentation/roll_call_labels.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_texts.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class ClassesPage extends ConsumerWidget {
  const ClassesPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final classes = ref.watch(teacherClassesProvider);
    Future<void> refresh() => _refresh(ref);

    return GScreen(
      onRefresh: refresh,
      top: const GTopBar(title: 'Sinflarim'),
      children: [
        // Ochiq 1-dars yo'qlamalari (E23) — push o'tkazib yuborilsa ham shu yerdan ochiladi (o'rinbosar sinfi ham).
        const _OpenRollCalls(),
        ...switch (classes) {
          AsyncData(:final value) when value.classes.isEmpty => const [
            GNote(
              key: Key('classes.empty'),
              text: 'Sizga hali sinf yoki dars yuklamasi biriktirilmagan. Rahbaringizga murojaat qiling.',
            ),
          ],
          AsyncData(:final value) => [
            if (value.canViewAttendance) _StaleNote(classes: value, onRefresh: refresh),
            for (final item in value.classes) _ClassCard(item: item, classes: value),
            if (value.canViewAttendance) const _RingHint(),
          ],
          AsyncError(:final error) when !classes.isLoading => [
            GNote(
              key: const Key('classes.error'),
              kind: GNoteKind.warn,
              text: error is ApiFailure ? failureText(error) : "Sinflarni yuklab bo'lmadi. Qayta urinib ko'ring.",
            ),
            GButton(
              key: const Key('classes.retry'),
              label: 'Qayta urinish',
              kind: GButtonKind.ghost,
              onPressed: refresh,
            ),
          ],
          _ => const [ClassLoading()],
        },
      ],
    );
  }

  /// Sinflar, har sinf kuni va erta ketishlar qayta o'qiladi. Xatolar ekranning o'zida ko'rinadi.
  static Future<void> _refresh(WidgetRef ref) async {
    ref
      ..invalidate(rollCallBoardProvider)
      ..invalidate(teacherClassesProvider);
    final TeacherClasses classes;
    try {
      classes = await ref.read(teacherClassesProvider.future);
    } on ApiFailure {
      return;
    }
    if (!classes.canViewAttendance) return;
    await Future.wait([
      for (final item in classes.classes) ref.read(classDayControllerProvider(item.id).notifier).refresh(),
      if (classes.hasEarlyExits) ref.read(earlyExitsControllerProvider.notifier).refresh(),
    ]);
  }
}

/// Ilova kechadan ochiq qolgan bo'lsa halqalar eski kunniki — yangilashni taklif qiladi.
class _StaleNote extends ConsumerWidget {
  const _StaleNote({required this.classes, required this.onRefresh});

  final TeacherClasses classes;
  final Future<void> Function() onRefresh;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final today = tashkentDayKey(ref.watch(attendanceClockProvider)());
    String? staleDay;
    for (final item in classes.classes) {
      final date = ref.watch(classDayControllerProvider(item.id)).valueOrNull?.day.date;
      if (date != null && date.compareTo(today) < 0) staleDay = date;
    }
    if (staleDay == null) return const SizedBox.shrink();
    return GNote(
      key: const Key('classes.stale'),
      kind: GNoteKind.warn,
      text: "Ma'lumot ${dayText(staleDay)} kuni uchun. Bugungisini ko'rish uchun yangilang.",
      action: GLink(label: 'Yangilash', onPressed: onRefresh),
    );
  }
}

class _ClassCard extends ConsumerWidget {
  const _ClassCard({required this.item, required this.classes});

  final TeacherClass item;
  final TeacherClasses classes;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final canView = classes.canViewAttendance;
    final day = canView ? ref.watch(classDayControllerProvider(item.id)) : null;
    final state = day?.valueOrNull;
    final counts = state != null && state.day.isSchoolDay ? state.counts : null;
    final leaving = classes.canDecideEarlyExits(item)
        ? ref.watch(earlyExitsControllerProvider).valueOrNull?.approvedFor(item.id).length ?? 0
        : 0;
    final chips = [
      if (state != null && !state.day.isSchoolDay)
        const GChip(label: 'Dam olish kuni', icon: GIcons.calendarBlank)
      else if (counts != null && counts.pending > 0)
        GChip(label: '${counts.pending} kutilmoqda', icon: waitingIcon)
      else if (counts != null && counts.total > 0)
        const GChip(label: 'Hammasi belgilangan', icon: GIcons.checks, kind: GChipKind.ok),
      if (day != null && day.hasError && state == null)
        const GChip(label: 'Davomat yuklanmadi', icon: GIcons.warningCircle, kind: GChipKind.warn),
      if (leaving > 0) GChip(label: '$leaving erta ketadi', icon: GIcons.doorOpen, kind: GChipKind.warn),
    ];
    final teaching = teachingText(item);
    final spoken = [
      item.name,
      [if (item.isHomeroom) homeroomLabel, if (teaching.isNotEmpty) teaching].join(' · '),
      if (counts != null) cameLabel(counts),
      ...chips.map((chip) => chip.label),
    ].where((part) => part.isNotEmpty).join(', ');

    return GPressable(
      key: Key('classes.card.${item.id}'),
      semanticLabel: spoken,
      pressedScale: .985,
      onTap: () => context.go(AppRoutes.classPage(item.id)),
      child: GGlass(
        padding: EdgeInsets.zero,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.all(GSpace.cardPad),
              child: Row(
                children: [
                  if (canView) ...[AttendanceRing(counts: counts), const SizedBox(width: 16)],
                  Expanded(
                    child: _Titles(item: item, teaching: teaching),
                  ),
                  const SizedBox(width: 8),
                  const GIcon(GIcons.caretRight, size: 18, color: GColors.chevron, secondaryOpacity: 0),
                ],
              ),
            ),
            if (chips.isNotEmpty) ...[
              const Divider(height: 1, thickness: 1, color: GColors.divider),
              Padding(
                padding: const EdgeInsets.fromLTRB(GSpace.cardPad, 12, GSpace.cardPad, 14),
                child: Wrap(spacing: 6, runSpacing: 6, children: chips),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// «6-B» va «Sinf rahbari · Matematika» (rahbarlik — ajratilgan rangda).
class _Titles extends StatelessWidget {
  const _Titles({required this.item, required this.teaching});

  final TeacherClass item;
  final String teaching;

  @override
  Widget build(BuildContext context) {
    final lines = usesLargeText(context) ? 2 : 1;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(item.name, style: GText.h2.copyWith(fontSize: 22), maxLines: 1, overflow: TextOverflow.ellipsis),
        const SizedBox(height: 4),
        Text.rich(
          TextSpan(
            children: [
              if (item.isHomeroom)
                TextSpan(
                  text: homeroomLabel,
                  style: GText.onest(13, weight: FontWeight.w600, color: GHue.sky.icon),
                ),
              if (item.isHomeroom && teaching.isNotEmpty) const TextSpan(text: ' · '),
              if (teaching.isNotEmpty) TextSpan(text: teaching),
            ],
          ),
          key: Key('classes.role.${item.id}'),
          style: GText.onest(13, color: GColors.textMuted, height: 1.4),
          maxLines: lines,
          overflow: TextOverflow.ellipsis,
        ),
      ],
    );
  }
}

class _RingHint extends StatelessWidget {
  const _RingHint();

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: 4),
    child: Row(
      children: [
        const GIcon(GIcons.info, size: 15, color: GColors.textFaint),
        const SizedBox(width: 6),
        Expanded(child: Text('Halqa — bugun maktabga kelganlar', style: GText.meta)),
      ],
    ),
  );
}

/// Men oladigan ochiq yo'qlamalar: har biri — «6-B · 1-dars yo'qlamasi», «17 daq · eshikdan 3 kirmagan». Xato yoki
/// yo'qlama yo'q bo'lsa — hech narsa (asosiy ro'yxatga xalaqit bermaydi).
class _OpenRollCalls extends ConsumerWidget {
  const _OpenRollCalls();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final open = ref.watch(rollCallBoardProvider).valueOrNull?.open ?? const <RollCall>[];
    if (open.isEmpty) return const SizedBox.shrink();
    final now = ref.watch(attendanceClockProvider)();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final item in open)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: _RollCallCard(item: item, minutesLeft: item.minutesLeft(now)),
          ),
      ],
    );
  }
}

class _RollCallCard extends StatelessWidget {
  const _RollCallCard({required this.item, required this.minutesLeft});

  final RollCall item;
  final int minutesLeft;

  @override
  Widget build(BuildContext context) {
    final missing = item.notEntered.length;
    final detail = item.doorData ? 'Eshikdan $missing kirmagan' : "Eshik ma'lumoti yo'q";
    return GPressable(
      key: Key('classes.rollcall.${item.classId}'),
      semanticLabel: "${item.className}, 1-dars yo'qlamasi, ${minutesLeftLabel(minutesLeft)}",
      pressedScale: .985,
      onTap: () => context.go(AppRoutes.rollCall(item.classId)),
      child: GGlass(
        child: Row(
          children: [
            const GTile(icon: GIcons.listChecks, hue: GHue.orange),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    "${item.className} · 1-dars yo'qlamasi",
                    style: GText.itemTitle,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                  ),
                  const SizedBox(height: 2),
                  Text(detail, style: GText.caption, maxLines: 2, overflow: TextOverflow.ellipsis),
                ],
              ),
            ),
            const SizedBox(width: 8),
            GChip(label: minutesLeftLabel(minutesLeft), icon: GIcons.clockCountdown, kind: GChipKind.warn),
          ],
        ),
      ),
    );
  }
}
