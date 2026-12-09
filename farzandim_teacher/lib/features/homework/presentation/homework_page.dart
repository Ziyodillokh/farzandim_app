// «Uy ishi» tabi (TZ U20–U24): topshiriq berish va tekshirish. Ekran tayyor bo'lguncha — qisqa izoh.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/shell/tab_placeholder.dart';
import 'package:flutter/widgets.dart';

class HomeworkPage extends StatelessWidget {
  const HomeworkPage({super.key});

  @override
  Widget build(BuildContext context) => const TabPlaceholder(
    title: 'Uy ishi',
    icon: GIcons.clipboardText,
    hint: "Uy vazifasi berish va topshirilganlarni tekshirish shu yerda bo'ladi. Bo'lim tez orada qo'shiladi.",
  );
}
