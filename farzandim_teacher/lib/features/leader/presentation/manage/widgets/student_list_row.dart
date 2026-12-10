// O'quvchilar ro'yxati qatori (sinf ichida va qidiruvda): ism (so'z o'rtasidan uzilmaydi), izoh va faol kartasi
// bo'lmasa — «karta yo'q» belgisi (katta shriftda ism ostida). Bosilsa — o'quvchi kartasi (D15).

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart' show StudentRow;
import 'package:farzandim_teacher/features/leader/domain/leader_student.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/student_card_texts.dart';
import 'package:flutter/material.dart';

class StudentListRow extends StatelessWidget {
  const StudentListRow({required this.item, required this.subtitle, required this.onTap, super.key});

  final StudentListItem item;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => StudentRow(
    studentId: item.id,
    name: studentListTitle(item),
    subtitle: subtitle,
    status: item.hasActiveCard ? null : GChip(key: Key('noCard.${item.id}'), label: noCardLabel, kind: GChipKind.warn),
    semanticHint: "O'quvchi kartasini ochish",
    onTap: onTap,
  );
}
