// Yangi yozma uy ishi (TZ U20–U21, dizayn E13): sinf(lar), fan, sarlavha, topshiriq matni va muddat. Sinf va fan —
// `GET /me/teaching` dan (server tekshiruvi bilan bir xil); 1–4-sinf maktab yoqmagan bo'lsa ro'yxatda yo'q, server
// baribir 403 `PRIMARY_HOMEWORK_OFF` qaytarsa — xabar va yuklama yangilanadi. «Keyingi dars» — muddatni server
// jadvaldan qo'yadi.

import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/core/errors/failure_text.dart';
import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/homework/application/homework_actions.dart';
import 'package:farzandim_teacher/features/homework/data/homework_repository.dart';
import 'package:farzandim_teacher/features/homework/domain/assignment.dart';
import 'package:farzandim_teacher/features/homework/domain/teaching_load.dart';
import 'package:farzandim_teacher/features/homework/presentation/homework_texts.dart';
import 'package:farzandim_teacher/features/homework/presentation/pick_chip.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Server cheklovlari (`school-learning.schemas.ts`): sarlavha 120, izoh 300.
const _titleMax = 120;
const _noteMax = 300;

/// «Boshqa sana» varag'ida ko'rsatiladigan o'quv kunlari soni (yakshanbasiz).
const _pickableDays = 12;

enum _Due { nextLesson, tomorrow, other }

class NewHomeworkPage extends ConsumerStatefulWidget {
  /// [initialClassId] va [lessonSubject] — «Dars varag'i» dan (E07): o'sha sinf tanlangan, fan jadvaldagi matnga
  /// aniq mos kelsa — u ham. Sinf yuklamada bo'lmasa — forma bo'sh ochiladi.
  const NewHomeworkPage({super.key, this.initialClassId, this.lessonSubject});

  final String? initialClassId;
  final String? lessonSubject;

  @override
  ConsumerState<NewHomeworkPage> createState() => _NewHomeworkPageState();
}

class _NewHomeworkPageState extends ConsumerState<NewHomeworkPage> {
  final _title = TextEditingController();
  final _note = TextEditingController();
  final Set<String> _classIds = {};
  String? _subject;
  _Due _due = _Due.nextLesson;
  DateTime? _otherDay;
  bool _saving = false;
  String? _error;
  bool _preselected = false;

  @override
  void initState() {
    super.initState();
    _title.addListener(_changed);
  }

  @override
  void dispose() {
    _title.dispose();
    _note.dispose();
    super.dispose();
  }

  void _changed() => setState(() {});

  static DateTime _today() => dayOf(DateTime.now());

  /// Kalendar bo'yicha [days] kun keyin (`Duration` emas — soat mintaqasi o'tishlarida kun siljimasin).
  static DateTime _plusDays(DateTime day, int days) => DateTime(day.year, day.month, day.day + days);

  DateTime? get _dueDate => switch (_due) {
    _Due.nextLesson => null,
    _Due.tomorrow => _plusDays(_today(), 1),
    _Due.other => _otherDay,
  };

  /// Yuklama birinchi kelganda bir marta: darsdan ochilgan bo'lsa — sinf va (aniq mos kelsa) fan. Keyin o'qituvchi
  /// tanlovi o'zgarmaydi (yuklama yangilansa ham).
  void _preselect(TeachingLoad load) {
    if (_preselected) return;
    _preselected = true;
    final item = load.assignable.where((c) => c.classId == widget.initialClassId).firstOrNull;
    if (item == null) return;
    _classIds.add(item.classId);
    final options = subjectOptions([item]);
    _subject =
        subjectFromLessonText(widget.lessonSubject ?? '', options) ?? (options.length == 1 ? options.single : null);
  }

  bool get _valid =>
      _classIds.isNotEmpty &&
      _subject != null &&
      _title.text.trim().isNotEmpty &&
      (_due != _Due.other || _otherDay != null);

  void _toggleClass(TeachingClass item, List<TeachingClass> all) {
    setState(() {
      if (!_classIds.remove(item.classId)) _classIds.add(item.classId);
      final options = subjectOptions(all.where((c) => _classIds.contains(c.classId)).toList());
      if (!options.contains(_subject)) _subject = options.length == 1 ? options.single : null;
      _error = null;
    });
  }

  Future<void> _pickOtherDay() async {
    final picked = await showGSheet<DateTime>(context, builder: (context) => _DaySheet(from: _today()));
    if (picked == null || !mounted) return;
    setState(() {
      _otherDay = picked;
      _due = _Due.other;
    });
  }

  Future<void> _submit() async {
    final subject = _subject;
    if (!_valid || _saving || subject == null) return;
    final messenger = ScaffoldMessenger.of(context);
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final created = await ref
          .read(homeworkActionsProvider)
          .create(
            NewAssignment(
              title: _title.text,
              classIds: _classIds.toList(),
              subjectKey: subject,
              dueDate: _dueDate,
              note: _note.text,
            ),
          );
      messenger.showSnackBar(
        SnackBar(
          content: Text('Uy ishi berildi · muddat: ${weekdayName(created.dueDate)}, ${shortDate(created.dueDate)}'),
        ),
      );
      if (mounted) _close();
    } on ApiFailure catch (failure) {
      // Javob kelguncha forma yopilgan bo'lishi mumkin — `ref` endi ishlatilmaydi.
      if (!mounted) return;
      final primaryOff = failure is RequestFailure && failure.code == HomeworkErrorCode.primaryHomeworkOff;
      if (primaryOff) ref.invalidate(teachingLoadProvider);
      setState(() {
        if (primaryOff) {
          _classIds.clear();
          _subject = null;
        }
        _error = homeworkFailureText(failure);
      });
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  void _close() => context.canPop() ? context.pop() : context.go(AppRoutes.homework);

  @override
  Widget build(BuildContext context) {
    final load = ref.watch(teachingLoadProvider);
    final back = GIconButton(
      key: const Key('newHomework.back'),
      icon: GIcons.arrowLeft,
      label: 'Orqaga',
      onPressed: _close,
    );
    return Scaffold(
      backgroundColor: GColors.bg,
      body: switch (load) {
        AsyncValue(valueOrNull: final value?) when value.assignable.isEmpty => GScreen(
          top: GTopBar(title: 'Yangi uy ishi', leading: back),
          children: [
            GNote(
              key: const Key('newHomework.noClasses'),
              text: value.items.isEmpty
                  ? 'Sizga hali sinf yoki dars yuklamasi biriktirilmagan. Rahbaringizga murojaat qiling.'
                  : "Maktabingizda 1–4-sinflarga yozma uy ishi berish o'chirilgan.",
            ),
          ],
        ),
        AsyncValue(valueOrNull: final value?) => _form(value, back),
        AsyncError(:final error) when !load.isLoading => GScreen(
          top: GTopBar(title: 'Yangi uy ishi', leading: back),
          children: [
            GNote(
              key: const Key('newHomework.loadError'),
              kind: GNoteKind.warn,
              text: error is ApiFailure ? failureText(error) : "Sinflaringizni yuklab bo'lmadi.",
            ),
            GButton(
              label: 'Qayta urinish',
              kind: GButtonKind.ghost,
              onPressed: () => ref.invalidate(teachingLoadProvider),
            ),
          ],
        ),
        _ => GScreen(
          top: GTopBar(title: 'Yangi uy ishi', leading: back),
          children: const [
            Padding(
              padding: EdgeInsets.all(32),
              child: Center(child: CircularProgressIndicator()),
            ),
          ],
        ),
      },
    );
  }

  Widget _form(TeachingLoad load, Widget back) {
    // Bir martalik boshlang'ich tanlov — shu qurishda o'qiladigan maydonlardan oldin (setState kerak emas).
    _preselect(load);
    final classes = load.assignable;
    final selected = classes.where((c) => _classIds.contains(c.classId)).toList();
    final subjects = subjectOptions(selected);
    final tomorrow = _plusDays(_today(), 1);
    final otherDay = _otherDay;
    final error = _error;
    return GScreen(
      top: GTopBar(title: 'Yangi uy ishi', leading: back),
      // Xato «Berish» ustida — uzun formaning pastiga tushib, ko'rinmay qolmasin.
      dock: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (error != null) ...[
            GNote(key: const Key('newHomework.error'), kind: GNoteKind.warn, text: error),
            const SizedBox(height: 10),
          ],
          GButton(
            key: const Key('newHomework.submit'),
            label: 'Berish',
            loading: _saving,
            onPressed: _valid && !_saving ? _submit : null,
          ),
        ],
      ),
      children: [
        GSection(
          title: 'Sinf',
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final item in classes)
                PickChip(
                  key: Key('newHomework.class.${item.classId}'),
                  label: item.className,
                  selected: _classIds.contains(item.classId),
                  onTap: () => _toggleClass(item, classes),
                ),
            ],
          ),
        ),
        GSection(
          title: 'Fan',
          child: selected.isEmpty
              ? Text('Avval sinfni tanlang', style: GText.caption)
              : subjects.isEmpty
              ? Text(
                  "Tanlangan sinflarda umumiy fan yo'q — sinflarni alohida bering.",
                  key: const Key('newHomework.noCommonSubject'),
                  style: GText.caption,
                )
              : Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final subject in subjects)
                      PickChip(
                        key: Key('newHomework.subject.$subject'),
                        label: subjectLabel(subject),
                        selected: _subject == subject,
                        onTap: () => setState(() => _subject = subject),
                      ),
                  ],
                ),
        ),
        GTextField(
          key: const Key('newHomework.title'),
          label: 'Sarlavha',
          hint: "Masalan: Kasrlarni qo'shish, 45-bet",
          controller: _title,
          maxLength: _titleMax,
          textCapitalization: TextCapitalization.sentences,
          textInputAction: TextInputAction.next,
        ),
        GTextField(
          key: const Key('newHomework.note'),
          label: 'Topshiriq',
          hint: '45-bet, 3–7-misollar. Yechimini daftarga yozing.',
          controller: _note,
          multiline: true,
          maxLength: _noteMax,
          textCapitalization: TextCapitalization.sentences,
        ),
        GSection(
          title: 'Muddat',
          child: Row(
            children: [
              Expanded(
                child: _DueOption(
                  key: const Key('newHomework.due.next'),
                  label: 'Keyingi dars',
                  sub: 'jadval bo‘yicha',
                  selected: _due == _Due.nextLesson,
                  onTap: () => setState(() => _due = _Due.nextLesson),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _DueOption(
                  key: const Key('newHomework.due.tomorrow'),
                  label: 'Ertaga',
                  sub: weekdayName(tomorrow),
                  selected: _due == _Due.tomorrow,
                  onTap: () => setState(() => _due = _Due.tomorrow),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _DueOption(
                  key: const Key('newHomework.due.other'),
                  label: 'Boshqa',
                  sub: otherDay == null ? 'sana' : shortDate(otherDay),
                  selected: _due == _Due.other,
                  onTap: _pickOtherDay,
                ),
              ),
            ],
          ),
        ),
        const GNote(
          text:
              "O'quvchi vazifani daftarga bajarib, rasmini Parvoz Growth ilovasi orqali yuboradi. Ishlarni shu "
              'yerda tekshirasiz.',
        ),
      ],
    );
  }
}

class _DueOption extends StatelessWidget {
  const _DueOption({
    required this.label,
    required this.sub,
    required this.selected,
    required this.onTap,
    super.key,
  });

  final String label;
  final String sub;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => GPressable(
    onTap: onTap,
    selected: selected,
    child: Container(
      padding: const EdgeInsets.all(10),
      constraints: const BoxConstraints(minHeight: GSpace.minTap),
      decoration: pickedDecoration(selected: selected),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: GText.onest(14, weight: FontWeight.w700),
          ),
          const SizedBox(height: 2),
          Text(sub, maxLines: 1, overflow: TextOverflow.ellipsis, style: GText.meta),
        ],
      ),
    ),
  );
}

/// «Boshqa sana»: keyingi o'quv kunlari (yakshanbasiz), bosilganda tanlanadi.
class _DaySheet extends StatelessWidget {
  const _DaySheet({required this.from});

  final DateTime from;

  @override
  Widget build(BuildContext context) {
    final days = <DateTime>[];
    for (var offset = 2; days.length < _pickableDays; offset++) {
      final day = DateTime(from.year, from.month, from.day + offset);
      if (day.weekday != DateTime.sunday) days.add(day);
    }
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Muddat', style: GText.h2),
        const SizedBox(height: 16),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final day in days)
              PickChip(
                key: Key('newHomework.day.${isoDay(day)}'),
                label: '${weekdayName(day)}, ${shortDate(day)}',
                selected: false,
                onTap: () => Navigator.of(context).pop(day),
              ),
          ],
        ),
      ],
    );
  }
}
