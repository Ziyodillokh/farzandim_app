// «Sababli» arizalar (TZ U35): ro'yxat, qaror va «ma'lumotnoma ko'rildi» — sinf rahbari (`attendance.correct`).
// Qaror va belgi javobi — to'liq xodim ko'rinishi (ismlar bilan).

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/attendance/common/json_fields.dart';
import 'package:farzandim_teacher/features/attendance/domain/absence_notice.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class AbsenceNoticeRepository {
  AbsenceNoticeRepository(this._api);

  final ApiClient _api;

  /// Kutilayotganlar birinchi, keyin eng yangilari (telefonda — so'nggi 14 kunda tugaganlar ham).
  Future<List<AbsenceNotice>> list() async =>
      jsonItems(await _api.get('/school/attendance/absence-notices'), 'absence notices', AbsenceNotice.fromJson);

  /// Qaror qilingan bo'lsa — `409 CONFLICT`; rad etishda sabab bo'lmasa — `400 rejectReason`.
  Future<AbsenceNotice> decide(String id, AbsenceNoticeDecision decision) async {
    final data = await _api.post(
      '/school/attendance/absence-notices/${Uri.encodeComponent(id)}/decision',
      data: decision.toJson(),
    );
    return AbsenceNotice.fromJson(jsonMap(data, 'absence notice'));
  }

  /// «Ma'lumotnoma ko'rildi» (qayta bosish — o'zgarishsiz; rad etilganga — `409`).
  Future<AbsenceNotice> markCertificateSeen(String id) async {
    final data = await _api.post('/school/attendance/absence-notices/${Uri.encodeComponent(id)}/certificate');
    return AbsenceNotice.fromJson(jsonMap(data, 'absence notice'));
  }
}

final absenceNoticeRepositoryProvider = Provider<AbsenceNoticeRepository>(
  (ref) => AbsenceNoticeRepository(ref.watch(parvozCoreProvider).api),
);
