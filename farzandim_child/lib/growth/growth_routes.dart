// Growth v5 marshrutlari. Faqat `kGrowthV5` yoqilganda ro'yxatga olinadi.
//
// Qoida (konsepsiya v2): pastki menyu faqat to'rtta ildiz ekranda (B01, U01,
// M01, I01) turadi. Qolgan barcha ekranlar root navigator'ga to'liq ekran
// sifatida ochiladi — ularda menyu yo'q.

import 'package:farzandim_child/core/routing/route_pages.dart';
import 'package:farzandim_child/features/learning/domain/subject.dart';
import 'package:farzandim_child/growth/bugun/today_screen.dart';
import 'package:farzandim_child/growth/dev/kit_gallery_screen.dart';
import 'package:farzandim_child/growth/oqish/practice/practice_screen.dart';
import 'package:farzandim_child/growth/shell/growth_shell.dart';
import 'package:farzandim_child/growth/shell/tab_root_placeholder.dart';
import 'package:flutter/foundation.dart';
import 'package:go_router/go_router.dart';

abstract final class GrowthV5Routes {
  /// B01 · Bugun
  static const today = '/bugun';

  /// U01 · O'qish markazi
  static const learn = '/oqish';

  /// M01 · Maktab
  static const school = '/maktab';

  /// I01 · Men
  static const me = '/men';

  /// U04–U08 · Fan bo'yicha mashq (`/mashq/math`).
  static String practice(Subject subject) => '/mashq/${subject.name}';
  static const practicePattern = '/mashq/:subject';

  /// Komponentlar galereyasi (faqat debug).
  static const kit = '/v5/kit';

  static const tabRoots = [today, learn, school, me];
}

List<RouteBase> buildGrowthV5Routes() => [
  StatefulShellRoute.indexedStack(
    builder: (context, state, shell) => GrowthShell(navigationShell: shell),
    branches: [
      for (final (index, path) in GrowthV5Routes.tabRoots.indexed)
        StatefulShellBranch(
          routes: [
            GoRoute(
              path: path,
              pageBuilder: (context, state) => tabPage(
                state,
                index == 0
                    ? const TodayScreen()
                    : TabRootPlaceholder(tabIndex: index),
              ),
            ),
          ],
        ),
    ],
  ),
  GoRoute(
    path: GrowthV5Routes.practicePattern,
    // Noma'lum fan (eski havola) — Bugun ekraniga.
    redirect: (context, state) =>
        Subject.fromName(state.pathParameters['subject']) == null
        ? GrowthV5Routes.today
        : null,
    pageBuilder: (context, state) => sessionPage(
      state,
      PracticeScreen(
        subject: Subject.fromName(state.pathParameters['subject'])!,
      ),
    ),
  ),
  if (kDebugMode)
    GoRoute(
      path: GrowthV5Routes.kit,
      pageBuilder: (context, state) =>
          slidePage(state, const KitGalleryScreen()),
    ),
];
