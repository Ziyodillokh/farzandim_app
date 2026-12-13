// «Haftalik jadval» (har qanday xodim): `GET /school/me/week` — hafta kunlari (bugun oldindan tanlangan), har kunning
// darslari (vaqt, sinf, fan, xona), o'rinbosarlik darslari belgili, bayram kuni — izoh. Oldingi / keyingi hafta.
// Bugungi darsni bosish — «Dars varag'i».

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart' show WordSafeText;
import 'package:farzandim_teacher/features/home/data/today_repository.dart' show LessonState, TodayLesson;
import 'package:farzandim_teacher/features/home/lesson_sheet.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show dot, nbsp;
import 'package:farzandim_teacher/features/leader/presentation/manage_texts.dart' show dayMonthText;
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show leaderStateChildren;
import 'package:farzandim_teacher/features/timetable/data/timetable_repository.dart';
import 'package:farzandim_teacher/features/timetable/domain/my_week.dart';
import 'package:farzandim_teacher/features/timetable/domain/school_dates.dart';
import 'package:farzandim_teacher/features/timetable/domain/timetable_subjects.dart';
import 'package:farzandim_teacher/features/timetable/presentation/timetable_texts.dart';
import 'package:farzandim_teacher/features/timetable/presentation/widgets/day_selector.dart';
import 'package:farzandim_teacher/features/timetable/presentation/widgets/timetable_row.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

const _sunday = 7;

/// `HH:MM` → daqiqa; buzuq — `null`.
int? _minutesOf(String hhmm) {
  final parts = hhmm.split(':');
  if (parts.length != 2) return null;
  final hours = int.tryParse(parts[0]);
  final minutes = int.tryParse(parts[1]);
  return hours == null || minutes == null ? null : hours * 60 + minutes;
}

/// Bugungi darsning holati (Toshkent soati bo'yicha): o'tdi, hozir, keyingi yoki keyinroq.
LessonState lessonStateAt(WeekLesson lesson, List<WeekLesson> lessons, DateTime now) {
  final wall = tashkentWallClock(now);
  final current = wall.hour * 60 + wall.minute;
  final start = _minutesOf(lesson.start);
  final end = _minutesOf(lesson.end);
  if (start == null || end == null) return LessonState.later;
  if (current >= end) return LessonState.done;
  if (current >= start) return LessonState.now;
  final next = lessons.where((item) => (_minutesOf(item.start) ?? -1) > current).firstOrNull;
  return identical(next, lesson) ? LessonState.next : LessonState.later;
}

class MyWeekPage extends ConsumerStatefulWidget {
  const MyWeekPage({super.key});

  @override
  ConsumerState<MyWeekPage> createState() => _MyWeekPageState();
}

class _MyWeekPageState extends ConsumerState<MyWeekPage> {
  late final String _today = tashkentDayKey(ref.read(attendanceClockProvider)());
  late String _date = _today;

  String get _weekStart => weekStartOf(_date);

  void _shiftWeek(int weeks) => setState(() => _date = addDays(_date, weeks * 7));

  Future<void> _refresh() async {
    ref.invalidate(myWeekProvider(_weekStart));
    try {
      await ref.read(myWeekProvider(_weekStart).future);
    } on ApiFailure {
      return;
    }
  }

  @override
  Widget build(BuildContext context) {
    final weekStart = _weekStart;
    final isThisWeek = weekStart == weekStartOf(_today);
    return Scaffold(
      backgroundColor: GColors.bg,
      body: GScreen(
        key: const Key('myWeek'),
        onRefresh: _refresh,
        top: GTopBar(
          title: 'Haftalik jadval',
          subtitle: weekRangeText(weekStart, addDays(weekStart, 5), today: _today),
          leading: GTopBar.back(
            label: 'Orqaga',
            onPressed: () => context.canPop() ? context.pop() : context.go(AppRoutes.today),
          ),
        ),
        children: [
          _WeekNav(
            isThisWeek: isThisWeek,
            onPrevious: () => _shiftWeek(-1),
            onNext: () => _shiftWeek(1),
            onToday: () => setState(() => _date = _today),
          ),
          ...leaderStateChildren(
            value: ref.watch(myWeekProvider(weekStart)),
            keyPrefix: 'myWeek',
            onRetry: _refresh,
            content: _content,
          ),
        ],
      ),
    );
  }

  List<Widget> _content(MyWeek week) {
    // Yakshanba — faqat darsi bo'lsa.
    final days = week.days.where((day) => day.weekday != _sunday || day.lessons.isNotEmpty).toList();
    if (days.isEmpty) {
      return const [GNote(key: Key('myWeek.empty'), kind: GNoteKind.plain, text: "Bu haftada darsingiz yo'q.")];
    }
    final selected = days.where((day) => day.date == _date).firstOrNull ?? days.first;
    return [
      DaySelector(
        keyPrefix: 'myWeek.day',
        selected: selected.date,
        onSelect: (date) => setState(() => _date = date),
        days: [for (final day in days) _chip(day)],
      ),
      WordSafeText(dayTitle(selected.date, today: _today), style: GText.h3, maxLines: 2),
      ..._dayBody(selected),
    ];
  }

  DayChip _chip(WeekDay day) {
    final status = day.holiday != null ? 'bayram' : lessonCountText(day.lessons.length).toLowerCase();
    return (
      id: day.date,
      label: weekdayShort(day.weekday),
      caption: '${parseDayKey(day.date)?.day ?? ''}',
      semantic: '${weekdayFull(day.weekday)}, ${dayMonthText(day.date, now: parseDayKey(_today))}, $status',
      mark: DayMark.none,
      muted: day.holiday != null || day.lessons.isEmpty,
    );
  }

  List<Widget> _dayBody(WeekDay day) {
    final holiday = day.holiday;
    if (holiday != null) {
      return [
        GNote(
          key: Key('myWeek.holiday.${day.date}'),
          kind: GNoteKind.ok,
          icon: GIcons.sun,
          text: "Bayram: $holiday — dars yo'q.",
        ),
      ];
    }
    if (day.lessons.isEmpty) {
      return [GNote(key: Key('myWeek.free.${day.date}'), kind: GNoteKind.plain, text: "Bu kuni darsingiz yo'q.")];
    }
    final isToday = day.date == _today;
    final now = ref.watch(attendanceClockProvider)();
    return [
      GList(
        children: [
          for (final lesson in day.lessons)
            _lessonRow(day, lesson, isToday ? lessonStateAt(lesson, day.lessons, now) : null),
        ],
      ),
    ];
  }

  Widget _lessonRow(WeekDay day, WeekLesson lesson, LessonState? state) {
    final room = lesson.room;
    final chip = lesson.substitute
        ? GChip(key: Key('myWeek.sub.${day.date}.${lesson.periodNo}'), label: "O'rinbosar", kind: GChipKind.warn)
        : switch (state) {
            LessonState.now => const GChip(label: 'Hozir', kind: GChipKind.ok),
            LessonState.next => const GChip(label: 'Keyingi', kind: GChipKind.info),
            _ => null,
          };
    return TimetableRow(
      key: Key('myWeek.lesson.${day.date}.${lesson.periodNo}'),
      periodNo: lesson.periodNo,
      start: lesson.start,
      end: lesson.end,
      title: '${lesson.className}$dot${timetableSubjectLabel(lesson.subject)}',
      subtitle: [
        if (room != null && room.isNotEmpty) '$room${nbsp}xona' else "Xona ko'rsatilmagan",
        if (lesson.substitute) "boshqa ustoz o'rniga",
      ].join(dot),
      trailing: chip,
      onTap: state == null
          ? null
          : () => showLessonSheet(
              context,
              TodayLesson(
                classId: lesson.classId,
                className: lesson.className,
                subject: lesson.subject,
                periodNo: lesson.periodNo,
                start: lesson.start,
                end: lesson.end,
                state: state,
                room: lesson.room,
                substitute: lesson.substitute,
              ),
            ),
    );
  }
}

/// Hafta almashtirish: ‹ oldingi · keyingi › va boshqa haftada — «Bu hafta».
class _WeekNav extends StatelessWidget {
  const _WeekNav({required this.isThisWeek, required this.onPrevious, required this.onNext, required this.onToday});

  final bool isThisWeek;
  final VoidCallback onPrevious;
  final VoidCallback onNext;
  final VoidCallback onToday;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      GIconButton(key: const Key('myWeek.prev'), icon: GIcons.caretLeft, label: 'Oldingi hafta', onPressed: onPrevious),
      Expanded(
        child: Center(
          child: isThisWeek
              ? Text('Bu hafta', key: const Key('myWeek.current'), style: GText.label)
              : GLink(key: const Key('myWeek.today'), label: 'Bu haftaga qaytish', onPressed: onToday),
        ),
      ),
      GIconButton(key: const Key('myWeek.next'), icon: GIcons.caretRight, label: 'Keyingi hafta', onPressed: onNext),
    ],
  );
}
