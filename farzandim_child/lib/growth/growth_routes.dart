// Growth v5 marshrutlari. Faqat `kGrowthV5` yoqilganda ro'yxatga olinadi.
//
// Qoida (konsepsiya v2): pastki menyu faqat to'rtta ildiz ekranda (B01, U01,
// M01, I01) turadi. Qolgan barcha ekranlar root navigator'ga to'liq ekran
// sifatida ochiladi — ularda menyu yo'q.

import 'package:farzandim_child/core/routing/route_pages.dart';
import 'package:farzandim_child/growth/dev/kit_gallery_screen.dart';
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
                  pageBuilder: (context, state) => tabPage(state, TabRootPlaceholder(tabIndex: index)),
                ),
              ],
            ),
        ],
      ),
      if (kDebugMode)
        GoRoute(
          path: GrowthV5Routes.kit,
          pageBuilder: (context, state) => slidePage(state, const KitGalleryScreen()),
        ),
    ];
