// «Boshqaruv» sahifalari yuqori paneli: «Orqaga», sarlavha va o'ngda bitta amal (To'lovlar — oy belgisi, Hisobotlar —
// «Excel»). Katta shriftda amal sarlavha ostiga tushadi — sarlavha qisilib, so'z o'rtasidan bo'linmasin.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/classes/presentation/widgets/class_widgets.dart' show usesLargeText;
import 'package:flutter/widgets.dart';

class ManageTopBar extends StatelessWidget {
  const ManageTopBar({required this.title, required this.onBack, required this.action, super.key});

  final String title;
  final VoidCallback onBack;
  final Widget action;

  @override
  Widget build(BuildContext context) {
    final back = GTopBar.back(label: 'Orqaga', onPressed: onBack);
    if (!usesLargeText(context)) return GTopBar(title: title, leading: back, actions: [action]);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        GTopBar(title: title, leading: back),
        const SizedBox(height: 8),
        action,
      ],
    );
  }
}
