// «O'rinbosar tayinlash» varag'i: sana (bugundan 60 kungacha, faqat smena kunlari), shu kuni sinfda bor dars (saqlangan
// jadval bo'yicha; o'rinbosari bor dars — tanlanmaydi) va o'rinbosar xodim (qidiruv bilan). Bayram kunini server
// rad etadi — xabar shu varaqda ko'rinadi.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/homework/presentation/pick_chip.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show dot;
import 'package:farzandim_teacher/features/leader/presentation/manage_texts.dart' show dayMonthText;
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart' show ManageSheetHeader;
import 'package:farzandim_teacher/features/timetable/data/timetable_repository.dart';
import 'package:farzandim_teacher/features/timetable/domain/class_timetable.dart';
import 'package:farzandim_teacher/features/timetable/domain/school_dates.dart';
import 'package:farzandim_teacher/features/timetable/domain/substitution.dart';
import 'package:farzandim_teacher/features/timetable/domain/timetable_subjects.dart';
import 'package:farzandim_teacher/features/timetable/presentation/timetable_texts.dart';
import 'package:farzandim_teacher/features/timetable/presentation/widgets/teacher_picker_sheet.dart' show NameOptionRow;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Bir martada ko'rsatiladigan sanalar (taxminan ikki o'quv haftasi) va xodimlar.
const _daysStep = 12;
const _staffShown = 8;

/// Bugundan [substitutionDaysAhead] kungacha smenaning o'quv kunlari.
List<String> substitutionDates({required String today, required List<int> weekdays}) => [
  for (var offset = 0; offset <= substitutionDaysAhead; offset++)
    if (weekdays.contains(isoWeekdayOf(addDays(today, offset)))) addDays(today, offset),
];

/// Tayinlangan o'rinbosar; `null` — yopildi.
Future<Substitution?> showSubstitutionAddSheet(
  BuildContext context, {
  required ClassTimetable timetable,
  required SubstitutionBoard board,
  required String today,
}) => showGSheet<Substitution>(
  context,
  builder: (_) => _SubstitutionAddSheet(timetable: timetable, board: board, today: today),
);

class _SubstitutionAddSheet extends ConsumerStatefulWidget {
  const _SubstitutionAddSheet({required this.timetable, required this.board, required this.today});

  final ClassTimetable timetable;
  final SubstitutionBoard board;
  final String today;

  @override
  ConsumerState<_SubstitutionAddSheet> createState() => _SubstitutionAddSheetState();
}

class _SubstitutionAddSheetState extends ConsumerState<_SubstitutionAddSheet> {
  final _query = TextEditingController();
  late final List<String> _dates = substitutionDates(today: widget.today, weekdays: widget.timetable.shift.weekdays);
  late String? _date = _dates.firstOrNull;
  int _daysShown = _daysStep;
  int? _periodNo;
  String? _staffId;
  var _sending = false;
  String? _error;

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  bool get _ready => _date != null && _periodNo != null && _staffId != null && !_sending;

  Future<void> _submit() async {
    final date = _date;
    final periodNo = _periodNo;
    final staffId = _staffId;
    if (date == null || periodNo == null || staffId == null) return;
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      final created = await ref
          .read(timetableRepositoryProvider)
          .addSubstitution(classId: widget.timetable.classId, date: date, periodNo: periodNo, staffId: staffId);
      if (mounted) Navigator.of(context).pop(created);
    } on ApiFailure catch (failure) {
      if (!mounted) return;
      setState(() {
        _sending = false;
        _error = substitutionFailureText(failure);
      });
    }
  }

  String _dateLabel(String date) {
    final diff = daysBetween(widget.today, date);
    if (diff == 0) return 'Bugun';
    if (diff == 1) return 'Ertaga';
    return '${weekdayShort(isoWeekdayOf(date))}$dot${dayMonthText(date, now: parseDayKey(widget.today))}';
  }

  @override
  Widget build(BuildContext context) {
    final error = _error;
    return Column(
      key: const Key('subsAdd'),
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const ManageSheetHeader(
          title: "O'rinbosar tayinlash",
          subtitle: "Ustoz yo'q kuni darsni boshqa xodim o'tadi",
        ),
        const SizedBox(height: 16),
        GSection(title: 'Sana', child: _datePicker()),
        const SizedBox(height: 16),
        GSection(title: 'Dars', child: _lessons()),
        const SizedBox(height: 16),
        GSection(title: "O'rinbosar", child: _staff()),
        if (error != null) ...[
          const SizedBox(height: 12),
          GNote(key: const Key('subsAdd.error'), kind: GNoteKind.warn, text: error),
        ],
        const SizedBox(height: 18),
        GButton(
          key: const Key('subsAdd.submit'),
          label: 'Tayinlash',
          icon: GIcons.userSwitch,
          loading: _sending,
          onPressed: _ready ? _submit : null,
        ),
      ],
    );
  }

  Widget _datePicker() {
    if (_dates.isEmpty) {
      return const GNote(kind: GNoteKind.plain, text: "Yaqin kunlarda o'quv kuni yo'q.");
    }
    final shown = _dates.take(_daysShown).toList();
    final selected = _date;
    if (selected != null && !shown.contains(selected)) shown.add(selected);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        LayoutBuilder(
          builder: (context, constraints) => Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final date in shown)
                ConstrainedBox(
                  constraints: BoxConstraints(maxWidth: constraints.maxWidth),
                  child: PickChip(
                    key: Key('subsAdd.date.$date'),
                    label: _dateLabel(date),
                    selected: date == selected,
                    onTap: () => setState(() {
                      _date = date;
                      _periodNo = null;
                      _error = null;
                    }),
                  ),
                ),
            ],
          ),
        ),
        if (_dates.length > _daysShown) ...[
          const SizedBox(height: 4),
          Align(
            alignment: Alignment.centerLeft,
            child: GLink(
              key: const Key('subsAdd.moreDates'),
              label: 'Keyingi kunlar',
              icon: GIcons.calendarDots,
              onPressed: () => setState(() => _daysShown += _daysStep),
            ),
          ),
        ],
      ],
    );
  }

  Widget _lessons() {
    final date = _date;
    if (date == null) return const SizedBox.shrink();
    final weekday = isoWeekdayOf(date);
    final shift = widget.timetable.shift;
    final taken = widget.board.takenPeriods(date);
    final lessons = [
      for (final no in shift.periodNos) ?widget.timetable.lessonAt(weekday, no),
    ];
    if (lessons.isEmpty) {
      return const GNote(
        key: Key('subsAdd.noLessons'),
        kind: GNoteKind.plain,
        text: "Bu kuni sinf jadvalida dars yo'q — boshqa sanani tanlang.",
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final lesson in lessons) ...[
          GOption(
            key: Key('subsAdd.period.${lesson.periodNo}'),
            label: '${periodLabel(lesson.periodNo)}$dot${timetableSubjectLabel(lesson.subject)}',
            subtitle: taken.contains(lesson.periodNo)
                ? "O'rinbosar allaqachon tayinlangan"
                : _lessonNote(lesson, shift),
            selected: lesson.periodNo == _periodNo,
            onTap: taken.contains(lesson.periodNo)
                ? null
                : () => setState(() {
                    _periodNo = lesson.periodNo;
                    _error = null;
                  }),
          ),
          const SizedBox(height: 8),
        ],
      ],
    );
  }

  String _lessonNote(SavedLesson lesson, ShiftInfo shift) {
    final period = shift.period(lesson.periodNo);
    final time = period == null ? '' : timeRange(period.start, period.end);
    final teacher = lesson.teacher?.fullName ?? lesson.teacherName ?? '';
    return [time, teacher].where((part) => part.isNotEmpty).join(dot);
  }

  Widget _staff() {
    final query = _query.text.trim().toLowerCase();
    final all = widget.board.staff;
    final found = query.isEmpty ? all : all.where((item) => item.fullName.toLowerCase().contains(query)).toList();
    final shown = found.take(_staffShown).toList();
    final selected = _staffId;
    final picked = all.where((item) => item.staffId == selected).firstOrNull;
    if (picked != null && !shown.contains(picked)) shown.insert(0, picked);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (all.length > _staffShown) ...[
          GTextField(
            key: const Key('subsAdd.search'),
            label: 'Xodimni qidirish',
            hint: 'Ism yoki familiya',
            controller: _query,
            textInputAction: TextInputAction.search,
            onChanged: (_) => setState(() {}),
          ),
          const SizedBox(height: 10),
        ],
        if (all.isEmpty)
          const GNote(kind: GNoteKind.plain, text: "O'rinbosar bo'la oladigan xodim topilmadi.")
        else if (shown.isEmpty)
          const GNote(key: Key('subsAdd.noStaff'), kind: GNoteKind.plain, text: 'Hech kim topilmadi.'),
        if (shown.isNotEmpty)
          GList(
            children: [
              for (final item in shown)
                NameOptionRow(
                  key: Key('subsAdd.staff.${item.staffId}'),
                  name: item.fullName,
                  selected: item.staffId == selected,
                  onTap: () => setState(() {
                    _staffId = item.staffId;
                    _error = null;
                  }),
                ),
            ],
          ),
        if (found.length > shown.length) const SizedBox(height: 8),
        if (found.length > shown.length)
          Text(
            'Yana ${found.length - shown.length} kishi — ismini yozib qidiring.',
            key: const Key('subsAdd.moreStaff'),
            style: GText.caption,
          ),
      ],
    );
  }
}
