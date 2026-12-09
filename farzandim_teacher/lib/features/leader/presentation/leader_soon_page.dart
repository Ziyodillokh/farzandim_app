// Rahbar qobig'ining hali tayyor bo'lmagan tablari — «Xabarlar» (D06–D09) va «Boshqaruv» (D10–D18) keyingi
// bosqichlarda. Tab ishlaydi, ekran toza: sarlavha va «Tez orada» izohi.

import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/material.dart';

class LeaderSoonPage extends StatelessWidget {
  const LeaderSoonPage.messages({super.key})
    : title = 'Xabarlar',
      text = "Tez orada: rahbariyatga yuborilgan suhbatlar, ota-onalar xabarlari va maktab e'loni shu yerda bo'ladi.",
      icon = GIcons.chatsCircle,
      noteKey = const Key('leader.soon.messages');

  const LeaderSoonPage.manage({super.key})
    : title = 'Boshqaruv',
      text =
          "Tez orada: School Mode, favqulodda rejim, xodimlar, o'quvchi kartalari, to'lovlar, hisobotlar va audit shu "
          "yerda bo'ladi.",
      icon = GIcons.gauge,
      noteKey = const Key('leader.soon.manage');

  final String title;
  final String text;
  final GIconData icon;
  final Key noteKey;

  @override
  Widget build(BuildContext context) => GScreen(
    top: GTopBar(title: title),
    children: [
      GNote(key: noteKey, kind: GNoteKind.plain, icon: icon, text: text),
    ],
  );
}
