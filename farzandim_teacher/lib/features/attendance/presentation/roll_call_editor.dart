// E23 «1-dars yo'qlamasi» ro'yxati: sinf kartasi (eshikdan kirganlar halqasi), eshikdan kirmaganlar (har birida
// Darsda / Kechikdi / Kelmadi; «Sababli» — qulf), kirganlar — bitta yig'ma qator (ochsa — «Darsda yo'q» belgilash).
// Eshik ma'lumoti yo'q sinfda hamma «kirmagan» ro'yxatida, standart — «Darsda».

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/attendance/application/roll_call_controller.dart';
import 'package:farzandim_teacher/features/attendance/domain/roll_call.dart';
import 'package:farzandim_teacher/features/attendance/presentation/roll_call_labels.dart';
import 'package:flutter/material.dart';

typedef MarkStudent = void Function(RollCallStudent student, RollCallOutcome outcome);

/// E23 ekranining bloklari (GScreen `children`).
List<Widget> rollCallEditorChildren({
  required RollCallState state,
  required RollCall rollCall,
  required bool enteredOpen,
  required VoidCallback onToggleEntered,
  required MarkStudent onMark,
}) {
  final summary = state.summary!;
  final notEntered = rollCall.notEntered;
  final entered = rollCall.entered;
  return [
    RollCallSummaryCard(rollCall: rollCall, summary: summary),
    if (!rollCall.doorData)
      const GNote(
        key: Key('rollcall.noDoorData'),
        kind: GNoteKind.plain,
        text: "Bugun bu sinfda eshik ma'lumoti yo'q — hamma «Darsda» deb turibdi. Kelmaganlarni belgilang.",
      ),
    if (notEntered.isNotEmpty)
      GSection(
        title: titleWithCount(rollCall.doorData ? 'Eshikdan kirmaganlar' : "O'quvchilar", notEntered.length),
        child: _StudentList(
          key: const Key('rollcall.notEntered'),
          students: notEntered,
          state: state,
          onMark: onMark,
          doorData: rollCall.doorData,
        ),
      ),
    if (entered.isNotEmpty)
      GSection(
        title: titleWithCount('Eshikdan kirganlar', entered.length),
        child: _EnteredBlock(
          students: entered,
          state: state,
          open: enteredOpen,
          onToggle: onToggleEntered,
          onMark: onMark,
        ),
      ),
    if (rollCall.students.isEmpty) const GNote(kind: GNoteKind.plain, text: "Bu sinfda bugun o'quvchi yo'q."),
  ];
}

/// Sinf kartasi: eshikdan kirganlar halqasi (27 / 30), «6-B · 1-dars · 08:30», «Eshikdan 27 kirdi · 3 kirmadi».
class RollCallSummaryCard extends StatelessWidget {
  const RollCallSummaryCard({required this.rollCall, required this.summary, super.key});

  final RollCall rollCall;
  final RollCallSummary summary;

  @override
  Widget build(BuildContext context) {
    final doorLine = rollCall.doorData
        ? 'Eshikdan ${summary.enteredCount} kirdi · ${summary.notEnteredCount} kirmadi'
        : "Eshik ma'lumoti yo'q";
    return GGlass(
      key: const Key('rollcall.summary'),
      kind: GGlassKind.feat,
      glowHue: GHue.green,
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
      child: Row(
        children: [
          CountRing(
            value: summary.enteredCount,
            total: summary.total,
            semanticLabel: 'Eshikdan ${summary.enteredCount} kirdi, jami ${summary.total}',
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(rollCallMeta(rollCall), style: GText.h3, maxLines: 2, overflow: TextOverflow.ellipsis),
                const SizedBox(height: 3),
                Text(doorLine, style: GText.caption),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Halqa: soni va jami (`.ring`). Raqamlar halqa ichiga sig'adi (katta shriftda kichrayadi — halqa grafik).
class CountRing extends StatelessWidget {
  const CountRing({required this.value, required this.total, required this.semanticLabel, super.key, this.size = 64});

  final int value;
  final int total;
  final String semanticLabel;
  final double size;

  static const _green = [Color(0xFF10B981), Color(0xFF34D399)];

  @override
  Widget build(BuildContext context) => Semantics(
    label: semanticLabel,
    child: ExcludeSemantics(
      child: SizedBox.square(
        dimension: size,
        child: CustomPaint(
          painter: GProgressRingPainter(total == 0 ? 0 : value / total, stroke: 6, colors: _green),
          child: Padding(
            padding: EdgeInsets.all(size * .22),
            child: FittedBox(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text('$value', style: GText.display(16)),
                  Text('/ $total', style: GText.meta),
                ],
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

class _StudentList extends StatelessWidget {
  const _StudentList({
    required this.students,
    required this.state,
    required this.onMark,
    required this.doorData,
    super.key,
  });

  final List<RollCallStudent> students;
  final RollCallState state;
  final MarkStudent onMark;
  final bool doorData;

  @override
  Widget build(BuildContext context) => GGlass(
    padding: const EdgeInsets.symmetric(horizontal: 14),
    child: Column(
      children: [
        for (final (index, student) in students.indexed) ...[
          if (index > 0) const Divider(height: 1, thickness: 1, color: GColors.divider),
          _StudentRow(student: student, state: state, onMark: onMark, doorData: doorData),
        ],
      ],
    ),
  );
}

class _StudentRow extends StatelessWidget {
  const _StudentRow({required this.student, required this.state, required this.onMark, required this.doorData});

  final RollCallStudent student;
  final RollCallState state;
  final MarkStudent onMark;
  final bool doorData;

  String? get _note {
    if (student.isExcused) return 'Sababi bor — xabar ketmaydi';
    if (!doorData || student.entered) return null;
    return 'Karta tegilmagan';
  }

  @override
  Widget build(BuildContext context) {
    final note = _note;
    final options = student.allowedMarks;
    final large = isLargeText(context);
    // Katta shriftda «Sababli» ism ostiga tushadi — ism butun kenglikni oladi, so'z o'rtasidan bo'linmaydi.
    final excusedChip = MediaQuery.withClampedTextScaling(
      maxScaleFactor: rollCallLargeText,
      child: const GChip(label: 'Sababli', kind: GChipKind.info, icon: GIcons.lockSimple),
    );
    return Padding(
      key: Key('rollcall.student.${student.id}'),
      padding: const EdgeInsets.fromLTRB(0, 12, 0, 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          MergeSemantics(
            child: Row(
              children: [
                // Bosh harflar — bezak (ism yonida o'qiladi).
                ExcludeSemantics(
                  child: MediaQuery.withClampedTextScaling(
                    maxScaleFactor: rollCallLargeText,
                    child: GAvatar(initials: initialsOf(student.name), size: 36, hue: student.outcome.hue),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        student.name,
                        style: GText.onest(15, weight: FontWeight.w600),
                        maxLines: large ? 2 : 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      if (note != null) Text(note, style: GText.meta, maxLines: 2, overflow: TextOverflow.ellipsis),
                      if (student.isExcused && large) ...[const SizedBox(height: 6), excusedChip],
                    ],
                  ),
                ),
                if (student.isExcused && !large) ...[const SizedBox(width: 8), excusedChip],
              ],
            ),
          ),
          if (options.isNotEmpty) ...[
            const SizedBox(height: 10),
            _OutcomeChoice(
              student: student,
              options: options,
              selected: state.outcomeOf(student),
              onSelect: state.canEdit ? (outcome) => onMark(student, outcome) : null,
            ),
          ],
        ],
      ),
    );
  }
}

/// Belgi tanlash: «Darsda / Kechikdi / Kelmadi» (kirganda — «Darsda / Darsda yo'q»). Katta shriftda — ustma-ust.
class _OutcomeChoice extends StatelessWidget {
  const _OutcomeChoice({required this.student, required this.options, required this.selected, required this.onSelect});

  final RollCallStudent student;
  final List<RollCallOutcome> options;
  final RollCallOutcome selected;
  final ValueChanged<RollCallOutcome>? onSelect;

  @override
  Widget build(BuildContext context) {
    final buttons = [
      for (final outcome in options)
        _OutcomeButton(
          key: Key('rollcall.mark.${student.id}.${outcome.name}'),
          outcome: outcome,
          studentName: student.name,
          selected: outcome == selected,
          onTap: onSelect == null ? null : () => onSelect!(outcome),
        ),
    ];
    if (isLargeText(context)) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final (index, button) in buttons.indexed) ...[if (index > 0) const SizedBox(height: 6), button],
        ],
      );
    }
    return Row(
      children: [
        for (final (index, button) in buttons.indexed) ...[
          if (index > 0) const SizedBox(width: 6),
          Expanded(child: button),
        ],
      ],
    );
  }
}

class _OutcomeButton extends StatelessWidget {
  const _OutcomeButton({
    required this.outcome,
    required this.studentName,
    required this.selected,
    required this.onTap,
    super.key,
  });

  final RollCallOutcome outcome;
  final String studentName;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final hue = outcome.hue;
    return GPressable(
      onTap: onTap,
      selected: selected,
      exclusive: true,
      haptic: true,
      semanticLabel: '$studentName: ${outcome.label}',
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 150),
        constraints: const BoxConstraints(minHeight: GSpace.minTap),
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 6),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(14),
          color: selected ? hue.base.withValues(alpha: .24) : GColors.fieldFill,
          border: Border.all(
            color: selected ? hue.base.withValues(alpha: .70) : const Color(0x17FFFFFF),
            width: selected ? 1.5 : 1,
          ),
        ),
        child: Text(
          outcome.label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          textAlign: TextAlign.center,
          style: GText.onest(13.5, weight: FontWeight.w600, color: selected ? hue.icon : GColors.textLabel),
        ),
      ),
    );
  }
}

/// «27 o'quvchi darsda» — bosilsa kirganlar ro'yxati ochiladi (kimdir darsda bo'lmasa belgilash uchun).
class _EnteredBlock extends StatelessWidget {
  const _EnteredBlock({
    required this.students,
    required this.state,
    required this.open,
    required this.onToggle,
    required this.onMark,
  });

  final List<RollCallStudent> students;
  final RollCallState state;
  final bool open;
  final VoidCallback onToggle;
  final MarkStudent onMark;

  @override
  Widget build(BuildContext context) {
    final missing = students.where((student) => state.outcomeOf(student) == RollCallOutcome.notInClass).length;
    final present = students.length - missing;
    final title = "$present o'quvchi darsda";
    final subtitle = missing == 0 ? "Kimdir yo'q bo'lsa — belgilang" : "$missing nafari «Darsda yo'q» deb belgilandi";
    final header = GPressable(
      key: const Key('rollcall.entered.toggle'),
      onTap: onToggle,
      semanticLabel: '$title. $subtitle. ${open ? "Ro'yxatni yopish" : "Ro'yxatni ochish"}',
      pressedScale: .985,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: GSpace.minTap),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Row(
            children: [
              const GTile(icon: GIcons.usersThree, hue: GHue.green, size: 36),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: GText.itemTitle),
                    const SizedBox(height: 2),
                    Text(subtitle, style: GText.caption),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              GIcon(open ? GIcons.caretUp : GIcons.caretDown, size: 18, color: GColors.chevron, secondaryOpacity: 0),
            ],
          ),
        ),
      ),
    );
    return GGlass(
      radius: 20,
      padding: const EdgeInsets.symmetric(horizontal: 14),
      child: Column(
        children: [
          header,
          if (open)
            for (final student in students) ...[
              const Divider(height: 1, thickness: 1, color: GColors.divider),
              _StudentRow(student: student, state: state, onMark: onMark, doorData: true),
            ],
        ],
      ),
    );
  }
}
