// Sinf varag'i (E17, TZ U12, U29): sinf nomi va vakolat («Sinf rahbari»), «Davomat» kartasi (bugun kelganlar → E18) va
// o'quvchilar holati bilan («Kutilmoqda», «Keldi», …). Fan o'qituvchisi ham shu ro'yxatni ko'radi (belgilash — E18 da,
// faqat sinf rahbariga). Sinf rahbariga — «Erta ketish» (E20), «Ziddiyatlar» (E23·c) va «Sababli arizalar» (E24)
// kartalari; kanvasdagi «Sinfga e'lon», «Istisno» — bo'limlari tayyor bo'lganda.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/absence_notices_controller.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/attendance/application/class_day_controller.dart';
import 'package:farzandim_teacher/features/attendance/application/conflicts_controller.dart';
import 'package:farzandim_teacher/features/attendance/application/early_exits_controller.dart';
import 'package:farzandim_teacher/features/attendance/common/action_result.dart';
import 'package:farzandim_teacher/features/attendance/domain/teacher_class.dart';
import 'package:farzandim_teacher/features/classes/presentation/class_texts.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_queue_tiles.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class ClassPage extends ConsumerWidget {
  const ClassPage({required this.classId, super.key});

  final String classId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final classes = ref.watch(teacherClassesProvider);
    final item = classes.valueOrNull?.byId(classId);
    final canView = classes.valueOrNull?.canViewAttendance ?? false;
    final day = canView ? ref.watch(classDayControllerProvider(classId)) : null;
    final title = item?.name ?? day?.valueOrNull?.day.className ?? '';

    Future<void> refresh() async {
      final messenger = ScaffoldMessenger.of(context);
      final inset = GTabInset.of(context);
      if (classes.hasError) ref.invalidate(teacherClassesProvider);
      final loaded = classes.valueOrNull;
      // Navbat kartalari (erta ketish, ziddiyatlar, «Sababli») ham — xatosi xabarsiz (karta soni o'zgarmay qoladi).
      final queues = Future.wait([
        if (item != null && (loaded?.canDecideEarlyExits(item) ?? false))
          ref.read(earlyExitsControllerProvider.notifier).refresh(),
        if (item != null && (loaded?.canCorrect(item) ?? false)) ...[
          ref.read(conflictsControllerProvider.notifier).refresh(),
          ref.read(absenceNoticesControllerProvider.notifier).refresh(),
        ],
      ]);
      if (canView) {
        final result = await ref.read(classDayControllerProvider(classId).notifier).refresh();
        if (result case ActionFailed(:final failure) when day?.hasValue ?? false) {
          showClassMessage(messenger, failureText(failure), bottomInset: inset);
        }
      }
      await queues;
    }

    return GScreen(
      onRefresh: refresh,
      top: GTopBar(
        title: title,
        leading: GTopBar.back(
          label: 'Orqaga',
          onPressed: () => context.canPop() ? context.pop() : context.go(AppRoutes.classes),
        ),
        actions: [
          if (item?.isHomeroom ?? false)
            ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 150),
              child: const GChip(label: homeroomLabel, icon: GIcons.star, kind: GChipKind.info),
            ),
        ],
      ),
      children: _children(context, classes, item, day, refresh),
    );
  }

  List<Widget> _children(
    BuildContext context,
    AsyncValue<TeacherClasses> classes,
    TeacherClass? item,
    AsyncValue<ClassDayState>? day,
    Future<void> Function() refresh,
  ) {
    final loaded = classes.valueOrNull;
    if (loaded == null) return classes.hasError && !classes.isLoading ? _failed(classes.error, refresh) : _loading;
    if (item == null) {
      return const [
        GNote(key: Key('class.missing'), kind: GNoteKind.warn, text: "Bu sinf sizning ro'yxatingizda yo'q."),
      ];
    }
    if (day == null) return const [GNote(text: "Bu sinf davomatini ko'rish huquqingiz yo'q.")];
    final state = day.valueOrNull;
    if (state != null) {
      return _content(
        context,
        state,
        queues: ClassQueueTiles(item: item, classes: loaded),
      );
    }
    return day.hasError && !day.isLoading ? _failed(day.error, refresh) : _loading;
  }

  static const _loading = [ClassLoading()];

  static List<Widget> _failed(Object? error, Future<void> Function() retry) => [
    GNote(
      key: const Key('class.error'),
      kind: GNoteKind.warn,
      text: error is ApiFailure ? failureText(error) : "Ma'lumotni yuklab bo'lmadi. Qayta urinib ko'ring.",
    ),
    GButton(key: const Key('class.retry'), label: 'Qayta urinish', kind: GButtonKind.ghost, onPressed: retry),
  ];

  List<Widget> _content(BuildContext context, ClassDayState state, {required Widget queues}) {
    final entries = state.entries;
    final schoolDay = state.day.isSchoolDay;
    return [
      if (!schoolDay) const GNote(key: Key('class.dayOff'), text: 'Bugun bu sinf uchun dam olish kuni.'),
      _AttendanceCard(
        detail: schoolDay ? _countsLine(state) : 'Dam olish kuni',
        onTap: () => context.go(AppRoutes.classAttendance(classId)),
      ),
      queues,
      if (entries.isEmpty)
        const GNote(kind: GNoteKind.plain, text: "Sinfda hali o'quvchi yo'q.")
      else
        GSection(
          title: "O'quvchilar · ${entries.length}",
          child: GList(
            children: [
              for (final entry in entries)
                StudentRow(
                  key: Key('class.student.${entry.student.studentId}'),
                  studentId: entry.student.studentId,
                  name: entry.student.name,
                  subtitle: entrySubtitle(entry),
                  status: schoolDay ? statusChip(entry.status) : null,
                ),
            ],
          ),
        ),
    ];
  }

  static String _countsLine(ClassDayState state) {
    final counts = state.counts;
    final waiting = counts.pending > 0 ? ' · ${counts.pending} kutilmoqda' : '';
    return '${cameLabel(counts)}$waiting';
  }
}

/// «Davomat · 27 / 30 keldi» — sinfning bugungi ro'yxatiga (E18).
class _AttendanceCard extends StatelessWidget {
  const _AttendanceCard({required this.detail, required this.onTap});

  final String detail;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => GPressable(
    key: const Key('class.attendance'),
    semanticLabel: 'Davomat, $detail',
    pressedScale: .985,
    onTap: onTap,
    child: GGlass(
      child: Row(
        children: [
          const GTile(icon: GIcons.usersThree, hue: GHue.green),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Davomat', style: GText.itemTitle, maxLines: 1, overflow: TextOverflow.ellipsis),
                const SizedBox(height: 2),
                Text(detail, style: GText.caption),
              ],
            ),
          ),
          const SizedBox(width: 8),
          const GIcon(GIcons.caretRight, size: 18, color: GColors.chevron, secondaryOpacity: 0),
        ],
      ),
    ),
  );
}
