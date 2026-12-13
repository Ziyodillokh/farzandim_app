// Sinf jadvalining «O'rinbosarlar» bo'limi: bugundan boshlab tayinlangan o'rinbosarlar sana bo'yicha guruhlab, har
// birini olib tashlash (tasdiq bilan). Yangi tayinlash — sahifa pastidagi tugma.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart'
    show showClassMessage, usesLargeText;
import 'package:farzandim_teacher/features/leader/presentation/leader_texts.dart' show dot;
import 'package:farzandim_teacher/features/leader/presentation/widgets/leader_widgets.dart' show leaderStateChildren;
import 'package:farzandim_teacher/features/timetable/data/timetable_repository.dart';
import 'package:farzandim_teacher/features/timetable/domain/substitution.dart';
import 'package:farzandim_teacher/features/timetable/domain/timetable_subjects.dart';
import 'package:farzandim_teacher/features/timetable/presentation/timetable_texts.dart';
import 'package:farzandim_teacher/features/timetable/presentation/widgets/timetable_confirm_sheet.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Sana bo'yicha guruhlar (sanalar va darslar tartibida).
List<({String date, List<Substitution> items})> groupByDate(List<Substitution> items) {
  final groups = <String, List<Substitution>>{};
  for (final item in items) {
    groups.putIfAbsent(item.date, () => []).add(item);
  }
  final dates = groups.keys.toList()..sort();
  return [
    for (final date in dates)
      (date: date, items: List.unmodifiable(groups[date]!..sort((a, b) => a.periodNo.compareTo(b.periodNo)))),
  ];
}

class SubstitutionsView extends ConsumerStatefulWidget {
  const SubstitutionsView({required this.classId, required this.today, required this.draftDirty, super.key});

  final String classId;
  final String today;

  /// Jadvalda saqlanmagan o'zgarish bor — o'rinbosar saqlangan jadval bo'yicha tayinlanadi.
  final bool draftDirty;

  @override
  ConsumerState<SubstitutionsView> createState() => _SubstitutionsViewState();
}

class _SubstitutionsViewState extends ConsumerState<SubstitutionsView> {
  String? _removing;

  Future<void> _retry() async {
    ref.invalidate(substitutionsProvider(widget.classId));
    try {
      await ref.read(substitutionsProvider(widget.classId).future);
    } on ApiFailure {
      return;
    }
  }

  Future<void> _remove(Substitution item) async {
    final messenger = ScaffoldMessenger.of(context);
    // Xabar «O'rinbosar tayinlash» tugmasi ustida chiqsin.
    final inset = context.getInheritedWidgetOfExactType<GScrollInset>()?.bottom ?? 0;
    final confirmed = await showTimetableConfirm(
      context,
      keyName: 'subs.remove',
      title: "O'rinbosar olib tashlansinmi?",
      text: '${dayTitle(item.date, today: widget.today)}$dot${periodLabel(item.periodNo)} — ${item.staffName}',
      confirmLabel: 'Olib tashlash',
      cancelLabel: 'Qoldirish',
      icon: GIcons.trash,
    );
    if (!confirmed || !mounted) return;
    setState(() => _removing = item.id);
    try {
      await ref.read(timetableRepositoryProvider).removeSubstitution(item.id);
      ref.invalidate(substitutionsProvider(widget.classId));
      showClassMessage(messenger, "O'rinbosar olib tashlandi", bottomInset: inset);
    } on ApiFailure catch (failure) {
      showClassMessage(messenger, substitutionRemoveFailureText(failure), bottomInset: inset);
      if (failure is RequestFailure && failure.statusCode == 404) ref.invalidate(substitutionsProvider(widget.classId));
    } finally {
      if (mounted) setState(() => _removing = null);
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: _spaced([
      if (widget.draftDirty)
        const GNote(
          key: Key('subs.draftNote'),
          text: "Jadvalda saqlanmagan o'zgarishlar bor — o'rinbosar saqlangan jadval bo'yicha tayinlanadi.",
        ),
      ...leaderStateChildren(
        value: ref.watch(substitutionsProvider(widget.classId)),
        keyPrefix: 'subs',
        onRetry: _retry,
        content: _content,
      ),
    ]),
  );

  List<Widget> _spaced(List<Widget> children) => [
    for (final (index, child) in children.indexed) ...[if (index > 0) const SizedBox(height: GSpace.gap), child],
  ];

  List<Widget> _content(SubstitutionBoard board) {
    if (board.items.isEmpty) {
      return const [
        GNote(
          key: Key('subs.empty'),
          kind: GNoteKind.plain,
          text: "Yaqin kunlarga o'rinbosar tayinlanmagan. Ustoz kasal yoki safarda bo'lsa — «O'rinbosar tayinlash».",
        ),
      ];
    }
    return [
      for (final group in groupByDate(board.items))
        GSection(
          key: Key('subs.date.${group.date}'),
          title: dayTitle(group.date, today: widget.today),
          child: GList(children: [for (final item in group.items) _row(item)]),
        ),
    ];
  }

  Widget _row(Substitution item) {
    final lines = usesLargeText(context) ? 2 : 1;
    final subject = item.subject;
    final title = subject == null
        ? periodLabel(item.periodNo)
        : '${periodLabel(item.periodNo)}$dot${timetableSubjectLabel(subject)}';
    final busy = _removing == item.id;
    return Semantics(
      key: Key('subs.item.${item.id}'),
      container: true,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: GSpace.minTap),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 10),
          child: Row(
            children: [
              // Katta shriftda belgi yo'q — uzun fan nomi uchun joy.
              if (lines == 1) ...[
                const GTile(icon: GIcons.userSwitch, hue: GHue.teal, size: 40),
                const SizedBox(width: 12),
              ],
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(title, maxLines: lines, overflow: TextOverflow.ellipsis, style: GText.itemTitle),
                    const SizedBox(height: 2),
                    Text(item.staffName, maxLines: lines, overflow: TextOverflow.ellipsis, style: GText.caption),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              GIconButton(
                key: Key('subs.remove.${item.id}'),
                icon: GIcons.trash,
                label: "${item.staffName} — o'rinbosarni olib tashlash",
                onPressed: busy || _removing != null ? null : () => _remove(item),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
