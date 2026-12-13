// «Kunni nusxalash»: tanlangan kunning darslari boshqa kunga ko'chiriladi (faqat qoralamada — «Saqlash»gacha serverga
// ketmaydi). Maqsad kunda boshqa darslar bo'lsa — nechtasi almashishi oldindan aytiladi.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show nbsp;
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart' show ManageSheetHeader;
import 'package:farzandim_teacher/features/timetable/domain/timetable_grid.dart';
import 'package:farzandim_teacher/features/timetable/presentation/timetable_texts.dart';
import 'package:flutter/material.dart';

/// Tanlangan maqsad kun (ISO); `null` — bekor qilindi.
Future<int?> showCopyDaySheet(
  BuildContext context, {
  required int from,
  required List<int> weekdays,
  required List<int> periodNos,
  required Grid grid,
}) => showGSheet<int>(
  context,
  builder: (_) => _CopyDaySheet(from: from, weekdays: weekdays, periodNos: periodNos, grid: grid),
);

class _CopyDaySheet extends StatefulWidget {
  const _CopyDaySheet({required this.from, required this.weekdays, required this.periodNos, required this.grid});

  final int from;
  final List<int> weekdays;
  final List<int> periodNos;
  final Grid grid;

  @override
  State<_CopyDaySheet> createState() => _CopyDaySheetState();
}

class _CopyDaySheetState extends State<_CopyDaySheet> {
  int? _target;

  @override
  Widget build(BuildContext context) {
    final target = _target;
    final lost = target == null
        ? 0
        : overwriteCount(widget.grid, from: widget.from, to: target, periodNos: widget.periodNos);
    final count = lessonsOnDay(widget.grid, widget.from, widget.periodNos);
    return Column(
      key: const Key('copyDay'),
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ManageSheetHeader(
          title: 'Kunni nusxalash',
          subtitle: '${weekdayFull(widget.from)} (${lessonCountText(count).toLowerCase()}) — qaysi kunga?',
        ),
        const SizedBox(height: 14),
        for (final weekday in widget.weekdays.where((day) => day != widget.from)) ...[
          GOption(
            key: Key('copyDay.to.$weekday'),
            label: weekdayFull(weekday),
            subtitle: lessonCountText(lessonsOnDay(widget.grid, weekday, widget.periodNos)),
            selected: weekday == target,
            onTap: () => setState(() => _target = weekday),
          ),
          const SizedBox(height: 8),
        ],
        if (target != null && lost > 0) ...[
          const SizedBox(height: 4),
          GNote(
            key: const Key('copyDay.warning'),
            kind: GNoteKind.warn,
            text: '${weekdayFull(target)} kunidagi $lost${nbsp}ta dars almashadi. Saqlamaguningizcha qaytarish mumkin.',
          ),
        ],
        const SizedBox(height: 14),
        GButton(
          key: const Key('copyDay.confirm'),
          label: 'Nusxalash',
          icon: GIcons.arrowBendUpRight,
          onPressed: target == null ? null : () => Navigator.of(context).pop(target),
        ),
      ],
    );
  }
}
