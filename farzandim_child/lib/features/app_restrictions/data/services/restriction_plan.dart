// ─────────────────────────────────────────────────────────────────────
// RestrictionPlan — tarmoqdan olingan cheklovlar va ularni qo'llash
// ─────────────────────────────────────────────────────────────────────
//
// Reja = ota-ona limitlari, vaqt oynalari (AppSchedulePolicy), jadvallar
// (Routine, maktab School Mode jadvali ham) va "barchasini blokla". U har
// muvaffaqiyatli sync'da prefs'ga saqlanadi. Internet bo'lmasa OXIRGI reja
// hozirgi vaqtga QAYTA qo'llanadi — shu sabab bola aviarejimni yoqib dars
// boshlanishini chetlab o'ta olmaydi (avval oflaynda yangi oyna umuman
// boshlanmasdi, faqat eski bloklar saqlanardi).
//
// `applyPlan` — sof funksiya (vaqt va hudud qarori tashqaridan): testlanadi.

import 'dart:convert';

import 'package:flutter/foundation.dart';

import 'package:farzandim_child/features/schedules/data/models/schedule.dart';
import 'package:farzandim_child/features/schedules/data/models/school_mode_meta.dart';
import 'package:farzandim_child/features/schedules/data/repositories/backend_schedule_repository.dart';

const String kWildcardAll = '*';

@immutable
class RestrictionPlan {
  const RestrictionPlan({
    required this.fullBlocks,
    required this.limitEntries,
    required this.policies,
    required this.routines,
    required this.blockAll,
    required this.fetchedAt,
  });

  static RestrictionPlan? tryFromJson(String? raw) {
    if (raw == null || raw.isEmpty) return null;
    try {
      final json = jsonDecode(raw) as Map<String, dynamic>;
      return RestrictionPlan(
        fullBlocks: _strings(json['fullBlocks']),
        limitEntries: _strings(json['limitEntries']),
        policies: ((json['policies'] as List?) ?? const [])
            .map(
              (e) =>
                  AppSchedulePolicy.fromBackendJson(e as Map<String, dynamic>),
            )
            .toList(growable: false),
        routines: ((json['routines'] as List?) ?? const [])
            .map((e) => Schedule.fromBackendJson(e as Map<String, dynamic>))
            .toList(growable: false),
        blockAll: json['blockAll'] == true,
        fetchedAt: DateTime.tryParse('${json['fetchedAt']}') ?? DateTime(2000),
      );
    } catch (e) {
      debugPrint('RestrictionPlan: kesh o\'qilmadi ($e)');
      return null;
    }
  }

  /// To'liq bloklangan paketlar (kunlik limit 0).
  final List<String> fullBlocks;

  /// Vaqt cheklovlari "paket:daqiqa".
  final List<String> limitEntries;
  final List<AppSchedulePolicy> policies;
  final List<Schedule> routines;
  final bool blockAll;
  final DateTime fetchedAt;

  String toJsonString() => jsonEncode({
    'fullBlocks': fullBlocks,
    'limitEntries': limitEntries,
    'policies': [
      for (final p in policies)
        {
          'id': p.id,
          'name': p.name,
          'startTime': p.startTime,
          'endTime': p.endTime,
          'daysOfWeek': p.daysOfWeek,
          'action': p.action,
          'isActive': p.isActive,
        },
    ],
    'routines': [for (final r in routines) r.toBackendJson()],
    'blockAll': blockAll,
    'fetchedAt': fetchedAt.toUtc().toIso8601String(),
  });

  static List<String> _strings(Object? raw) =>
      raw is List ? raw.map((e) => '$e').toList(growable: false) : const [];
}

/// Dars vaqtidagi maktab bloki (overlay matni va toifa bo'yicha blok uchun).
@immutable
class SchoolBlock {
  const SchoolBlock({
    required this.packages,
    required this.categories,
    required this.allowedApps,
    required this.until,
  });

  final Set<String> packages;
  final Set<String> categories;

  /// Ruxsat etilgan ilovalar nomi — kichik harfda, bo'shliqlar yig'ilgan.
  final Set<String> allowedApps;

  /// Blok tugash vaqti "HH:MM".
  final String until;
}

@immutable
class RestrictionOutcome {
  const RestrictionOutcome({
    required this.blocked,
    required this.limits,
    this.school,
  });

  final Set<String> blocked;
  final List<String> limits;

  /// `null` — hozir maktab bloki yo'q (dars emas, hududdan tashqarida va h.k.).
  final SchoolBlock? school;
}

/// Maktab jadvali faqat olingan kunida amal qiladi: server uni shu kun uchun
/// hisoblaydi (bayram, istisno, favqulodda holat). Uzoq oflayn telefonda
/// o'tgan haftaning jadvali shu hafta kunida qayta yoqilmasin.
bool _isPlanDay(RestrictionPlan plan, DateTime now) {
  final fetched = plan.fetchedAt.toLocal();
  final today = now.toLocal();
  return fetched.year == today.year &&
      fetched.month == today.month &&
      fetched.day == today.day;
}

/// Hozir faol va hudud talab qiladigan maktab jadvalining hududi (yo'q — null).
SchoolZone? activeSchoolZone(RestrictionPlan plan, DateTime now) {
  if (!_isPlanDay(plan, now)) return null;
  for (final r in plan.routines) {
    if (r.isSchoolMode &&
        isRoutineActive(r, now) &&
        r.schoolMode?.zone != null) {
      return r.schoolMode!.zone;
    }
  }
  return null;
}

/// Rejani hozirgi vaqtga qo'llash. [insideZone] — hudud qarori (hudud talab
/// qilinmasa e'tiborga olinmaydi).
RestrictionOutcome applyPlan(
  RestrictionPlan plan,
  DateTime now, {
  bool insideZone = true,
}) {
  final blocked = <String>{...plan.fullBlocks};
  if (plan.blockAll || isWindowBlocked(plan.policies, now)) {
    blocked.add(kWildcardAll);
  }
  final schoolPackages = <String>{};
  final categories = <String>{};
  final allowed = <String>{};
  String? until;
  final schoolToday = _isPlanDay(plan, now);
  for (final r in plan.routines) {
    if (!isRoutineActive(r, now)) continue;
    if (r.isSchoolMode) {
      if (!schoolToday) continue;
      final meta = r.schoolMode;
      if (meta?.zone != null && !insideZone) continue;
      schoolPackages.addAll(r.blockedApps);
      categories.addAll(meta?.blockedCategories ?? const []);
      allowed.addAll((meta?.allowedApps ?? const []).map(normalizeAppName));
      final end = _hhmm(r.endHour, r.endMinute);
      if (until == null || end.compareTo(until) > 0) until = end;
    }
    blocked.addAll(r.blockedApps);
  }
  final school = until == null
      ? null
      : SchoolBlock(
          packages: schoolPackages,
          categories: categories,
          allowedApps: allowed,
          until: until,
        );
  return RestrictionOutcome(
    blocked: blocked,
    limits: plan.limitEntries,
    school: school,
  );
}

/// Ilova nomini solishtirish uchun (server bilan bir xil: kichik harf, bo'shliqlar).
String normalizeAppName(String name) =>
    name.trim().toLowerCase().replaceAll(RegExp(r'\s+'), ' ');

/// Jadval hozir faolmi: yoqilgan, bugungi kun va vaqt oynasi ichida.
bool isRoutineActive(Schedule r, DateTime now) {
  if (!r.isActive) return false;
  if (!r.weekdays.any((w) => w.index + 1 == now.weekday)) return false;
  return isInWindow(
    now.hour * 60 + now.minute,
    r.startHour * 60 + r.startMinute,
    r.endHour * 60 + r.endMinute,
  );
}

/// Hozir ota-onaning BLOCK vaqt oynasi ichidami.
bool isWindowBlocked(List<AppSchedulePolicy> policies, DateTime now) {
  final nowMinutes = now.hour * 60 + now.minute;
  for (final p in policies) {
    if (!p.isActive || p.action != 'BLOCK') continue;
    if (!p.daysOfWeek.contains(now.weekday)) continue;
    final start = _parseHhMm(p.startTime);
    final end = _parseHhMm(p.endTime);
    if (start == null || end == null) continue;
    if (isInWindow(nowMinutes, start, end)) return true;
  }
  return false;
}

/// Vaqt oynasi ichidami (kechadan ertalabga o'tuvchi oyna ham).
bool isInWindow(int nowMinutes, int startMin, int endMin) {
  if (startMin == endMin) return false;
  if (startMin < endMin) return nowMinutes >= startMin && nowMinutes < endMin;
  return nowMinutes >= startMin || nowMinutes < endMin;
}

int? _parseHhMm(String hhmm) {
  final parts = hhmm.split(':');
  if (parts.length != 2) return null;
  final h = int.tryParse(parts[0]);
  final m = int.tryParse(parts[1]);
  if (h == null || m == null) return null;
  return h * 60 + m;
}

String _hhmm(int h, int m) =>
    '${h.toString().padLeft(2, '0')}:${m.toString().padLeft(2, '0')}';
