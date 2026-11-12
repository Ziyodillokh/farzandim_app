// ─────────────────────────────────────────────────────────────────────
// RestrictionsSyncService — Schedule + AppLimit unified sync
// (Sprint 4.4.25)
// ─────────────────────────────────────────────────────────────────────
//
// 2 ta Backend manba'sini birlashtirib SharedPreferences'ga yozadi:
//
//   1. **Schedule** (`AppSchedulePolicy`, vaqt-window BLOCK/ALLOW)
//      Misol: 21:00–07:00 → barcha apps BLOCK
//      Native plugin'ga: `blocked_packages = "*"` (wildcard)
//
//   2. **AppLimit** (per-package quota)
//      Misol: com.youtube → 15 min/kun, com.tiktok → block
//      Native plugin'ga:
//        - dailyLimitMs == 0 → `blocked_packages` ga packageName qo'shish
//        - dailyLimitMs > 0  → `limits` ga `packageName:minutes` formatda
//
// Sync trigger'lar:
//   - Pairing tugagach `start(childId)`
//   - Har 15 soniyada Timer.periodic (background safety net)
//   - WS `app_limit:created/updated/deleted` event paytida `sync()` (public)
//   - WS `schedule:created/updated/deleted` event paytida `sync()` (public)
//
// Faqat Android: prefs'ni native RestrictionService o'qiydi va paket
// nomlari Android'niki. iOS'da — IosRestrictionsSyncService (provider tanlaydi).

import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:farzandim_child/features/app_restrictions/data/repositories/backend_app_limit_repository.dart';
import 'package:farzandim_child/features/app_restrictions/data/repositories/backend_device_policy_repository.dart';
import 'package:farzandim_child/features/app_restrictions/data/services/restriction_plan.dart';
import 'package:farzandim_child/features/app_restrictions/data/services/restrictions_sync.dart';
import 'package:farzandim_child/features/app_restrictions/data/services/school_zone.dart';
import 'package:farzandim_child/features/schedules/data/models/schedule.dart';
import 'package:farzandim_child/features/schedules/data/repositories/backend_routine_repository.dart';
import 'package:farzandim_child/features/schedules/data/repositories/backend_schedule_repository.dart';

class RestrictionsSyncService implements RestrictionsSync {
  RestrictionsSyncService({
    required BackendScheduleRepository scheduleRepo,
    required BackendAppLimitRepository appLimitRepo,
    required BackendRoutineRepository routineRepo,
    required BackendDevicePolicyRepository devicePolicyRepo,
  }) : _scheduleRepo = scheduleRepo,
       _appLimitRepo = appLimitRepo,
       _routineRepo = routineRepo,
       _devicePolicyRepo = devicePolicyRepo;

  static const _prefsKeyBlocked = 'restriction.blocked_packages';
  static const _prefsKeyLimits = 'restriction.limits';
  static const _prefsKeyBlockUnknown = 'restriction.block_unknown_sources';

  /// "Barcha ilovalarni blokla" ning oxirgi ma'lum qiymati. Qurilma-siyosati
  /// so'rovi tarmoq xatosida `null` qaytarsa shu keshdan o'qiladi.
  static const _prefsKeyBlockAllCache = 'restriction.block_all_apps_cache';

  /// Oxirgi muvaffaqiyatli reja (oflaynda qayta qo'llanadi).
  static const _prefsKeyPlan = 'restriction.plan_cache';

  /// Maktab bloki (native overlay va toifa bo'yicha blok o'qiydi).
  static const _prefsKeySchoolPackages = 'restriction.school_packages';
  static const _prefsKeySchoolCategories = 'restriction.school_categories';
  static const _prefsKeySchoolAllowed = 'restriction.school_allowed';
  static const _prefsKeySchoolUntil = 'restriction.school_until';

  /// Background periodic sync oralig'i (soniya). Bloklar/limitlar shu muddatda
  /// kuchga kiradi (native poll — har 1 sek — allaqachon tez).
  static const _syncIntervalSeconds = 15;

  final BackendScheduleRepository _scheduleRepo;
  final BackendAppLimitRepository _appLimitRepo;
  final BackendRoutineRepository _routineRepo;
  final BackendDevicePolicyRepository _devicePolicyRepo;
  Timer? _syncTimer;
  String? _childId;

  /// Sync boshlash. Pairing tugagandan keyin chaqiriladi.
  /// Har [_syncIntervalSeconds] soniyada `_syncNow()` chaqiradi (background
  /// safety net).
  @override
  void start({required String childId}) {
    _childId = childId;
    _syncTimer?.cancel();

    debugPrint('RestrictionsSync: start $childId');

    unawaited(_syncNow());
    // 15 sek — background isolate'da WS yo'q, shu sababli periodic asosiy
    // manba. Blok/limit va vaqt-oyna (schedule) o'zgarishi shu muddatda kuchga
    // kiradi. Avval 30 sek edi → "real-time bloklash ba'zida kechikadi"
    // muammosi (ayniqsa jadval BLOCK oynasi boshlanishi/tugashida). 15 sek —
    // sezilarli tezroq, native nozik blok-servisga tegilmaydi. Foreground'da
    // WS event darhol sync qiladi.
    _syncTimer = Timer.periodic(
      const Duration(seconds: _syncIntervalSeconds),
      (_) => unawaited(_syncNow()),
    );
  }

  /// WS event handler'lar uchun public — `app_limit:*` yoki `schedule:*`
  /// kelganda darhol refresh.
  @override
  Future<void> sync() => _syncNow();

  Future<void> _syncNow() async {
    if (_childId == null) return;
    try {
      final prefs = await SharedPreferences.getInstance();
      final fetched = await _fetchPlan(prefs);
      if (fetched != null) {
        await prefs.setString(_prefsKeyPlan, fetched.plan.toJsonString());
        // "Notanish manbalardan ilovalar" — xato bo'lsa eski qiymat saqlanadi.
        if (fetched.blockUnknown != null) {
          await prefs.setBool(_prefsKeyBlockUnknown, fetched.blockUnknown!);
        }
      }
      // ⛔ FAIL-CLOSED: tarmoq bo'lmasa OXIRGI reja hozirgi vaqtga qayta
      // qo'llanadi (dars oynasi oflaynda ham boshlanadi). Reja hech qachon
      // olinmagan bo'lsa — prefs'ga umuman tegmaymiz (eski bloklar qoladi).
      final plan =
          fetched?.plan ??
          RestrictionPlan.tryFromJson(prefs.getString(_prefsKeyPlan));
      if (plan == null) {
        debugPrint(
          'RestrictionsSync: tarmoq yo\'q va reja keshi yo\'q — prefs o\'zgarmadi',
        );
        return;
      }
      await _apply(prefs, plan, offline: fetched == null);
    } catch (e) {
      debugPrint('RestrictionsSync xato: $e');
    }
  }

  /// Tarmoqdan reja. Uch asosiy ro'yxatdan biri kelmasa — `null` ("bilmayman",
  /// "cheklov yo'q" EMAS). Qurilma siyosati alohida yiqilsa — keshdan.
  Future<({RestrictionPlan plan, bool? blockUnknown})?> _fetchPlan(
    SharedPreferences prefs,
  ) async {
    final results = await Future.wait([
      _scheduleRepo.getSchedules(_childId!),
      _appLimitRepo.getLimits(_childId!),
      _routineRepo.getRoutines(_childId!),
    ]);
    final policies = results[0] as List<AppSchedulePolicy>?;
    final limits = results[1] as List<AppLimit>?;
    final routines = results[2] as List<Schedule>?;
    if (policies == null || limits == null || routines == null) return null;

    // Qurilma siyosati (blockUnknownSources + blockAllApps) — bitta so'rov.
    // Yiqilsa `null` — "barchasini blokla" oxirgi ma'lum qiymati keshdan.
    final policy = await _devicePolicyRepo.getDevicePolicy(_childId!);
    final fetchedBlockAll = policy.blockAllApps;
    if (fetchedBlockAll != null) {
      await prefs.setBool(_prefsKeyBlockAllCache, fetchedBlockAll);
    }
    final blockAll =
        fetchedBlockAll ?? (prefs.getBool(_prefsKeyBlockAllCache) ?? false);

    // AppLimit: to'liq blok (dailyLimitMs == 0) va vaqt cheklovi.
    final fullBlocks = <String>[];
    final limitEntries = <String>[];
    for (final l in limits) {
      if (!l.isActive) continue;
      if (l.isFullBlock) {
        fullBlocks.add(l.packageName);
      } else if (l.dailyLimitMinutes > 0) {
        limitEntries.add('${l.packageName}:${l.dailyLimitMinutes}');
      }
    }
    return (
      plan: RestrictionPlan(
        fullBlocks: fullBlocks,
        limitEntries: limitEntries,
        policies: policies,
        routines: routines,
        blockAll: blockAll,
        fetchedAt: DateTime.now(),
      ),
      blockUnknown: policy.blockUnknownSources,
    );
  }

  /// Rejani hozirgi vaqtga qo'llab prefs'ga yozadi (native RestrictionService
  /// har soniyada o'qiydi). Maktab hududi talab qilinsa — qurilmaning o'zi
  /// aniqlaydi ([SchoolZone]).
  Future<void> _apply(
    SharedPreferences prefs,
    RestrictionPlan plan, {
    required bool offline,
  }) async {
    final now = DateTime.now();
    var insideZone = true;
    final zone = activeSchoolZone(plan, now);
    if (zone != null) {
      // Boshqa isolate (LocationService) yozgan nuqtani ko'rish uchun.
      await prefs.reload();
      final decision = decideZone(
        zone: zone,
        fix: SchoolZoneStore.readFix(prefs),
        memory: SchoolZoneStore.readMemory(prefs),
        now: now,
        locationOn: await _locationOn(),
      );
      await SchoolZoneStore.writeMemory(prefs, decision.memory);
      insideZone = decision.inside;
    }
    final outcome = applyPlan(plan, now, insideZone: insideZone);

    await prefs.setString(_prefsKeyBlocked, outcome.blocked.join(','));
    await prefs.setString(_prefsKeyLimits, outcome.limits.join(','));
    // Maktab bloki: overlay matni ("Dars vaqti", tugash vaqti, "Ruxsat so'rash"
    // yo'q) va server ro'yxatiga hali tushmagan ilovani toifa bo'yicha bloklash.
    final school = outcome.school;
    await prefs.setString(
      _prefsKeySchoolPackages,
      school?.packages.join(',') ?? '',
    );
    await prefs.setString(
      _prefsKeySchoolCategories,
      school?.categories.join(',') ?? '',
    );
    await prefs.setString(
      _prefsKeySchoolAllowed,
      school?.allowedApps.join('\n') ?? '',
    );
    await prefs.setString(_prefsKeySchoolUntil, school?.until ?? '');

    debugPrint(
      'RestrictionsSync: offline=$offline policies=${plan.policies.length} '
      'limits=${plan.limitEntries.length} blocked=${outcome.blocked.length} '
      'school=${school != null} zone=${zone != null ? (insideZone ? 'ichida' : 'tashqarida') : '-'}',
    );
  }

  /// Joylashuv xizmati va ruxsati bormi (bilib bo'lmasa — bor deb, qaror
  /// nuqta yangiligiga tayanadi).
  static Future<bool> _locationOn() async {
    try {
      if (!await Geolocator.isLocationServiceEnabled()) return false;
      final permission = await Geolocator.checkPermission();
      return permission == LocationPermission.always ||
          permission == LocationPermission.whileInUse;
    } catch (_) {
      return true;
    }
  }

  @override
  void dispose() {
    _syncTimer?.cancel();
    _syncTimer = null;
  }
}
