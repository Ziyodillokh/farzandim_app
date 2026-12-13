// Rahbar «Dars jadvali» — bitta sinf (`timetable.manage`): «Jadval» (haftalik qoralama, «N ta o'zgarish · Saqlash /
// Bekor qilish») va «O'rinbosarlar». Saqlanmagan o'zgarish bilan chiqishda — tasdiq.

import 'dart:async';

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/attendance_providers.dart';
import 'package:farzandim_teacher/features/attendance/common/tashkent_time.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart'
    show showClassMessage, usesLargeText;
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show leaderStateChildren;
import 'package:farzandim_teacher/features/timetable/application/timetable_draft_controller.dart';
import 'package:farzandim_teacher/features/timetable/data/timetable_repository.dart';
import 'package:farzandim_teacher/features/timetable/domain/class_timetable.dart';
import 'package:farzandim_teacher/features/timetable/domain/school_dates.dart';
import 'package:farzandim_teacher/features/timetable/domain/substitution.dart';
import 'package:farzandim_teacher/features/timetable/domain/timetable_grid.dart';
import 'package:farzandim_teacher/features/timetable/presentation/timetable_texts.dart';
import 'package:farzandim_teacher/features/timetable/presentation/widgets/copy_day_sheet.dart';
import 'package:farzandim_teacher/features/timetable/presentation/widgets/lesson_editor_sheet.dart';
import 'package:farzandim_teacher/features/timetable/presentation/widgets/substitution_add_sheet.dart';
import 'package:farzandim_teacher/features/timetable/presentation/widgets/substitutions_view.dart';
import 'package:farzandim_teacher/features/timetable/presentation/widgets/timetable_confirm_sheet.dart';
import 'package:farzandim_teacher/features/timetable/presentation/widgets/week_editor.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

enum ClassTimetableTab { week, substitutions }

class ClassTimetablePage extends ConsumerStatefulWidget {
  const ClassTimetablePage({required this.classId, super.key, this.className});

  final String classId;

  /// Sinflar ro'yxatidan kelgan nom (sarlavha darhol ko'rinsin).
  final String? className;

  @override
  ConsumerState<ClassTimetablePage> createState() => _ClassTimetablePageState();
}

class _ClassTimetablePageState extends ConsumerState<ClassTimetablePage> {
  ClassTimetableTab _tab = ClassTimetableTab.week;
  int? _weekday;

  /// GScreen ichidagi element — xabar dock ustida chiqishi uchun uning balandligi shu yerdan olinadi.
  final GlobalKey _tabsKey = GlobalKey(debugLabel: 'timetable.tabs');

  AutoDisposeFamilyAsyncNotifierProvider<TimetableDraftController, TimetableDraft, String> get _draft =>
      timetableDraftProvider(widget.classId);

  String get _today => tashkentDayKey(ref.read(attendanceClockProvider)());

  /// Tanlangan kun; birinchi ochilishda — bugun (smena kuni bo'lsa), aks holda smenaning birinchi kuni.
  int _dayOf(ShiftInfo shift) {
    final chosen = _weekday;
    if (chosen != null && shift.weekdays.contains(chosen)) return chosen;
    final today = isoWeekdayOf(_today);
    return shift.weekdays.contains(today) ? today : shift.weekdays.first;
  }

  /// Yangilash xatosi ko'rinadi: eski ma'lumot «yangi» deb o'ylanmasin.
  Future<void> _refresh() async {
    final messenger = ScaffoldMessenger.of(context);
    if (_tab == ClassTimetableTab.substitutions) {
      ref.invalidate(substitutionsProvider(widget.classId));
      try {
        await ref.read(substitutionsProvider(widget.classId).future);
      } on ApiFailure catch (failure) {
        if (mounted) _message(messenger, substitutionFailureText(failure));
      }
      return;
    }
    final failure = await ref.read(_draft.notifier).reload();
    if (failure != null && mounted) _message(messenger, timetableFailureText(failure));
  }

  Future<void> _retry() async {
    ref.invalidate(_draft);
    try {
      await ref.read(_draft.future);
    } on ApiFailure {
      return;
    }
  }

  /// Qisqa xabar — dock tugmalarini yopmasin (ular ustida chiqadi).
  void _message(ScaffoldMessengerState messenger, String text, {bool overDock = true}) {
    final inset = overDock ? _tabsKey.currentContext?.getInheritedWidgetOfExactType<GScrollInset>()?.bottom : null;
    showClassMessage(messenger, text, bottomInset: inset ?? 0);
  }

  void _close() => context.canPop() ? context.pop() : context.go(AppRoutes.leaderTimetable);

  Future<void> _leave() async {
    final draft = ref.read(_draft).valueOrNull;
    if (draft != null && draft.saving) {
      // Saqlash ketmoqda: «Saqlamasdan chiqish» yolg'on bo'lardi (server baribir saqlaydi) — natijani kutamiz.
      _message(ScaffoldMessenger.of(context), 'Jadval saqlanmoqda — biroz kuting.');
      return;
    }
    if (draft != null && draft.dirty) {
      final leave = await showTimetableConfirm(
        context,
        keyName: 'timetable.leave',
        title: "Saqlanmagan o'zgarishlar bor",
        text: '${changesText(draft.changed.length)} saqlanmaydi. Chiqib ketasizmi?',
        confirmLabel: 'Saqlamasdan chiqish',
        cancelLabel: 'Qolish',
        icon: GIcons.signOut,
      );
      if (!leave || !mounted) return;
      ref.read(_draft.notifier).discard();
    }
    if (mounted) _close();
  }

  Future<void> _discard(TimetableDraft draft) async {
    final confirmed = await showTimetableConfirm(
      context,
      keyName: 'timetable.discard',
      title: "O'zgarishlar bekor qilinsinmi?",
      text: "${changesText(draft.changed.length)} o'chadi, jadval saqlangan holatiga qaytadi.",
      confirmLabel: "Ha, o'zgarishlarni o'chirish",
      cancelLabel: 'Qolish',
      icon: GIcons.arrowCounterClockwise,
    );
    if (confirmed && mounted) ref.read(_draft.notifier).discard();
  }

  Future<void> _save() async {
    final messenger = ScaffoldMessenger.of(context);
    final outcome = await ref.read(_draft.notifier).save();
    if (!mounted) return;
    switch (outcome) {
      case SaveDone(:final sync):
        _message(messenger, saveDoneText(sync), overDock: false);
      case SaveInvalid(:final firstKey, :final unmapped):
        final weekday = firstKey == null ? null : parseCellKey(firstKey)?.weekday;
        if (weekday != null) setState(() => _weekday = weekday);
        _message(
          messenger,
          firstKey == null && unmapped
              ? "Jadvalni saqlab bo'lmadi — ma'lumotlarni tekshirib, qayta urining."
              : "Ba'zi darslarda xato bor — belgilangan kataklarni tuzating.",
        );
      case SaveFailed(:final failure):
        _message(messenger, timetableFailureText(failure));
      case SaveSkipped():
        break;
    }
  }

  Future<void> _edit(TimetableDraft draft, int weekday, BellPeriod period) async {
    final edit = await showLessonEditor(context, (
      weekday: weekday,
      period: period,
      current: draft.grid[cellKey(weekday, period.no)],
      resolved: draft.resolvedTeacherAt(weekday, period.no),
      classTeachers: draft.saved.teachers,
      schoolTeachers: ref.read(schoolTeachersProvider).valueOrNull ?? const [],
      customSubjects: [
        for (final subject in ref.read(customSubjectsProvider).valueOrNull ?? const <CustomSubject>[]) subject.name,
      ],
      draft: draft.grid,
    ));
    if (edit == null || !mounted) return;
    ref.read(_draft.notifier).editCell(weekday, period.no, edit.value);
  }

  /// Nusxa faqat qoralamada: kun maqsadga o'tadi, o'zgargan kataklar va «N ta o'zgarish» o'zi ko'rsatadi.
  Future<void> _copyDay(TimetableDraft draft, int from) async {
    final target = await showCopyDaySheet(
      context,
      from: from,
      weekdays: draft.shift.weekdays,
      periodNos: draft.shift.periodNos,
      grid: draft.grid,
    );
    if (target == null || !mounted) return;
    ref.read(_draft.notifier).copyDayTo(from: from, to: target);
    setState(() => _weekday = target);
  }

  Future<void> _addSubstitution(TimetableDraft draft) async {
    final messenger = ScaffoldMessenger.of(context);
    final SubstitutionBoard board;
    try {
      board = await ref.read(substitutionsProvider(widget.classId).future);
    } on ApiFailure catch (failure) {
      _message(messenger, substitutionFailureText(failure));
      return;
    }
    if (!mounted) return;
    final created = await showSubstitutionAddSheet(context, timetable: draft.saved, board: board, today: _today);
    if (created == null || !mounted) return;
    ref.invalidate(substitutionsProvider(widget.classId));
    _message(messenger, "O'rinbosar tayinlandi: ${created.staffName}");
  }

  @override
  Widget build(BuildContext context) {
    // Tahrir varag'i darhol ochilsin: o'qituvchilar va maktab fanlari oldindan yuklanadi.
    ref
      ..watch(schoolTeachersProvider)
      ..watch(customSubjectsProvider);
    final value = ref.watch(_draft);
    final draft = value.valueOrNull;
    final dirty = draft?.dirty ?? false;
    final name = widget.className;
    final shiftName = draft?.shift.name ?? '';
    return PopScope(
      canPop: !dirty,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) unawaited(_leave());
      },
      child: Scaffold(
        backgroundColor: GColors.bg,
        body: GScreen(
          key: const Key('timetable'),
          onRefresh: _refresh,
          top: GTopBar(
            title: name == null || name.isEmpty ? 'Dars jadvali' : '$name sinf',
            subtitle: shiftName.isEmpty ? 'Dars jadvali' : 'Dars jadvali · $shiftName',
            leading: GTopBar.back(label: 'Orqaga', onPressed: _leave),
          ),
          dock: _dock(draft),
          children: [
            GSegmented<ClassTimetableTab>(
              key: _tabsKey,
              options: ClassTimetableTab.values,
              selected: _tab,
              onChanged: (tab) => setState(() => _tab = tab),
              labelOf: (tab) => switch (tab) {
                ClassTimetableTab.week => 'Jadval',
                ClassTimetableTab.substitutions => "O'rinbosarlar",
              },
            ),
            if (_tab == ClassTimetableTab.week)
              ...leaderStateChildren(
                value: value,
                keyPrefix: 'timetable',
                onRetry: _retry,
                content: (draft) => [
                  WeekEditor(
                    draft: draft,
                    weekday: _dayOf(draft.shift),
                    onSelectDay: (weekday) => setState(() => _weekday = weekday),
                    onEdit: (weekday, period) => _edit(draft, weekday, period),
                    onCopyDay: () => _copyDay(draft, _dayOf(draft.shift)),
                  ),
                ],
              )
            else
              SubstitutionsView(classId: widget.classId, today: _today, draftDirty: dirty),
          ],
        ),
      ),
    );
  }

  Widget? _dock(TimetableDraft? draft) {
    if (draft == null) return null;
    if (_tab == ClassTimetableTab.substitutions) {
      return GButton(
        key: const Key('subs.add'),
        label: "O'rinbosar tayinlash",
        icon: GIcons.userSwitch,
        onPressed: () => _addSubstitution(draft),
      );
    }
    if (!draft.dirty && !draft.saving) return null;
    final cancel = GButton(
      key: const Key('timetable.discard'),
      label: 'Bekor qilish',
      kind: GButtonKind.ghost,
      onPressed: draft.saving ? null : () => _discard(draft),
    );
    final save = GButton(
      key: const Key('timetable.save'),
      label: 'Saqlash',
      icon: GIcons.check,
      loading: draft.saving,
      onPressed: draft.saving ? null : _save,
    );
    return Column(
      key: const Key('timetable.saveBar'),
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          draft.saving ? 'Saqlanmoqda…' : changesText(draft.changed.length),
          key: const Key('timetable.changes'),
          textAlign: TextAlign.center,
          style: GText.label,
        ),
        const SizedBox(height: 10),
        if (usesLargeText(context)) ...[
          save,
          const SizedBox(height: 10),
          cancel,
        ] else
          GDockRow(children: [cancel, save]),
      ],
    );
  }
}
