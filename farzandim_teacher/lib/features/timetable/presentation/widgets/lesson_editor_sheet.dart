// Jadval katagini tahrirlash varag'i: fan (sinf fanlari tugmalari, «Barcha fanlar», erkin nom), o'qituvchi (shu fanni
// o'qitadiganlar boshida, bitta aniq nomzod — o'zi tanlanadi; «Boshqa…» — to'liq ro'yxat), xona va «Darsni o'chirish».
// Natija faqat qoralamaga tushadi — serverga «Saqlash» bilan ketadi.
//
// O'qituvchi qoidasi (panel bilan bir xil): fan o'zgarmagan va o'qituvchi qo'lda tanlanmagan bo'lsa — saqlangan qiymat
// qoladi (avtomatik o'qituvchi «qotirib» qo'yilmaydi); fan o'zgarsa — taklif qilingan (yoki avtomatik).

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/homework/presentation/pick_chip.dart';
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart' show ManageSheetHeader;
import 'package:farzandim_teacher/features/timetable/domain/class_timetable.dart';
import 'package:farzandim_teacher/features/timetable/domain/teacher_choices.dart';
import 'package:farzandim_teacher/features/timetable/domain/timetable_grid.dart';
import 'package:farzandim_teacher/features/timetable/domain/timetable_subjects.dart';
import 'package:farzandim_teacher/features/timetable/presentation/timetable_texts.dart';
import 'package:farzandim_teacher/features/timetable/presentation/widgets/teacher_picker_sheet.dart';
import 'package:flutter/material.dart';

/// Varaq natijasi: `null` — yopildi (o'zgarishsiz); `(value: null)` — dars o'chirildi.
typedef LessonEdit = ({CellValue? value});

/// Tahrir uchun kerakli hamma narsa.
typedef LessonEditorInput = ({
  int weekday,
  BellPeriod period,
  CellValue? current,
  LessonTeacher? resolved,
  List<ClassTeacher> classTeachers,
  List<SchoolTeacher> schoolTeachers,
  List<String> customSubjects,
  Grid draft,
});

Future<LessonEdit?> showLessonEditor(BuildContext context, LessonEditorInput input) =>
    showGSheet<LessonEdit>(context, builder: (_) => _LessonEditor(input: input));

/// Bir vaqtda ko'rinadigan o'qituvchi tugmalari (qolgani — «Boshqa…»).
const _quickTeachers = 4;

class _LessonEditor extends StatefulWidget {
  const _LessonEditor({required this.input});

  final LessonEditorInput input;

  @override
  State<_LessonEditor> createState() => _LessonEditorState();
}

class _LessonEditorState extends State<_LessonEditor> {
  late final CellValue _initial = widget.input.current ?? const CellValue();
  late final PickedTeacher _initialTeacher = _teacherOf(_initial, widget.input.resolved);
  late final _room = TextEditingController(text: _initial.room);
  final _freeText = TextEditingController();
  late String _subject = _initial.subject;
  late PickedTeacher _teacher = _initialTeacher;
  var _teacherPicked = false;
  var _allSubjects = false;
  String? _error;

  @override
  void dispose() {
    _room.dispose();
    _freeText.dispose();
    super.dispose();
  }

  static PickedTeacher _teacherOf(CellValue cell, LessonTeacher? resolved) {
    if (cell.teacherStaffId.isNotEmpty) {
      final name = cell.teacherName.isNotEmpty ? cell.teacherName : (resolved?.fullName ?? '');
      return (staffId: cell.teacherStaffId, fullName: name);
    }
    if (resolved != null) return (staffId: resolved.staffId, fullName: resolved.fullName);
    return (staffId: '', fullName: cell.teacherName);
  }

  TeacherChoices get _choices => teacherChoices(
    subject: _subject,
    classTeachers: widget.input.classTeachers,
    schoolTeachers: widget.input.schoolTeachers,
    draft: widget.input.draft,
    editingKey: cellKey(widget.input.weekday, widget.input.period.no),
  );

  bool get _keepsStoredTeacher => !_teacherPicked && sameSubject(_subject, _initial.subject);

  void _setSubject(String subject) {
    setState(() {
      _subject = subject;
      _error = null;
      if (_teacherPicked) return;
      if (sameSubject(subject, _initial.subject)) {
        _teacher = _initialTeacher;
        return;
      }
      final choices = _choices;
      final preselect = choices.preselect;
      _teacher = preselect == null ? automaticTeacher : (staffId: preselect, fullName: choices.nameOf(preselect) ?? '');
    });
  }

  void _pickSubject(String subject) {
    _freeText.clear();
    _setSubject(subject);
  }

  void _pickTeacher(PickedTeacher teacher) => setState(() {
    _teacher = teacher;
    _teacherPicked = true;
    _error = null;
  });

  Future<void> _moreTeachers() async {
    final picked = await showTeacherPicker(context, choices: _choices, selectedId: _teacher.staffId);
    if (picked != null && mounted) _pickTeacher(picked);
  }

  /// Erkin yozilgan lug'at fani kalitga aylanadi («matematika» → `math`).
  String _normalizedSubject() {
    final text = _subject.trim();
    final key = builtinSubjectOf(text);
    return key == null ? text : timetableTextOf(key);
  }

  void _done() {
    final subject = _normalizedSubject();
    final room = _room.text.trim();
    final stored = _keepsStoredTeacher;
    final value = CellValue(
      subject: subject,
      room: room,
      teacherName: stored ? _initial.teacherName : _teacher.fullName,
      teacherStaffId: stored ? _initial.teacherStaffId : _teacher.staffId,
    ).trimmed;
    if (subject.isEmpty && room.isEmpty) {
      Navigator.of(context).pop(widget.input.current == null ? null : (value: null));
      return;
    }
    final error = validateCell(value);
    if (error != null) {
      setState(() => _error = cellErrorText(error));
      return;
    }
    Navigator.of(context).pop((value: value));
  }

  @override
  Widget build(BuildContext context) {
    final input = widget.input;
    final period = input.period;
    final error = _error;
    return Column(
      key: const Key('lessonEditor'),
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ManageSheetHeader(
          title: '${weekdayFull(input.weekday)} · ${periodLabel(period.no)}',
          subtitle: timeRange(period.start, period.end),
        ),
        const SizedBox(height: 16),
        GSection(title: 'Fan', child: _subjects()),
        const SizedBox(height: 16),
        GSection(title: "O'qituvchi", child: _teachers()),
        const SizedBox(height: 16),
        GTextField(
          key: const Key('lessonEditor.room'),
          label: 'Xona',
          hint: 'Masalan: 204',
          controller: _room,
          maxLength: roomMaxLength,
          textInputAction: TextInputAction.done,
          onChanged: (_) => setState(() => _error = null),
        ),
        if (error != null) ...[
          const SizedBox(height: 12),
          GNote(key: const Key('lessonEditor.error'), kind: GNoteKind.warn, text: error),
        ],
        const SizedBox(height: 18),
        GButton(key: const Key('lessonEditor.done'), label: 'Tayyor', icon: GIcons.check, onPressed: _done),
        if (input.current != null) ...[
          const SizedBox(height: 10),
          GButton(
            key: const Key('lessonEditor.clear'),
            label: "Darsni o'chirish",
            icon: GIcons.trash,
            kind: GButtonKind.ghost,
            onPressed: () => Navigator.of(context).pop((value: null)),
          ),
        ],
      ],
    );
  }

  Widget _subjects() {
    final input = widget.input;
    final suggested = suggestedSubjects(
      classTeachers: input.classTeachers,
      draft: input.draft,
      current: _initial.subject,
    );
    final rest = _allSubjects
        ? distinctSubjects([
            ...timetableBuiltinSubjects.map(timetableTextOf),
            ...input.customSubjects,
          ]).where((subject) => !suggested.any((seen) => sameSubject(seen, subject))).toList()
        : const <String>[];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (suggested.isNotEmpty || rest.isNotEmpty) _chips([...suggested, ...rest]),
        if (suggested.isNotEmpty || rest.isNotEmpty) const SizedBox(height: 4),
        Align(
          alignment: Alignment.centerLeft,
          child: GLink(
            key: const Key('lessonEditor.allSubjects'),
            label: _allSubjects ? 'Kamroq fan' : 'Barcha fanlar',
            icon: GIcons.books,
            onPressed: () => setState(() => _allSubjects = !_allSubjects),
          ),
        ),
        const SizedBox(height: 4),
        GTextField(
          key: const Key('lessonEditor.subjectText'),
          label: "Ro'yxatda yo'q fan",
          hint: 'Fan nomini yozing',
          controller: _freeText,
          maxLength: subjectMaxLength,
          textCapitalization: TextCapitalization.sentences,
          onChanged: (text) => _setSubject(text.trim().isEmpty ? '' : text),
        ),
      ],
    );
  }

  Widget _chips(List<String> subjects) => LayoutBuilder(
    builder: (context, constraints) => Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final subject in subjects)
          ConstrainedBox(
            constraints: BoxConstraints(maxWidth: constraints.maxWidth),
            child: PickChip(
              key: Key('lessonEditor.subject.$subject'),
              label: timetableSubjectLabel(subject),
              selected: sameSubject(subject, _subject),
              onTap: () => _pickSubject(subject),
            ),
          ),
      ],
    ),
  );

  Widget _teachers() {
    final choices = _choices;
    final selected = _teacher;
    final quick = choices.suggested.take(_quickTeachers).toList();
    final showsSelected = selected.staffId.isNotEmpty && !quick.any((option) => option.staffId == selected.staffId);
    final named = selected.staffId.isEmpty && selected.fullName.isNotEmpty;
    final hasMore = choices.all.length > quick.length;
    final note = _teacherNote(selected);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        LayoutBuilder(
          builder: (context, constraints) {
            Widget fit(Widget chip) => ConstrainedBox(
              constraints: BoxConstraints(maxWidth: constraints.maxWidth),
              child: chip,
            );
            return Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                if (showsSelected)
                  fit(
                    PickChip(
                      key: Key('lessonEditor.teacher.${selected.staffId}'),
                      label: selected.fullName.isEmpty ? "Tanlangan o'qituvchi" : selected.fullName,
                      selected: true,
                      onTap: () => _pickTeacher(selected),
                    ),
                  ),
                if (named)
                  fit(
                    PickChip(
                      key: const Key('lessonEditor.teacher.named'),
                      label: selected.fullName,
                      selected: true,
                      onTap: () => _pickTeacher(selected),
                    ),
                  ),
                for (final option in quick)
                  fit(
                    PickChip(
                      key: Key('lessonEditor.teacher.${option.staffId}'),
                      label: option.fullName,
                      selected: option.staffId == selected.staffId,
                      onTap: () => _pickTeacher((staffId: option.staffId, fullName: option.fullName)),
                    ),
                  ),
                fit(
                  PickChip(
                    key: const Key('lessonEditor.teacher.auto'),
                    label: 'Avtomatik',
                    selected: selected.staffId.isEmpty && selected.fullName.isEmpty,
                    onTap: () => _pickTeacher(automaticTeacher),
                  ),
                ),
              ],
            );
          },
        ),
        if (hasMore) ...[
          const SizedBox(height: 4),
          Align(
            alignment: Alignment.centerLeft,
            child: GLink(
              key: const Key('lessonEditor.teacher.more'),
              label: "Boshqa o'qituvchi…",
              icon: GIcons.magnifyingGlass,
              onPressed: _moreTeachers,
            ),
          ),
        ],
        if (note != null) ...[
          const SizedBox(height: 6),
          Text(note, key: const Key('lessonEditor.teacher.note'), style: GText.caption),
        ],
      ],
    );
  }

  String? _teacherNote(PickedTeacher selected) {
    final resolved = widget.input.resolved;
    if (_keepsStoredTeacher && _initial.teacherStaffId.isEmpty && resolved != null && !resolved.pinned) {
      return 'Dars yuklamasidan avtomatik aniqlangan.';
    }
    if (selected.staffId.isEmpty && selected.fullName.isEmpty) {
      return "Avtomatik: o'qituvchi sinfning dars yuklamasidan aniqlanadi.";
    }
    return null;
  }
}
