// «Sinflarim» tabi (TZ U30–U40): sinflar, o'quvchilar, davomat va yo'qlama. Ekran tayyor bo'lguncha — qisqa izoh.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/shell/tab_placeholder.dart';
import 'package:flutter/widgets.dart';

class ClassesPage extends StatelessWidget {
  const ClassesPage({super.key});

  @override
  Widget build(BuildContext context) => const TabPlaceholder(
    title: 'Sinflarim',
    icon: GIcons.usersThree,
    hint: "Sinflaringiz, o'quvchilar ro'yxati va davomat shu yerda bo'ladi. Bo'lim tez orada qo'shiladi.",
  );
}
