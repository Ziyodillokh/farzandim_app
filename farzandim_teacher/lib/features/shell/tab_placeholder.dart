// Hali tayyor bo'lmagan tab — sarlavha va qisqa izoh (bo'lim ekrani qo'shilganda shu sahifa almashtiriladi).

import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/widgets.dart';

class TabPlaceholder extends StatelessWidget {
  const TabPlaceholder({required this.title, required this.icon, required this.hint, super.key});

  final String title;
  final GIconData icon;
  final String hint;

  @override
  Widget build(BuildContext context) => GScreen(
    top: GTopBar(title: title),
    children: [
      Center(child: GTile(icon: icon, size: 64)),
      GNote(text: hint),
    ],
  );
}
