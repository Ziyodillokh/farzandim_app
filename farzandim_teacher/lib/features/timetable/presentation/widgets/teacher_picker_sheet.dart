// O'qituvchi tanlovi (jadval katagi): qidiruv, «Avtomatik» (dars yuklamasidan aniqlanadi), shu fanni o'qitadiganlar va
// qolgan o'qituvchilar. Ism bitta qatorda (katta shriftda — ikki), sig'masa «…».

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart' show usesLargeText;
import 'package:farzandim_teacher/features/leader/presentation/widgets/manage_widgets.dart' show ManageSheetHeader;
import 'package:farzandim_teacher/features/timetable/domain/teacher_choices.dart';
import 'package:flutter/material.dart';

/// Tanlangan o'qituvchi; `staffId: ''` — avtomatik (tanlanmagan).
typedef PickedTeacher = ({String staffId, String fullName});

const PickedTeacher automaticTeacher = (staffId: '', fullName: '');

/// `null` — yopildi (tanlov o'zgarmaydi).
Future<PickedTeacher?> showTeacherPicker(
  BuildContext context, {
  required TeacherChoices choices,
  required String selectedId,
}) => showGSheet<PickedTeacher>(
  context,
  builder: (_) => _TeacherPicker(choices: choices, selectedId: selectedId),
);

class _TeacherPicker extends StatefulWidget {
  const _TeacherPicker({required this.choices, required this.selectedId});

  final TeacherChoices choices;
  final String selectedId;

  @override
  State<_TeacherPicker> createState() => _TeacherPickerState();
}

class _TeacherPickerState extends State<_TeacherPicker> {
  final _query = TextEditingController();

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  bool _found(TeacherOption option) {
    final query = _query.text.trim().toLowerCase();
    return query.isEmpty || option.fullName.toLowerCase().contains(query);
  }

  @override
  Widget build(BuildContext context) {
    final suggested = widget.choices.suggested.where(_found).toList();
    final others = widget.choices.others.where(_found).toList();
    return Column(
      key: const Key('teacherPicker'),
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const ManageSheetHeader(title: "O'qituvchini tanlang"),
        const SizedBox(height: 12),
        GTextField(
          key: const Key('teacherPicker.search'),
          label: 'Qidiruv',
          hint: 'Ism yoki familiya',
          controller: _query,
          textInputAction: TextInputAction.search,
          onChanged: (_) => setState(() {}),
        ),
        const SizedBox(height: 12),
        GList(
          children: [
            NameOptionRow(
              key: const Key('teacherPicker.auto'),
              name: 'Avtomatik',
              hint: 'Dars yuklamasidan aniqlanadi',
              selected: widget.selectedId.isEmpty,
              onTap: () => Navigator.of(context).pop(automaticTeacher),
            ),
          ],
        ),
        if (suggested.isNotEmpty) ...[
          const SizedBox(height: 14),
          GSection(title: "Shu fanni o'qitadiganlar", child: _list(context, suggested)),
        ],
        if (others.isNotEmpty) ...[
          const SizedBox(height: 14),
          GSection(title: suggested.isEmpty ? "O'qituvchilar" : "Boshqa o'qituvchilar", child: _list(context, others)),
        ],
        if (suggested.isEmpty && others.isEmpty) ...[
          const SizedBox(height: 14),
          const GNote(key: Key('teacherPicker.empty'), kind: GNoteKind.plain, text: 'Hech kim topilmadi.'),
        ],
      ],
    );
  }

  Widget _list(BuildContext context, List<TeacherOption> options) => GList(
    children: [
      for (final option in options)
        NameOptionRow(
          key: Key('teacherPicker.option.${option.staffId}'),
          name: option.fullName,
          hint: option.inClass ? 'Shu sinfda dars beradi' : null,
          selected: option.staffId == widget.selectedId,
          onTap: () => Navigator.of(context).pop((staffId: option.staffId, fullName: option.fullName)),
        ),
    ],
  );
}

/// Ism tanlov qatori: ism bitta qatorda (katta shriftda — ikki), ostida izoh, tanlangani — belgi bilan.
class NameOptionRow extends StatelessWidget {
  const NameOptionRow({required this.name, required this.selected, required this.onTap, super.key, this.hint});

  final String name;
  final String? hint;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final large = usesLargeText(context);
    return GPressable(
      onTap: onTap,
      selected: selected,
      exclusive: true,
      semanticLabel: hint == null ? name : '$name, $hint',
      pressedScale: .985,
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: GSpace.minTap),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 10),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      name,
                      maxLines: large ? 2 : 1,
                      overflow: TextOverflow.ellipsis,
                      style: GText.itemTitle.copyWith(color: selected ? GColors.white : GColors.text),
                    ),
                    if (hint case final text?) ...[
                      const SizedBox(height: 2),
                      Text(text, maxLines: 2, overflow: TextOverflow.ellipsis, style: GText.caption),
                    ],
                  ],
                ),
              ),
              if (selected) ...[
                const SizedBox(width: 10),
                const GIcon(GIcons.checkCircle, size: 22, color: GColors.success),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
