// Rahbar «Hisobotlar»i va audit yo'llari (TZ U61) — faqat rahbar sessiyasiga (`403 MOBILE_LEADER_ONLY`):
// - `/leader/reports?period=WEEK|MONTH|QUARTER` — joriy davr (Toshkent kuni bo'yicha), `attendanceTrend` — oldingi teng
//   davrga nisbatan;
// - `/leader/audit` — sahifalab, kanal bo'yicha filtr (`MOBILE`, `PANEL`, `SYSTEM`) va «Sezgir» (`sensitive=true`). Xodim
//   bo'yicha filtr yo'q.
// Excel fayli serverda yasalmaydi — ilova joriy ko'rinishdan o'zi yasaydi (`report_export.dart`).

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_audit.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_report.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// Audit — bir sahifada nechta yozuv.
const int auditPageSize = 30;

class LeaderReportsRepository {
  LeaderReportsRepository(this._api);

  final ApiClient _api;

  Future<LeaderReport> report(ReportPeriod period) async => LeaderReport.fromJson(
    jsonObject(await _api.get('/school/leader/reports', query: {'period': period.wire}), 'report'),
    period,
  );

  /// [filter] — hammasi (yangisi birinchi), «Sezgir» yoki kanal bo'yicha.
  Future<LeaderPage<AuditEntry>> audit({AuditFilter filter = AuditFilter.all, int page = 1}) async {
    final channel = filter.channel;
    final wire = channel == null || channel == AuditChannel.unknown ? null : channel.wire;
    final json = jsonObject(
      await _api.get(
        '/school/leader/audit',
        query: {
          'channel': ?wire,
          if (filter.isSensitive) 'sensitive': 'true',
          'page': page,
          'limit': auditPageSize,
        },
      ),
      'audit',
    );
    return LeaderPage.fromJson(json, AuditEntry.fromJson);
  }
}

final leaderReportsRepositoryProvider = Provider<LeaderReportsRepository>(
  (ref) => LeaderReportsRepository(ref.watch(parvozCoreProvider).api),
);
