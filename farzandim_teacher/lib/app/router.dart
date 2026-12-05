// Yo'nalishlar: darvoza holati (ulanganmi, to'siq, yangilash) yagona `redirect` da hal qilinadi (TZ: rol bo'yicha qobiq
// keyingi bosqichlarda shu yerga qo'shiladi).

import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/app/routes.dart';
import 'package:farzandim_teacher/features/connect/connect_page.dart';
import 'package:farzandim_teacher/features/home/home_page.dart';
import 'package:farzandim_teacher/features/login/presentation/login_page.dart';
import 'package:farzandim_teacher/features/profile/presentation/profile_page.dart';
import 'package:farzandim_teacher/features/status/status_page.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Ulanmagan xodim ko'ra oladigan sahifalar.
const Set<String> _signedOutRoutes = {AppRoutes.connect, AppRoutes.login};

/// Ulangan xodimni ichkariga qaytaradigan sahifalar.
const Set<String> _gateRoutes = {AppRoutes.connect, AppRoutes.login, AppRoutes.blocked, AppRoutes.update};

/// Ulanish kodi shakli (backend `normalizeActivationCode`: 10 belgi, chiziqcha bilan yoki chiziqchasiz). Boshqa narsa
/// havoladan maydonga qo'yilmaydi — oddiy ulanish ekrani ochiladi.
final _activationCodeShape = RegExp(r'^[0-9A-Za-z-]{10,16}$');

/// Ustunlik: yangilash > ulanmagan > to'siq > ichkari. `null` — o'z joyida qoladi. QR havolasi
/// (`parvozustoz://activate?code=…`, TZ U01) ilovani ochganda kod ulanish ekraniga uzatiladi — xodim «Ulanish» ni o'zi
/// bosadi (begona havola telefonni boshqa hisobga jimgina ulamasin).
String? gateRedirect(AppGate gate, Uri uri) {
  final location = uri.path.isEmpty ? AppRoutes.home : uri.path;
  if (gate.update != null) return location == AppRoutes.update ? null : AppRoutes.update;
  if (!gate.signedIn) {
    if (_signedOutRoutes.contains(location)) return null;
    final code = uri.queryParameters['code'];
    return code == null || !_activationCodeShape.hasMatch(code)
        ? AppRoutes.connect
        : Uri(path: AppRoutes.connect, queryParameters: {'code': code}).toString();
  }
  if (gate.blockCode != null) return location == AppRoutes.blocked ? null : AppRoutes.blocked;
  return _gateRoutes.contains(location) ? AppRoutes.home : null;
}

final routerProvider = Provider<GoRouter>((ref) {
  final gate = ValueNotifier<AppGate>(ref.read(appGateProvider));
  ref
    ..listen(appGateProvider, (_, next) => gate.value = next)
    ..onDispose(gate.dispose);
  final router = GoRouter(
    refreshListenable: gate,
    redirect: (context, state) => gateRedirect(gate.value, state.uri),
    routes: [
      GoRoute(path: AppRoutes.home, builder: (context, state) => const HomePage()),
      GoRoute(
        path: AppRoutes.connect,
        // Har yangi QR kodi — yangi holat (oldingi kiritilgan matn bilan aralashmasin).
        builder: (context, state) {
          final code = state.uri.queryParameters['code'];
          return ConnectPage(key: ValueKey(code), initialCode: code);
        },
      ),
      GoRoute(path: AppRoutes.login, builder: (context, state) => const LoginPage()),
      GoRoute(path: AppRoutes.profile, builder: (context, state) => const ProfilePage()),
      GoRoute(path: AppRoutes.blocked, builder: (context, state) => const BlockedPage()),
      GoRoute(path: AppRoutes.update, builder: (context, state) => const UpdatePage()),
    ],
  );
  ref.onDispose(router.dispose);
  return router;
});
