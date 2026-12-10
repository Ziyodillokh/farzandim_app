// Rahbar «Hisobotlar»i va audit yo'llari (TZ U61) — faqat rahbar sessiyasiga (`403 MOBILE_LEADER_ONLY`):
// - `/leader/reports?period=WEEK|MONTH|QUARTER` — joriy davr (Toshkent kuni bo'yicha);
// - `/leader/audit` — sahifalab, kanal bo'yicha filtr (`MOBILE`, `PANEL`, `SYSTEM`). Xodim bo'yicha filtr yo'q.
// Excel fayli serverda yasalmaydi (eksport yo'li yo'q) — ilovada ham hozircha yo'q.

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

  /// [channel] `null` — hammasi (yangisi birinchi).
  Future<LeaderPage<AuditEntry>> audit({AuditChannel? channel, int page = 1}) async {
    final wire = channel == null || channel == AuditChannel.unknown ? null : channel.wire;
    final json = jsonObject(
      await _api.get('/school/leader/audit', query: {'channel': ?wire, 'page': page, 'limit': auditPageSize}),
      'audit',
    );
    return LeaderPage.fromJson(json, AuditEntry.fromJson);
  }
}

final leaderReportsRepositoryProvider = Provider<LeaderReportsRepository>(
  (ref) => LeaderReportsRepository(ref.watch(parvozCoreProvider).api),
);
