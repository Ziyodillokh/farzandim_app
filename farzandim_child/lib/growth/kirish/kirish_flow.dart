// Kirish oqimining umumiy qadamlari: muvaffaqiyatli sessiyani qurilmaga
// joylash (egasi yoki mehmon), profil tugaganini belgilash va onboarding'dan
// keyingi yo'l.

import 'package:farzandim_child/core/auth/token_storage.dart';
import 'package:farzandim_child/core/network/dio_client.dart';
import 'package:farzandim_child/features/onboarding/data/onboarding_prefs.dart';
import 'package:farzandim_child/features/pairing/presentation/providers/pairing_provider.dart';
import 'package:farzandim_child/growth/growth_routes.dart';
import 'package:farzandim_child/growth/kirish/data/account_registry.dart';
import 'package:farzandim_child/growth/kirish/data/account_scope.dart';
import 'package:farzandim_child/growth/kirish/data/kirish_models.dart';
import 'package:farzandim_child/growth/kirish/data/kirish_repository.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// A06 (sinf va ta'lim tili) shu bola uchun tugaganmi.
String profileDoneKey(String childId) => 'g5_profile_done_$childId';

Future<bool> isProfileDone(String childId) async {
  final prefs = await SharedPreferences.getInstance();
  return prefs.getBool(profileDoneKey(childId)) ?? false;
}

Future<void> markProfileDone(String childId) async {
  final prefs = await SharedPreferences.getInstance();
  await prefs.setBool(profileDoneKey(childId), true);
  // Eski «qiziqishlar» onboarding'i v5 da A06 bilan almashgan.
  await prefs.setBool(kOnboardingSeenKey, true);
}

/// Sessiyani joylash natijasi.
enum SessionPlacement {
  /// Shu qurilma egasi bo'ldi (ota-ona nazorati shu yerda) — joriy ildizda.
  ownerInPlace,

  /// Ilova ildizi boshqa akkaunt bilan qayta quriladi — navigatsiya kerak emas
  /// (yangi router splash'dan boshlaydi).
  rebuilding,
}

/// Login / birinchi sozlashdan keyingi sessiyani qurilmaga joylaydi.
///
/// Asosiy qurilma (server `MAIN`) va qurilmada hali egasi yo'q — bola shu
/// qurilma egasi bo'ladi: tokenlar odatiy kalitlarga, juftlash sozlamalari
/// yoziladi va nazorat xizmatlari ishga tushadi. Aks holda — mehmon akkaunt
/// (alohida tokenlar, nazoratsiz).
Future<SessionPlacement> placeSession(
  WidgetRef ref,
  ChildSession session, {
  required String login,
  bool deviceKey = false,
}) async {
  final registry = ref.read(accountRegistryProvider);
  final prefs = await SharedPreferences.getInstance();
  final hasOwner =
      prefs.getString('childId') != null &&
      prefs.getString('parentUid') != null;

  if (session.role == DeviceRole.main && !hasOwner) {
    final ownerTokens = TokenStorage();
    await ownerTokens.saveTokens(
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    );
    String? parentId;
    try {
      parentId = await ApiKirishRepository(
        authed: createBackendDio(ownerTokens),
      ).parentIdOf(session.childId);
    } on KirishException {
      parentId = null;
    }
    final parentUid = (parentId == null || parentId.isEmpty) ? '-' : parentId;
    await prefs.setString('parentUid', parentUid);
    await prefs.setString('childId', session.childId);
    await prefs.setString('childName', session.childName);
    final account = DeviceAccount(
      childId: session.childId,
      name: session.childName,
      owner: true,
      login: login,
      deviceKey: deviceKey,
      sessionId: session.sessionId,
    );
    if (registry.activeGuest == null) {
      // Joriy ildiz — egasiniki: haqiqiy juftlash holatini ko'taramiz
      // (nazorat xizmatlari shu yerda ishga tushadi).
      await ref
          .read(pairingStateProvider.notifier)
          .restoreFromRecovery(
            parentUid: parentUid,
            childId: session.childId,
            childName: session.childName,
          );
      await registry.upsert(account, activate: true);
      return SessionPlacement.ownerInPlace;
    }
    await registry.upsert(account, activate: true);
    return SessionPlacement.rebuilding;
  }

  await guestTokenStorage(session.childId).saveTokens(
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
  );
  final wasGuest = registry.activeGuest?.childId;
  await registry.upsert(
    DeviceAccount(
      childId: session.childId,
      name: session.childName,
      owner: false,
      login: login,
      deviceKey: deviceKey,
      sessionId: session.sessionId,
    ),
    activate: true,
  );
  // Xuddi shu mehmon qayta kirgan bo'lsa ildiz o'zgarmaydi.
  return wasGuest == session.childId
      ? SessionPlacement.ownerInPlace
      : SessionPlacement.rebuilding;
}

/// Profil (A06) va maktab (A05/A07) qadamlaridan keyin: qurilma egasi
/// splash orqali (ruxsatlar sozlamasi kerak bo'lishi mumkin), mehmon —
/// to'g'ri «Bugun»ga.
void goAfterOnboarding(BuildContext context, WidgetRef ref, {String? target}) {
  final guest = ref.read(accountRegistryProvider).activeGuest;
  if (guest == null) {
    context.go('/splash');
  } else {
    context.go(target ?? GrowthV5Routes.today);
  }
}
