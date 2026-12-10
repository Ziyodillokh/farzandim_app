// Rahbar qobig'i tablari (dizayn R00, D03): Maktab · Davomat · Xabarlar · Boshqaruv — router shoxlari bilan bir xil
// tartibda. «Xabarlar» tabida — e'tibor kutayotganlar nishoni (`application/leader_inbox_badge.dart`).

import 'package:farzandim_teacher/design/design.dart';

const leaderTabs = [
  GTabItem(label: 'Maktab', icon: GIcons.buildings),
  GTabItem(label: 'Davomat', icon: GIcons.chartPieSlice),
  GTabItem(label: 'Xabarlar', icon: GIcons.chatsCircle),
  GTabItem(label: 'Boshqaruv', icon: GIcons.gauge),
];

const _messagesTab = 2;

/// Tablar, «Xabarlar» nishoni bilan ([messages] — 0 bo'lsa nishon yo'q).
List<GTabItem> leaderTabItems({int messages = 0}) => [
  for (var i = 0; i < leaderTabs.length; i++) i == _messagesTab ? leaderTabs[i].withCount(messages) : leaderTabs[i],
];
