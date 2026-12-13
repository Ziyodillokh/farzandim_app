// Sinf jadvalining «Jadval» bo'limi: smena kunlari tanlagichi (o'zgargan / xatoli kunlar belgili), kun sarlavhasi va
// «Kunni nusxalash», smenaning har DARS davri — fan, o'qituvchi va xona yoki «Bo'sh dars». Qatorni bosish — tahrir.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart' show WordSafeText;
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show nbsp;
import 'package:farzandim_teacher/features/timetable/application/timetable_draft_controller.dart';
import 'package:farzandim_teacher/features/timetable/domain/class_timetable.dart';
import 'package:farzandim_teacher/features/timetable/domain/timetable_grid.dart';
import 'package:farzandim_teacher/features/timetable/presentation/timetable_texts.dart';
import 'package:farzandim_teacher/features/timetable/presentation/widgets/day_selector.dart';
import 'package:farzandim_teacher/features/timetable/presentation/widgets/timetable_row.dart';
import 'package:flutter/material.dart';

class WeekEditor extends StatelessWidget {
  const WeekEditor({
    required this.draft,
    required this.weekday,
    required this.onSelectDay,
    required this.onEdit,
    required this.onCopyDay,
    super.key,
  });

  final TimetableDraft draft;

  /// Tanlangan kun (ISO).
  final int weekday;
  final ValueChanged<int> onSelectDay;
  final void Function(int weekday, BellPeriod period) onEdit;
  final VoidCallback onCopyDay;

  static const _gap = SizedBox(height: GSpace.gap);

  @override
  Widget build(BuildContext context) {
    final shift = draft.shift;
    final periods = shift.periodNos;
    final errorCount = draft.errors.length;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        DaySelector(
          keyPrefix: 'timetable.day',
          selected: '$weekday',
          onSelect: (id) => onSelectDay(int.parse(id)),
          days: [for (final day in shift.weekdays) _chip(day, periods)],
        ),
        _gap,
        Row(
          children: [
            Expanded(
              child: WordSafeText(weekdayFull(weekday), style: GText.h3, maxLines: 1),
            ),
            if (shift.weekdays.length > 1 && periods.isNotEmpty)
              GLink(
                key: const Key('timetable.copyDay'),
                label: 'Kunni nusxalash',
                icon: GIcons.arrowBendUpRight,
                onPressed: draft.saving ? null : onCopyDay,
              ),
          ],
        ),
        if (errorCount > 0) ...[
          _gap,
          GNote(
            key: const Key('timetable.errors'),
            kind: GNoteKind.warn,
            text: '$errorCount${nbsp}ta darsda xato bor — qizil belgili kataklarni tuzating.',
          ),
        ],
        _gap,
        if (periods.isEmpty)
          const GNote(
            key: Key('timetable.noPeriods'),
            kind: GNoteKind.plain,
            text: "Smenada qo'ng'iroq jadvali yo'q — avval Maktab panelida qo'ng'iroqlarni kiriting.",
          )
        else
          GList(
            children: [for (final period in shift.lessonPeriods) _row(period)],
          ),
      ],
    );
  }

  DayChip _chip(int day, List<int> periods) {
    final count = lessonsOnDay(draft.grid, day, periods);
    final hasError = draft.errors.keys.any((key) => parseCellKey(key)?.weekday == day);
    final hasChange = draft.changed.any((key) => parseCellKey(key)?.weekday == day);
    final mark = hasError ? DayMark.error : (hasChange ? DayMark.changed : DayMark.none);
    final note = switch (mark) {
      DayMark.error => ', xato bor',
      DayMark.changed => ", o'zgargan",
      DayMark.none => '',
    };
    return (
      id: '$day',
      label: weekdayShort(day),
      caption: count == 0 ? '—' : '$count${nbsp}dars',
      semantic: '${weekdayFull(day)}, ${lessonCountText(count)}$note',
      mark: mark,
      muted: count == 0,
    );
  }

  Widget _row(BellPeriod period) {
    final key = cellKey(weekday, period.no);
    final cell = draft.grid[key];
    final error = draft.errors[key];
    final changed = draft.changed.contains(key);
    final String subtitle;
    if (error != null) {
      subtitle = cellErrorText(error);
    } else if (cell == null) {
      subtitle = changed ? "O'chirildi — saqlang" : "Dars qo'shish uchun bosing";
    } else {
      subtitle = cellSubtitle(teacher: draft.teacherNameAt(weekday, period.no), room: cell.room);
    }
    return TimetableRow(
      key: Key('timetable.cell.$weekday.${period.no}'),
      periodNo: period.no,
      start: period.start,
      end: period.end,
      title: cellTitle(cell),
      subtitle: subtitle,
      muted: cell == null,
      subtitleIsError: error != null,
      trailing: error != null
          ? GChip(key: Key('timetable.cell.$weekday.${period.no}.error'), label: 'Xato', kind: GChipKind.sos)
          : (changed
                ? GChip(
                    key: Key('timetable.cell.$weekday.${period.no}.changed'),
                    label: "O'zgardi",
                    kind: GChipKind.info,
                  )
                : null),
      onTap: draft.saving ? null : () => onEdit(weekday, period),
    );
  }
}
