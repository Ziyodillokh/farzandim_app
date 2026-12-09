// Erta ketish (TZ U32): bugungi so'rovlar (sinf rahbari sinflari) va qaror. Qaror — qayta tasdiqli yo'l (U62):
// `ApiClient` avval PIN / barmoq izi oynasini ochadi, so'ng qurilma kaliti bilan imzolaydi; xodim oynani yopsa —
// `StepUpCancelledFailure` (so'rov ketmaydi).

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/attendance/common/json_fields.dart';
import 'package:farzandim_teacher/features/attendance/domain/early_exit.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class EarlyExitRepository {
  EarlyExitRepository(this._api);

  final ApiClient _api;

  /// Bugungi so'rovlar (telefonda server faqat bugungini beradi), eng yangisi birinchi.
  Future<List<EarlyExit>> today() async =>
      jsonItems(await _api.get('/school/attendance/early-exits'), 'early exits', EarlyExit.fromJson);

  /// Qaror; javob [request] ga qo'shiladi. `409 CONFLICT` — allaqachon hal qilingan; `403 MOBILE_DATE_LIMIT` — eski
  /// (bugungi emas) so'rov, faqat panelda.
  Future<EarlyExit> decide(EarlyExit request, EarlyExitDecision decision) async {
    final data = await _api.post(
      '/school/attendance/early-exits/${Uri.encodeComponent(request.id)}/decision',
      data: decision.toJson(),
      stepUp: true,
    );
    return request.withDecision(jsonMap(data, 'early exit decision'));
  }
}

final earlyExitRepositoryProvider = Provider<EarlyExitRepository>(
  (ref) => EarlyExitRepository(ref.watch(parvozCoreProvider).api),
);
