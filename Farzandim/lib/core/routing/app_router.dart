// ─────────────────────────────────────────────────────────────────────
// FARZANDIM — ROUTER (go_router config)
// ─────────────────────────────────────────────────────────────────────
//
// Bu fayl butun ilovaning routing tizimini boshqaradi:
//   - Qaysi URL qaysi ekranga olib keladi
//   - Ekrandan ekranga qanday o'tiladi
//   - Auth state'ga qarab redirect (Bosqich 1.5'da qo'shamiz)
//
// Foydalanish (boshqa joydan):
//
//   context.go(AppRoutes.dashboard);     // ekranni almashtirish
//   context.push(AppRoutes.addChild);    // yangi ekranni stack'ga qo'shish
//   context.pop();                        // orqaga qaytish

import 'package:farzandim/core/routing/app_routes.dart';
import 'package:farzandim/core/theme/theme_mode_provider.dart';
import 'package:farzandim/features/app_restrictions/presentation/screens/app_limits_screen.dart';
import 'package:farzandim/features/app_restrictions/presentation/screens/app_restrictions_screen.dart';
import 'package:farzandim/features/app_restrictions/presentation/screens/control_policy_screen.dart';
import 'package:farzandim/features/auth/presentation/providers/backend_auth_provider.dart';
import 'package:farzandim/features/auth/presentation/screens/add_account_screen.dart';
import 'package:farzandim/features/auth/presentation/screens/forgot_password_screen.dart';
import 'package:farzandim/features/auth/presentation/screens/session_access_approve_screen.dart';
import 'package:farzandim/features/auth/presentation/screens/session_access_request_screen.dart';
import 'package:farzandim/features/auth/presentation/screens/sign_in_screen.dart';
import 'package:farzandim/features/auth/presentation/screens/sign_up_screen.dart';
import 'package:farzandim/features/auth/presentation/screens/telegram_login_screen.dart';
import 'package:farzandim/features/auth/presentation/screens/welcome_screen.dart';
import 'package:farzandim/features/chat/presentation/screens/chat_list_screen.dart';
import 'package:farzandim/features/child_credentials/presentation/screens/child_credentials_screen.dart';
import 'package:farzandim/features/child_management/data/models/child_model.dart';
import 'package:farzandim/features/child_management/presentation/screens/child_settings_screen.dart';
import 'package:farzandim/features/child_management/presentation/screens/children_management_screen.dart';
import 'package:farzandim/features/child_management/presentation/screens/controls_setup_screen.dart';
import 'package:farzandim/features/child_management/presentation/screens/edit_child_screen.dart';
import 'package:farzandim/features/child_management/presentation/screens/family_code_screen.dart';
import 'package:farzandim/features/dashboard/presentation/screens/dashboard_screen.dart';
import 'package:farzandim/features/dashboard/presentation/screens/steps_detail_screen.dart';
import 'package:farzandim/features/dashboard/presentation/screens/streak_detail_screen.dart';
import 'package:farzandim/features/don_history/presentation/screens/don_history_screen.dart';
import 'package:farzandim/features/feedback/presentation/screens/feedback_inbox_screen.dart';
import 'package:farzandim/features/gamification/presentation/screens/leaderboard_screen.dart';
import 'package:farzandim/features/geo_zones/presentation/screens/add_edit_geo_zone_screen.dart';
import 'package:farzandim/features/geo_zones/presentation/screens/addresses_setup_screen.dart';
import 'package:farzandim/features/geo_zones/presentation/screens/geo_zones_list_screen.dart';
import 'package:farzandim/features/growth/presentation/screens/growth_screen.dart';
import 'package:farzandim/features/home/presentation/home_gate.dart';
import 'package:farzandim/features/home/presentation/home_shell.dart';
import 'package:farzandim/features/home/presentation/start_screen.dart';
import 'package:farzandim/features/kelajak/presentation/screens/kelajak_screen.dart';
import 'package:farzandim/features/legal/presentation/screens/privacy_policy_screen.dart';
import 'package:farzandim/features/legal/presentation/screens/terms_of_service_screen.dart';
import 'package:farzandim/features/listen/presentation/screens/listen_screen.dart';
import 'package:farzandim/features/location/presentation/screens/location_history_screen.dart';
import 'package:farzandim/features/location/presentation/screens/location_map_screen.dart';
import 'package:farzandim/features/notifications/data/models/app_notification.dart';
import 'package:farzandim/features/notifications/presentation/screens/notification_detail_screen.dart';
import 'package:farzandim/features/notifications/presentation/screens/notifications_screen.dart';
import 'package:farzandim/features/onboarding/presentation/providers/language_picked_provider.dart';
import 'package:farzandim/features/onboarding/presentation/screens/language_select_screen.dart';
import 'package:farzandim/features/pair_requests/presentation/screens/pair_requests_screen.dart';
import 'package:farzandim/features/photo_request/presentation/screens/photo_requests_list_screen.dart';
import 'package:farzandim/features/quick_actions/presentation/screens/app_permissions_screen.dart';
import 'package:farzandim/features/quick_actions/presentation/screens/device_settings_screen.dart';
import 'package:farzandim/features/quick_actions/presentation/screens/permission_apps_screen.dart';
import 'package:farzandim/features/quick_actions/presentation/screens/voice_messages_screen.dart';
import 'package:farzandim/features/reports/presentation/screens/reports_screen.dart';
import 'package:farzandim/features/schedules/presentation/screens/schedules_list_screen.dart';
import 'package:farzandim/features/school/data/invite_code.dart';
import 'package:farzandim/features/school/data/models/school_announcement.dart';
import 'package:farzandim/features/school/presentation/providers/pending_invite.dart';
import 'package:farzandim/features/school/presentation/school_push.dart';
import 'package:farzandim/features/school/presentation/screens/school_announcement_screen.dart';
import 'package:farzandim/features/school/presentation/screens/school_announcements_screen.dart';
import 'package:farzandim/features/school/presentation/screens/school_attendance_screen.dart';
import 'package:farzandim/features/school/presentation/screens/school_contact_screen.dart';
import 'package:farzandim/features/school/presentation/screens/school_contacts_screen.dart';
import 'package:farzandim/features/school/presentation/screens/school_early_exits_screen.dart';
import 'package:farzandim/features/school/presentation/screens/school_home_screen.dart';
import 'package:farzandim/features/school/presentation/screens/school_link_screen.dart';
import 'package:farzandim/features/school/presentation/screens/school_payments_screen.dart';
import 'package:farzandim/features/school/presentation/screens/school_student_screen.dart';
import 'package:farzandim/features/school/presentation/screens/school_thread_screen.dart';
import 'package:farzandim/features/settings/presentation/screens/about_screen.dart';
import 'package:farzandim/features/settings/presentation/screens/active_sessions_screen.dart';
import 'package:farzandim/features/settings/presentation/screens/delete_account_screen.dart';
import 'package:farzandim/features/settings/presentation/screens/notification_preferences_screen.dart';
import 'package:farzandim/features/settings/presentation/screens/parvoz_premium_screen.dart';
import 'package:farzandim/features/settings/presentation/screens/settings_screen.dart';
import 'package:farzandim/features/sos/presentation/screens/sos_alerts_list_screen.dart';
import 'package:farzandim/features/voice_message/presentation/screens/voice_chat_screen.dart';
import 'package:firebase_analytics/firebase_analytics.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Slide right-to-left page transition — Dashboard'dan boshqa ekranga
/// ochilganda zamonaviy "drill-down" his. 250ms, easeOutCubic.
///
/// [key] — sahifa kaliti. Berilmasa ekran turi: o'sha turdagi ekran
/// stack'da bo'lsa, uning holati qayta ishlatiladi. Push parametrli maktab va
/// Growth ekranlari `state.pageKey` beradi — har ochilish yangi sahifa (yangi
/// `?remind=`, `?focus=`, `?month=` e'tiborsiz qolmaydi).
CustomTransitionPage<T> _slidePage<T>(Widget child, {LocalKey? key}) {
  return CustomTransitionPage<T>(
    key: key ?? ValueKey(child.runtimeType),
    transitionDuration: const Duration(milliseconds: 250),
    reverseTransitionDuration: const Duration(milliseconds: 200),
    child: child,
    transitionsBuilder: (context, animation, secondaryAnimation, child) {
      final curved = CurvedAnimation(
        parent: animation,
        curve: Curves.easeOutCubic,
        reverseCurve: Curves.easeInCubic,
      );
      return SlideTransition(
        position: Tween<Offset>(
          begin: const Offset(0.08, 0),
          end: Offset.zero,
        ).animate(curved),
        child: FadeTransition(opacity: curved, child: child),
      );
    },
  );
}

/// Auth-protected routelar — login qilinmagan bo'lsa shu URL'lardan
/// boshqasiga kirib bo'lmaydi.
const _authRoutes = <String>[
  AppRoutes.welcome,
  AppRoutes.telegramLogin, // Telegram Login — yagona auth ekran
  AppRoutes.signIn,
  AppRoutes.signUp,
  AppRoutes.forgotPassword,
  // 3-qurilma kirish so'rovi — login MUVAFFAQIYATSIZ (409 limit) bo'lgan
  // qurilma ochadi, ya'ni foydalanuvchi hali "kirmagan". Shu sabab bu ekran
  // auth-route hisoblanadi: aks holda redirect uni darhol welcome'ga otib
  // yuborardi ("ruxsat so'rash" ekrani ko'rinmasdan login'ga qaytardi).
  AppRoutes.sessionAccessRequest,
  // DIQQAT: addAccount auth route EMAS — u mas'ul (kirgan) qurilmada
  // "Faol seanslar → Boshqa hisob qo'shish" orqali QR yaratish uchun
  // ochiladi. _authRoutes'da bo'lsa, kirgan user dashboard'ga otib ketardi.
  // DIQQAT: sessionAccessApprove ham auth route EMAS — uni KIRGAN qurilma
  // (2 tadan biri) push orqali ochadi; _authRoutes'da bo'lsa dashboard'ga
  // otib ketardi.
];

/// Ommaviy (public) routelar — auth holatidan QAT'I NAZAR ochiladi: login
/// qilinmagan (ro'yxatdan o'tishdagi ommaviy offerta) HAM, kirgan foydalanuvchi
/// (sozlamalar) HAM. Redirect ularga TEGMAYDI.
const _publicRoutes = <String>[
  AppRoutes.legalPrivacyPolicy,
  AppRoutes.legalTermsOfService,
];

/// Til o'zgarishini `GoRouter.refreshListenable`'ga uzatuvchi provider.
///
/// `context.setLocale()` faqat easy_localization holatini yangilaydi; go_router
/// esa sahifalarni cache qiladi (Navigator GlobalKey) va MaterialApp qayta
/// qurilsa ham joriy ekranni QAYTA QURMAYDI — natijada til almashganda
/// ekran eski tilda qolib "bir marta refresh" talab qilardi. `app.dart` joriy
/// `context.locale`ni shu yerga yozadi; qiymat almashsa `_AuthRefreshNotifier`
/// fire bo'lib router refresh qiladi → ekran yangi tilda quriladi (theme
/// reaktivligi bilan AYNAN bir xil yondashuv).
final localeRefreshProvider = StateProvider<String>((ref) => 'uz');

/// Firebase + Backend auth providerlarga listen qilib `notifyListeners`
/// chaqiradigan ChangeNotifier — `GoRouter.refreshListenable` uchun.
///
/// Har qaysi auth state o'zgarganda router redirect'ni qayta hisoblaydi
/// (login → dashboard, logout → welcome). Sprint 4.4'da Backend auth ham
/// kuzatiladi — migration paytida ikkalasi parallel ishlaydi.
class _AuthRefreshNotifier extends ChangeNotifier {
  _AuthRefreshNotifier(Ref ref) {
    ref
      ..listen(backendAuthProvider, (_, __) => notifyListeners())
      // Light/dark almashganda router sahifalarni QAYTA QURADI — aks holda
      // joriy ekran (ayniqsa const DashboardScreen) AppColors o'zgarganini
      // sezmay, eski temada qolib ketardi (faqat refresh/navigatsiyada
      // o'zgarardi).
      ..listen(themeModeProvider, (_, __) => notifyListeners())
      // Til tanlangach (yoki prefs'dan yuklangach) redirect qayta
      // hisoblanadi — til ekranidan welcome'ga avtomatik o'tish uchun.
      ..listen(languagePickedProvider, (_, __) => notifyListeners())
      // Til ALMASHGANDA (Sozlamalardagi tanlov) sahifalar QAYTA quriladi —
      // aks holda cache'langan ekran (masalan Dashboard) eski tilda qolardi.
      ..listen(localeRefreshProvider, (_, __) => notifyListeners());
  }
}

/// Firebase ishga tushirilgan bo'lsa Analytics observer qaytaradi, aks
/// holda bo'sh ro'yxat — web preview Firebase'siz ishlashi uchun.
///
/// DEV stub firebase_options bilan ishlatilganda `Firebase.apps` to'la
/// bo'lishi mumkin, lekin Analytics'ning haqiqiy API kaliti yo'q —
/// har navigatsiyada 400 Bad Request. Project ID dev-stub bo'lsa
/// observer'ni o'chirib qo'yamiz.
List<NavigatorObserver> _analyticsObservers() {
  try {
    // Web preview'da Analytics ishlatilmaydi — `FirebaseAnalytics.instance`
    // JS SDK'da dynamic-config fetch'ni triggerlaydi va web API kalit bilan
    // har navigatsiyada [400] "API key not valid" xatosi chiqadi.
    if (kIsWeb) return <NavigatorObserver>[];
    if (Firebase.apps.isEmpty) return <NavigatorObserver>[];
    final projectId = Firebase.apps.first.options.projectId;
    if (projectId.contains('dev-stub')) {
      return <NavigatorObserver>[];
    }
    return [FirebaseAnalyticsObserver(analytics: FirebaseAnalytics.instance)];
  } catch (_) {
    // Firebase plugin mavjud emas / ishga tushmagan — observer'siz.
    return <NavigatorObserver>[];
  }
}

/// Ilovaning yagona `GoRouter` obyekti — `routerProvider` orqali olinadi.
///
/// `MaterialApp.router(routerConfig: ref.watch(routerProvider))`.
final routerProvider = Provider<GoRouter>((ref) {
  final notifier = _AuthRefreshNotifier(ref);
  ref.onDispose(notifier.dispose);

  return GoRouter(
    initialLocation: AppRoutes.welcome,
    debugLogDiagnostics: true,
    refreshListenable: notifier,
    // Sprint 1.5: auto screen_view event'lar Analytics'ga.
    // Firebase ishga tushirilmagan bo'lsa (web preview) — observer'siz.
    observers: _analyticsObservers(),

    // ─── Auth-protected redirect ───
    //
    // Sprint 4.4.22 cleanup: Firebase auth olib tashlandi, faqat Backend.
    redirect: (context, state) {
      // Taklif havolasi: kod eslab qolinadi (ota-ona hali kirmagan bo'lsa
      // ham), keyin oddiy oqim; `HomeShell` uni ulanish sahifasida ochadi.
      if (state.uri.path == AppRoutes.inviteLink) {
        final code = InviteCode.fromLinkParam(
          state.uri.queryParameters['code'],
        );
        if (code != null) {
          Future.microtask(
            () => ref.read(pendingInviteCodeProvider.notifier).state = code,
          );
        }
        return AppRoutes.home;
      }
      final backendAuth = ref.read(backendAuthProvider);
      final languagePicked = ref.read(languagePickedProvider);

      // Birinchi marta yuklanyapti (auth state yoki til flagi) — redirect yo'q.
      if (backendAuth is AuthUnknown || languagePicked == null) return null;

      // Ommaviy hujjatlar (Maxfiylik/Shartlar) — har doim ochiladi, redirect
      // qilmaymiz (ro'yxatdan o'tishda rozilik havolasi ishlashi uchun).
      if (_publicRoutes.contains(state.matchedLocation)) return null;

      // Birinchi ochilish: til tanlanmagan → til tanlash ekraniga (faqat shu
      // sahifaga ruxsat). Tanlangach welcome'ga avtomatik o'tadi.
      if (!languagePicked) {
        return state.matchedLocation == AppRoutes.languageSelect
            ? null
            : AppRoutes.languageSelect;
      }
      // Til tanlangan, lekin hali til ekranida → welcome.
      if (state.matchedLocation == AppRoutes.languageSelect) {
        return AppRoutes.welcome;
      }

      final isLoggedIn = backendAuth is AuthAuthenticated;
      final isAuthRoute = _authRoutes.contains(state.matchedLocation);

      // Login qilinmagan + protected route → Welcome.
      if (!isLoggedIn && !isAuthRoute) return AppRoutes.welcome;

      // Login qilingan + auth route → Dashboard.
      // Eslatma: /login-telegram'da turganida — agar login muvaffaqiyatli
      // bo'lib state Authenticated'ga o'tdi, refresh chaqirilib bu yerga
      // keladi va Dashboard'ga avtomatik o'tadi.
      if (isLoggedIn && isAuthRoute) return AppRoutes.home;

      return null;
    },

    routes: buildAppRoutes(),
  );
});

/// Ilovaning barcha route'lari. `routerProvider` (real ilova) va preview
/// harness (main_preview.dart) ikkisi ham shu ro'yxatni ishlatadi — shu
/// sabab preview'da ham barcha ekranlar ochiladi (page-not-found bo'lmaydi).
List<RouteBase> buildAppRoutes() {
  return <RouteBase>[
    // Til tanlash — birinchi ochilish (3 til). const EMAS: tanlanganda
    // (locale o'zgarganda) qayta qurilishi uchun.
    GoRoute(
      path: AppRoutes.languageSelect,
      builder: (context, state) => const LanguageSelectScreen(),
    ),

    // Welcome ekran — auth qilmagan foydalanuvchilar uchun bosh sahifa.
    GoRoute(
      path: AppRoutes.welcome,
      // const EMAS — light/dark toggle'da qayta qurilishi uchun (router refresh).
      builder: (context, state) => const WelcomeScreen(),
    ),

    // Telegram Login WebView (Sprint 4.4 — Backend auth migration).
    GoRoute(
      path: AppRoutes.telegramLogin,
      pageBuilder: (context, state) => _slidePage(const TelegramLoginScreen()),
    ),

    // Akkauntga kirish — email/telefon + parol.
    GoRoute(
      path: AppRoutes.signIn,
      pageBuilder: (context, state) => _slidePage(const SignInScreen()),
    ),

    // Ro'yxatdan o'tish — telefon/email tab + parol.
    GoRoute(
      path: AppRoutes.signUp,
      pageBuilder: (context, state) => _slidePage(const SignUpScreen()),
    ),

    // Parolni tiklash (UI stub).
    GoRoute(
      path: AppRoutes.forgotPassword,
      pageBuilder: (context, state) => _slidePage(const ForgotPasswordScreen()),
    ),

    // Akkauntga qo'shilish — QR orqali boshqa qurilmaga ulanish.
    GoRoute(
      path: AppRoutes.addAccount,
      pageBuilder: (context, state) => _slidePage(const AddAccountScreen()),
    ),

    // Dashboard — auth qilgan foydalanuvchining asosiy ekrani.
    // Kirgandan keyin: oila holatiga qarab tab yoki «Qanday boshlaymiz?».
    GoRoute(
      path: AppRoutes.home,
      builder: (context, state) => const HomeGate(),
    ),
    GoRoute(
      path: AppRoutes.start,
      pageBuilder: (context, state) => _slidePage(const StartScreen()),
    ),

    // Asosiy karkas — 3 tab (har biri o'z navigatsiya holati bilan).
    StatefulShellRoute.indexedStack(
      builder: (context, state, shell) => HomeShell(navigationShell: shell),
      branches: [
        StatefulShellBranch(
          routes: [
            GoRoute(
              path: AppRoutes.school,
              // Ochiq tabga kelgan «Dars rejimi» eslatmasi yangi o'quvchi
              // bilan qayta ochiladi (holat qayta ishlatilmaydi).
              builder: (context, state) {
                final remind = state.uri.queryParameters['remind'];
                return SchoolHomeScreen(
                  key: ValueKey<String>('school:${remind ?? ''}'),
                  remindStudentId: remind,
                );
              },
            ),
          ],
        ),
        StatefulShellBranch(
          routes: [
            GoRoute(
              path: AppRoutes.dashboard,
              builder: (context, state) => const DashboardScreen(),
            ),
          ],
        ),
        StatefulShellBranch(
          routes: [
            GoRoute(
              path: AppRoutes.profile,
              builder: (context, state) => const SettingsScreen(asTab: true),
            ),
          ],
        ),
      ],
    ),

    // Yangi bola qo'shish formasi.
    GoRoute(
      path: AppRoutes.addChild,
      pageBuilder: (context, state) => _slidePage(const EditChildScreen()),
    ),

    // Bolani tahrirlash — "Shaxsi ma'lumotlar" ekrani.
    GoRoute(
      path: AppRoutes.editChildPattern,
      pageBuilder: (context, state) => _slidePage(
        EditChildScreen(
          childId: state.pathParameters['id'],
          initialChild: state.extra is Child ? state.extra! as Child : null,
        ),
      ),
    ),

    // Oila kodi ekrani — bola qo'shilgandan keyin shu yerga keladi.
    // `state.extra` orqali yangi yaratilgan Child obyekti yuboriladi
    // (childrenProvider yangilanish race condition'ini bartaraf etish).
    // Nazorat o'rnatish — bola qo'shilgandan keyin (oila kodidan oldin).
    GoRoute(
      path: AppRoutes.controlsSetupPattern,
      pageBuilder: (context, state) => _slidePage(
        ControlsSetupScreen(
          childId: state.pathParameters['childId']!,
          initialChild: state.extra is Child ? state.extra! as Child : null,
        ),
      ),
    ),

    // Bola sozlamalari (nazorat hub) — dashboard "Bola sozlamalari" kartasi.
    GoRoute(
      path: AppRoutes.childSettingsPattern,
      pageBuilder: (context, state) => _slidePage(
        ChildSettingsScreen(
          childId: state.pathParameters['childId']!,
          initialChild: state.extra is Child ? state.extra! as Child : null,
        ),
      ),
    ),

    // Bolaning kirish ma'lumotlari — login/parol berish va parol tiklash
    // so'rovlari (push `CHILD_RECOVERY_REQUEST` ham shu yerga). Har bola —
    // alohida sahifa (`pageKey`).
    GoRoute(
      path: AppRoutes.childCredentialsPattern,
      pageBuilder: (context, state) => _slidePage(
        ChildCredentialsScreen(childId: state.pathParameters['childId']!),
        key: state.pageKey,
      ),
    ),

    // Jonli eshitish — ota-ona bola atrofini JONLI eshitadi (ovoz saqlanmaydi).
    GoRoute(
      path: AppRoutes.listenPattern,
      pageBuilder: (context, state) => _slidePage(
        ListenScreen(
          childId: state.pathParameters['childId']!,
          childName: state.extra is String ? state.extra! as String : '',
        ),
      ),
    ),

    // Manzillar o'rnatish — wizard 3-qadam (nazoratdan keyin, kodidan oldin).
    GoRoute(
      path: AppRoutes.addressesSetupPattern,
      pageBuilder: (context, state) => _slidePage(
        AddressesSetupScreen(
          childId: state.pathParameters['childId']!,
          initialChild: state.extra is Child ? state.extra! as Child : null,
        ),
      ),
    ),

    GoRoute(
      path: AppRoutes.familyCodePattern,
      pageBuilder: (context, state) => _slidePage(
        FamilyCodeScreen(
          childId: state.pathParameters['childId']!,
          initialChild: state.extra is Child ? state.extra! as Child : null,
        ),
      ),
    ),

    // Bildirishnomalar — Bosqich 6.A.
    GoRoute(
      path: AppRoutes.notifications,
      pageBuilder: (context, state) => _slidePage(const NotificationsScreen()),
    ),
    GoRoute(
      path: AppRoutes.notificationDetail,
      pageBuilder: (context, state) => _slidePage(
        NotificationDetailScreen(
          notification: state.extra is AppNotification
              ? state.extra! as AppNotification
              : null,
        ),
      ),
    ),

    // Sozlamalar — Bosqich 7.1.
    GoRoute(
      path: AppRoutes.settings,
      pageBuilder: (context, state) => _slidePage(const SettingsScreen()),
    ),
    GoRoute(
      path: AppRoutes.premium,
      pageBuilder: (context, state) => _slidePage(const ParvozPremiumScreen()),
    ),
    GoRoute(
      path: AppRoutes.settingsAbout,
      pageBuilder: (context, state) => _slidePage(const AboutScreen()),
    ),
    GoRoute(
      path: AppRoutes.settingsSessions,
      pageBuilder: (context, state) => _slidePage(
        ActiveSessionsScreen(
          needRemoval: state.uri.queryParameters['remove'] == '1',
        ),
      ),
    ),
    GoRoute(
      path: AppRoutes.sessionAccessRequest,
      pageBuilder: (context, state) => _slidePage(
        SessionAccessRequestScreen(pendingToken: state.extra as String? ?? ''),
      ),
    ),
    GoRoute(
      path: AppRoutes.sessionAccessApprove,
      pageBuilder: (context, state) =>
          _slidePage(const SessionAccessApproveScreen()),
    ),
    // Bolalar boshqaruvi. (Akkount/Profil endi bottom sheet — routsiz.)
    GoRoute(
      path: AppRoutes.settingsChildren,
      pageBuilder: (context, state) =>
          _slidePage(const ChildrenManagementScreen()),
    ),
    GoRoute(
      path: AppRoutes.settingsDeleteAccount,
      pageBuilder: (context, state) => _slidePage(const DeleteAccountScreen()),
    ),
    GoRoute(
      path: AppRoutes.legalPrivacyPolicy,
      pageBuilder: (context, state) => _slidePage(const PrivacyPolicyScreen()),
    ),
    GoRoute(
      path: AppRoutes.legalTermsOfService,
      pageBuilder: (context, state) => _slidePage(const TermsOfServiceScreen()),
    ),

    // Bola joylashuvi xaritada — Bosqich 4.1.
    GoRoute(
      path: AppRoutes.locationPattern,
      pageBuilder: (context, state) => _slidePage(
        LocationMapScreen(childId: state.pathParameters['childId']),
      ),
    ),

    // Bola harakat tarixi — Sprint 4 (Polyline xaritada).
    GoRoute(
      path: AppRoutes.locationHistoryPattern,
      pageBuilder: (context, state) => _slidePage(
        LocationHistoryScreen(childId: state.pathParameters['childId']!),
      ),
    ),

    // Geo-zonalar — Bosqich 4.2 + Firestore migration (per-child).
    GoRoute(
      path: AppRoutes.geoZonesPattern,
      pageBuilder: (context, state) => _slidePage(
        GeoZonesListScreen(childId: state.pathParameters['childId']!),
      ),
    ),
    GoRoute(
      path: AppRoutes.geoZonesAddPattern,
      pageBuilder: (context, state) => _slidePage(
        AddEditGeoZoneScreen(childId: state.pathParameters['childId']!),
      ),
    ),
    GoRoute(
      path: AppRoutes.geoZonesEditPattern,
      pageBuilder: (context, state) => _slidePage(
        AddEditGeoZoneScreen(
          childId: state.pathParameters['childId']!,
          zoneId: state.pathParameters['id'],
        ),
      ),
    ),

    // Quick Actions — Bosqich 5.
    GoRoute(
      path: AppRoutes.qaDevicePattern,
      pageBuilder: (context, state) => _slidePage(
        DeviceSettingsScreen(childId: state.pathParameters['childId']!),
      ),
    ),
    GoRoute(
      path: AppRoutes.notificationPreferencesPattern,
      pageBuilder: (context, state) => _slidePage(
        NotificationPreferencesScreen(
          childId: state.pathParameters['childId']!,
        ),
      ),
    ),
    GoRoute(
      path: AppRoutes.appPermissionsPattern,
      pageBuilder: (context, state) => _slidePage(
        AppPermissionsScreen(childId: state.pathParameters['childId']!),
      ),
    ),
    GoRoute(
      path: AppRoutes.permissionAppsPattern,
      pageBuilder: (context, state) => _slidePage(
        PermissionAppsScreen(
          childId: state.pathParameters['childId']!,
          permission: state.pathParameters['permission']!,
        ),
      ),
    ),
    GoRoute(
      path: AppRoutes.qaVoicePattern,
      pageBuilder: (context, state) => _slidePage(
        VoiceChatScreen(childId: state.pathParameters['childId']!),
      ),
    ),
    GoRoute(
      path: AppRoutes.voiceMessages,
      pageBuilder: (context, state) => _slidePage(const VoiceMessagesScreen()),
    ),
    // "Chatlar" — preview chat (mock).
    GoRoute(
      path: AppRoutes.chatList,
      pageBuilder: (context, state) => _slidePage(const ChatListScreen()),
    ),
    GoRoute(
      path: AppRoutes.chatDetailPattern,
      // YAGONA chat ekrani — messenger ro'yxati ham, bildirishnoma/quick-
      // action ham AYNI VoiceChatScreen'ni ochadi (Parvoz ko'k dizayn, to'liq
      // funksiya: ovoz/matn/video/rasm/hujjat). Avval bu yerda ChatDetailScreen
      // (kamroq imkoniyatli) ochilib, boshqa joyda VoiceChatScreen — "ikki xil
      // UI (biri yashil)" edi.
      pageBuilder: (context, state) =>
          _slidePage(VoiceChatScreen(childId: state.pathParameters['id']!)),
    ),
    GoRoute(
      path: AppRoutes.appRestrictionsPattern,
      pageBuilder: (context, state) => _slidePage(
        AppRestrictionsScreen(childId: state.pathParameters['childId']!),
      ),
    ),
    GoRoute(
      path: AppRoutes.appLimitsPattern,
      pageBuilder: (context, state) => _slidePage(
        AppLimitsScreen(childId: state.pathParameters['childId']!),
      ),
    ),
    GoRoute(
      path: AppRoutes.controlPolicyPattern,
      pageBuilder: (context, state) => _slidePage(
        ControlPolicyScreen(childId: state.pathParameters['childId']!),
      ),
    ),
    GoRoute(
      path: AppRoutes.schedulesPattern,
      pageBuilder: (context, state) => _slidePage(
        SchedulesListScreen(childId: state.pathParameters['childId']!),
      ),
    ),
    GoRoute(
      path: AppRoutes.weeklyReportPattern,
      pageBuilder: (context, state) =>
          _slidePage(ReportsScreen(childId: state.pathParameters['childId']!)),
    ),
    GoRoute(
      // "Batafsil" → endi Reyting (leaderboard). Avval ChildAchievementsScreen
      // edi; route path o'zgarmadi (dashboard navigatsiyasi shu).
      path: AppRoutes.childAchievementsPattern,
      pageBuilder: (context, state) => _slidePage(
        LeaderboardScreen(childId: state.pathParameters['childId']!),
      ),
    ),
    GoRoute(
      // Qadam batafsil — dashboard "Kunlik qadamlar" kartasidan.
      path: AppRoutes.stepsDetailPattern,
      pageBuilder: (context, state) => _slidePage(
        StepsDetailScreen(childId: state.pathParameters['childId']!),
      ),
    ),
    GoRoute(
      // Streak batafsil — dashboard "Kunlik rivojlanish" kartasidan.
      path: AppRoutes.streakDetailPattern,
      pageBuilder: (context, state) => _slidePage(
        StreakDetailScreen(childId: state.pathParameters['childId']!),
      ),
    ),
    GoRoute(
      // DON tarixi — reyting header'idagi tarix ikonasidan ochiladi.
      path: AppRoutes.donHistoryPattern,
      pageBuilder: (context, state) => _slidePage(
        DonHistoryScreen(childId: state.pathParameters['childId']!),
      ),
    ),
    GoRoute(
      path: AppRoutes.sosAlerts,
      pageBuilder: (context, state) => _slidePage(const SosAlertsListScreen()),
    ),
    GoRoute(
      path: AppRoutes.photoRequestsPattern,
      pageBuilder: (context, state) => _slidePage(
        PhotoRequestsListScreen(childId: state.pathParameters['childId']!),
      ),
    ),
    GoRoute(
      path: AppRoutes.feedbackInboxPattern,
      pageBuilder: (context, state) => _slidePage(
        FeedbackInboxScreen(childId: state.pathParameters['childId']!),
      ),
    ),
    GoRoute(
      path: AppRoutes.pairRequestsPattern,
      pageBuilder: (context, state) => _slidePage(
        PairRequestsScreen(childId: state.pathParameters['childId']!),
      ),
    ),

    // Parvoz School — maktab bo'limi (taklif kodi, davomat, e'lonlar,
    // erta ketish, to'lovlar). Backend'da bo'lim yo'q bo'lsa sahifalar
    // "hozircha mavjud emas" deydi; kirish nuqtalari esa yashirin.
    GoRoute(
      path: AppRoutes.schoolLink,
      pageBuilder: (context, state) => _slidePage(
        SchoolLinkScreen(initialCode: state.uri.queryParameters['code']),
        key: state.pageKey,
      ),
    ),
    GoRoute(
      path: AppRoutes.schoolAnnouncements,
      pageBuilder: (context, state) {
        // Push matni faqat ilova ichidan (`extra`) — URL'dan emas.
        final preview = state.extra is SchoolAnnouncementPreview
            ? state.extra! as SchoolAnnouncementPreview
            : null;
        return _slidePage(
          SchoolAnnouncementsScreen(
            focusId: state.uri.queryParameters['focus'],
            focusTitle: preview?.title,
            focusBody: preview?.body,
          ),
          key: state.pageKey,
        );
      },
    ),
    GoRoute(
      path: AppRoutes.schoolAnnouncementPattern,
      pageBuilder: (context, state) => _slidePage(
        SchoolAnnouncementScreen(
          announcementId: state.pathParameters['announcementId']!,
          initial: state.extra is SchoolAnnouncement
              ? state.extra! as SchoolAnnouncement
              : null,
        ),
        key: state.pageKey,
      ),
    ),
    GoRoute(
      path: AppRoutes.schoolPayments,
      pageBuilder: (context, state) => _slidePage(
        SchoolPaymentsScreen(
          focusVerificationId: state.uri.queryParameters['verification'],
        ),
        key: state.pageKey,
      ),
    ),
    GoRoute(
      path: AppRoutes.schoolEarlyExits,
      pageBuilder: (context, state) =>
          _slidePage(const SchoolEarlyExitsScreen(), key: state.pageKey),
    ),
    GoRoute(
      path: AppRoutes.schoolContacts,
      pageBuilder: (context, state) => _slidePage(
        SchoolContactsScreen(studentId: state.uri.queryParameters['student']),
        key: state.pageKey,
      ),
    ),
    GoRoute(
      path: AppRoutes.schoolContactPattern,
      pageBuilder: (context, state) => _slidePage(
        SchoolContactScreen(
          staffId: state.pathParameters['staffId']!,
          studentId: state.uri.queryParameters['student'] ?? '',
        ),
        key: state.pageKey,
      ),
    ),
    GoRoute(
      path: AppRoutes.schoolStudentPattern,
      pageBuilder: (context, state) => _slidePage(
        SchoolStudentScreen(studentId: state.pathParameters['studentId']!),
        key: state.pageKey,
      ),
    ),
    GoRoute(
      path: AppRoutes.schoolThreadPattern,
      pageBuilder: (context, state) => _slidePage(
        SchoolThreadScreen(threadId: state.pathParameters['threadId']!),
        key: state.pageKey,
      ),
    ),
    GoRoute(
      path: AppRoutes.schoolAttendancePattern,
      pageBuilder: (context, state) => _slidePage(
        SchoolAttendanceScreen(
          studentId: state.pathParameters['studentId']!,
          month: state.uri.queryParameters['month'],
        ),
        key: state.pageKey,
      ),
    ),

    // Growth (kunlik testlar) — ota-ona ko'rinishi.
    GoRoute(
      path: AppRoutes.growthPattern,
      pageBuilder: (context, state) => _slidePage(
        GrowthScreen(childId: state.pathParameters['childId']!),
        key: state.pageKey,
      ),
    ),

    // Kelajak (qiziqishlar va kelajak yo'nalishlari) — ota-ona ko'rinishi.
    GoRoute(
      path: AppRoutes.kelajakPattern,
      pageBuilder: (context, state) => _slidePage(
        KelajakScreen(childId: state.pathParameters['childId']!),
        key: state.pageKey,
      ),
    ),
  ];
}
