// Yo'nalishlar: darvoza holati (ulanganmi, to'siq, yangilash) yagona `redirect` da hal qilinadi (TZ: rol bo'yicha qobiq
// keyingi bosqichlarda shu yerga qo'shiladi).

import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/features/connect/connect_page.dart';
import 'package:farzandim_teacher/features/home/home_page.dart';
import 'package:farzandim_teacher/features/status/status_page.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

abstract final class AppRoutes {
  static const home = '/';
  static const connect = '/connect';
  static const blocked = '/blocked';
  static const update = '/update';
}

/// Ustunlik: yangilash > ulanmagan > to'siq > ichkari. `null` — o'z joyida qoladi.
String? gateRedirect(AppGate gate, String location) {
  final target = switch (gate) {
    AppGate(update: _?) => AppRoutes.update,
    AppGate(signedIn: false) => AppRoutes.connect,
    AppGate(blockCode: _?) => AppRoutes.blocked,
    _ => null,
  };
  if (target != null) return location == target ? null : target;
  const gates = {AppRoutes.connect, AppRoutes.blocked, AppRoutes.update};
  return gates.contains(location) ? AppRoutes.home : null;
}

final routerProvider = Provider<GoRouter>((ref) {
  final gate = ValueNotifier<AppGate>(ref.read(appGateProvider));
  ref
    ..listen(appGateProvider, (_, next) => gate.value = next)
    ..onDispose(gate.dispose);
  final router = GoRouter(
    refreshListenable: gate,
    redirect: (context, state) => gateRedirect(gate.value, state.matchedLocation),
    routes: [
      GoRoute(path: AppRoutes.home, builder: (context, state) => const HomePage()),
      GoRoute(path: AppRoutes.connect, builder: (context, state) => const ConnectPage()),
      GoRoute(path: AppRoutes.blocked, builder: (context, state) => const BlockedPage()),
      GoRoute(path: AppRoutes.update, builder: (context, state) => const UpdatePage()),
    ],
  );
  ref.onDispose(router.dispose);
  return router;
});
