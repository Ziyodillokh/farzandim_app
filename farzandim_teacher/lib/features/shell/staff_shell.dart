// Xodim qobig'i — to'rt tab va suzuvchi shisha menyu. O'qituvchi (dizayn 1-qism): Bugun · Xabarlar · Uy ishi · Sinflarim;
// rahbar (4-qism) o'z tablarini beradi (`features/leader/shell/leader_tabs.dart`). Profil — bosh sahifadagi avatar,
// bildirishnomalar — qo'ng'iroqcha (ikkalasi ham tablar ustidan ochiladi).

import 'package:farzandim_teacher/design/design.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

class StaffShell extends StatelessWidget {
  const StaffShell({required this.navigationShell, super.key, this.tabs = teacherTabs});

  final StatefulNavigationShell navigationShell;

  /// Menyu tablari — `navigationShell` shoxlari bilan bir xil tartibda.
  final List<GTabItem> tabs;

  static const teacherTabs = [
    GTabItem(label: 'Bugun', icon: GIcons.house),
    GTabItem(label: 'Xabarlar', icon: GIcons.chatsCircle),
    GTabItem(label: 'Uy ishi', icon: GIcons.clipboardText),
    GTabItem(label: 'Sinflarim', icon: GIcons.usersThree),
  ];

  // Faol tab qayta bosilsa — shu tabning ildiz ekraniga qaytadi.
  void _select(int index) => navigationShell.goBranch(index, initialLocation: index == navigationShell.currentIndex);

  @override
  Widget build(BuildContext context) {
    // Klaviatura ochiq bo'lsa menyu yashiriladi (u klaviatura ustiga chiqmasin).
    final keyboardOpen = MediaQuery.viewInsetsOf(context).bottom > 0;
    // Android «Orqaga» boshqa tabda — birinchi tabga (ilovadan chiqib ketmaydi); unda — odatdagidek chiqadi. Tab ichida
    // ochilgan sahifa bo'lsa, avval o'sha yopiladi (go_router ichki navigatorni birinchi so'raydi).
    return PopScope(
      canPop: navigationShell.currentIndex == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) navigationShell.goBranch(0);
      },
      child: AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.light.copyWith(
          statusBarColor: Colors.transparent,
          systemNavigationBarColor: GColors.bg,
        ),
        child: Scaffold(
          backgroundColor: GColors.bg,
          body: Stack(
            children: [
              Positioned.fill(
                child: GTabInset(height: keyboardOpen ? 0 : kGTabBarHeight, child: navigationShell),
              ),
              if (!keyboardOpen)
                Positioned(
                  left: 0,
                  right: 0,
                  bottom: 0,
                  child: GTabBar(
                    key: const Key('shell.tabs'),
                    items: tabs,
                    currentIndex: navigationShell.currentIndex,
                    onSelect: _select,
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
