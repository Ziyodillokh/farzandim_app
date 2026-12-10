// Rahbar qobig'ining hali tayyor bo'lmagan tabi — «Boshqaruv» (D10–D18) keyingi bosqichda. Tab ishlaydi, ekran toza:
// sarlavha va «Tez orada» izohi.

import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/material.dart';

class LeaderSoonPage extends StatelessWidget {
  const LeaderSoonPage.manage({super.key});

  @override
  Widget build(BuildContext context) => const GScreen(
    top: GTopBar(title: 'Boshqaruv'),
    children: [
      GNote(
        key: Key('leader.soon.manage'),
        kind: GNoteKind.plain,
        icon: GIcons.gauge,
        text:
            "Tez orada: School Mode, favqulodda rejim, xodimlar, o'quvchi kartalari, to'lovlar, hisobotlar va audit shu "
            "yerda bo'ladi.",
      ),
    ],
  );
}
