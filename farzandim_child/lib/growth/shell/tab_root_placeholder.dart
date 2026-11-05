// 0-bosqich: tab ildizlari uchun vaqtinchalik ekran. 1-bosqichdan boshlab
// har biri haqiqiy ekran (B01, U01, M01, I01) bilan almashtiriladi.

import 'package:easy_localization/easy_localization.dart';
import 'package:farzandim_child/design/design.dart';
import 'package:farzandim_child/growth/growth_routes.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

class TabRootPlaceholder extends StatelessWidget {
  const TabRootPlaceholder({super.key, required this.tabIndex});

  final int tabIndex;

  static const _titles = [
    'g5.tab.today',
    'g5.tab.learn',
    'g5.tab.school',
    'g5.tab.me',
  ];
  static const _themes = [
    GBgTheme.blue,
    GBgTheme.green,
    GBgTheme.teal,
    GBgTheme.blue,
  ];

  @override
  Widget build(BuildContext context) {
    return GScreen(
      theme: _themes[tabIndex],
      top: GTopBar(title: _titles[tabIndex].tr()),
      children: [
        GNote(text: 'g5.placeholder.soon'.tr()),
        if (kDebugMode)
          GButton(
            label: 'Kit',
            kind: GButtonKind.ghost,
            size: GButtonSize.md,
            icon: GIcons.palette,
            onPressed: () => context.push(GrowthV5Routes.kit),
          ),
      ],
    );
  }
}
