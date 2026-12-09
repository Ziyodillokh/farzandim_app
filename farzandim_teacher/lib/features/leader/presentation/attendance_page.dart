// «Davomat» (TZ U54, dizayn D04): butun maktab bugun — yig'ma chiziq va sinflar server tartibida (kechikkan yo'qlama
// tepada, keyin eng past foiz; hech kim belgilanmagan sinf — oxirida, «—»). Sinf bosilsa — kim yo'q (D05).
//
// «Ustoz kafolati»: sinf qatorida sinf rahbari ismi yo'q; «Yo'qlama kutilmoqda» — faqat sinf darajasida, vaqtsiz.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/domain/class_day.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart' show usesLargeText;
import 'package:farzandim_teacher/features/leader/data/leader_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_attendance.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_home.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

class LeaderAttendancePage extends ConsumerWidget {
  const LeaderAttendancePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final attendance = ref.watch(leaderAttendanceProvider);

    Future<void> refresh() async {
      ref.invalidate(leaderAttendanceProvider);
      try {
        await ref.read(leaderAttendanceProvider.future);
      } on ApiFailure {
        return;
      }
    }

    return GScreen(
      onRefresh: refresh,
      // Server faqat bugungi kunni beradi — sana tanlanmaydi. Katta shriftda belgi sarlavhani siqmasin: izoh qatorida.
      top: usesLargeText(context)
          ? const GTopBar(title: 'Davomat', subtitle: 'Bugun')
          : const GTopBar(
              title: 'Davomat',
              actions: [GChip(label: 'Bugun', icon: GIcons.calendarBlank)],
            ),
      children: leaderStateChildren(
        value: attendance,
        keyPrefix: 'attendance',
        generatedAt: (data) => data.generatedAt,
        onRetry: refresh,
        content: (data) => data.classes.isEmpty
            ? const [
                GNote(
                  key: Key('attendance.dayOff'),
                  kind: GNoteKind.plain,
                  icon: GIcons.calendarBlank,
                  text: "Bugun o'quv kuni emas — sinflarda davomat yo'q.",
                ),
              ]
            : [
                _SchoolSummary(totals: data.totals),
                GSection(
                  title: 'Sinflar · ${data.classes.length}',
                  trailing: Text('eng pasti tepada', style: GText.caption),
                  child: GList(children: [for (final row in data.classes) _ClassRow(row: row)]),
                ),
              ],
      ),
    );
  }
}

/// «Maktab · 618 / 648 — 95%», rangli chiziq va belgilar.
class _SchoolSummary extends StatelessWidget {
  const _SchoolSummary({required this.totals});

  final DayCounts totals;

  @override
  Widget build(BuildContext context) {
    final legend = [
      (count: totals.came, label: 'Keldi', color: presentColor),
      (count: totals.late, label: 'Kechikdi', color: lateColor),
      (count: totals.excused, label: 'Sababli', color: excusedColor),
      (count: totals.absent, label: 'Kelmadi', color: absentColor),
      if (totals.pending > 0) (count: totals.pending, label: 'Belgilanmagan', color: pendingColor),
    ];
    return GGlass(
      key: const Key('attendance.summary'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Maktab · ${ofTotal(totals.came, totals.total)}',
                  key: const Key('attendance.summary.came'),
                  style: GText.h3,
                ),
              ),
              const SizedBox(width: 12),
              RateText(rate: attendedRate(totals), size: 22),
            ],
          ),
          const SizedBox(height: 12),
          CountsBar(counts: totals),
          const SizedBox(height: 12),
          CountsLegend(parts: legend, withCounts: false),
        ],
      ),
    );
  }
}

/// Sinf qatori: nom belgisi, kelganlar va izoh, foiz. Kechikkan yo'qlama — sariq yozuv, vaqtsiz va ismsiz.
class _ClassRow extends StatelessWidget {
  const _ClassRow({required this.row});

  final LeaderClassRow row;

  @override
  Widget build(BuildContext context) {
    final counts = row.counts;
    final (String title, String subtitle, Color? titleColor) = row.rollcallLate
        ? ("Yo'qlama kutilmoqda", "${counts.total} o'quvchi", GColors.warning)
        : row.rate == null
        ? ('Hali belgilanmagan', "${counts.total} o'quvchi", null)
        : ('${ofTotal(counts.came, counts.total)} keldi', countsSummary(counts), null);
    final lines = usesLargeText(context) ? 2 : 1;
    return MergeSemantics(
      child: GPressable(
        key: Key('attendance.class.${row.classId}'),
        pressedScale: .985,
        onTap: () => context.go(AppRoutes.leaderClass(row.classId)),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: GSpace.minTap),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: Row(
              children: [
                _ClassBadge(name: row.className),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        title,
                        maxLines: lines,
                        overflow: TextOverflow.ellipsis,
                        style: titleColor == null ? GText.itemTitle : GText.itemTitle.copyWith(color: titleColor),
                      ),
                      const SizedBox(height: 2),
                      Text(subtitle, maxLines: lines + 1, overflow: TextOverflow.ellipsis, style: GText.caption),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                RateText(rate: row.rate),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// «9-A» — qat'iy o'lchamdagi belgi ichida: shrift kattalashsa kichrayadi, qatorga bo'linmaydi.
class _ClassBadge extends StatelessWidget {
  const _ClassBadge({required this.name});

  final String name;

  @override
  Widget build(BuildContext context) => Container(
    width: 52,
    height: 48,
    padding: const EdgeInsets.symmetric(horizontal: 6),
    decoration: BoxDecoration(
      color: GColors.fieldFill,
      borderRadius: BorderRadius.circular(14),
      border: Border.all(color: const Color(0x1AFFFFFF)),
    ),
    alignment: Alignment.center,
    child: FittedBox(
      fit: BoxFit.scaleDown,
      child: Text(name, maxLines: 1, softWrap: false, style: GText.display(15)),
    ),
  );
}
