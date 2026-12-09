// «Xabarlar» tabi (TZ U13–U15): ota-onalar bilan yozishmalar. Ekran tayyor bo'lguncha — qisqa izoh.

import 'package:farzandim_teacher/design/design.dart';
import 'package:farzandim_teacher/features/shell/tab_placeholder.dart';
import 'package:flutter/widgets.dart';

class MessagesPage extends StatelessWidget {
  const MessagesPage({super.key});

  @override
  Widget build(BuildContext context) => const TabPlaceholder(
    title: 'Xabarlar',
    icon: GIcons.chatsCircle,
    hint: "Ota-onalar bilan yozishmalar shu yerda bo'ladi. Bo'lim tez orada qo'shiladi.",
  );
}
