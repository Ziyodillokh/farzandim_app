// School Mode (TZ U57) — faqat rahbar sessiyasiga (`403 MOBILE_LEADER_ONLY`):
// - `GET /school-mode/overview` — holat;
// - `POST /school-mode/emergency` — favqulodda rejimni yoqish: qayta tasdiqSIZ (tezlik muhim — ilovada 3 soniya bosib
//   turish), `Idempotency-Key` bilan (javobi yo'qolsa — o'sha kalit bilan qayta);
// - `POST /school-mode/emergency/off` — «Qaytarish»: qayta tasdiq bilan (haqiqiy favqulodda holatni bekor qiladi).
// Ota-onalarga xabar so'rovda yo'q (sxema: `scope`, `classIds`, `reason`) — yoqilgandan keyin ilova e'lon taklif qiladi.

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/leader/domain/school_mode.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class SchoolModeRepository {
  SchoolModeRepository(this._api);

  static const _base = '/school/school-mode';

  final ApiClient _api;

  Future<SchoolModeOverview> overview() async =>
      SchoolModeOverview.fromJson(jsonObject(await _api.get('$_base/overview'), 'overview'));

  /// Butun maktab bo'yicha. [submissionKey] — shu bosib turish uchun kalit; tarmoq xatosidan keyin o'shasi beriladi.
  Future<EmergencyState> turnOn({required String reason, required String submissionKey}) async =>
      EmergencyState.fromJson(
        jsonObject(
          await _api.post(
            '$_base/emergency',
            data: {'scope': 'SCHOOL', 'reason': reason},
            idempotencyKey: submissionKey,
          ),
          'emergency',
        ),
      );

  /// PIN / barmoq izi bilan (oyna yopilsa — [StepUpCancelledFailure], so'rov ketmaydi).
  Future<EmergencyState> turnOff() async =>
      EmergencyState.fromJson(jsonObject(await _api.post('$_base/emergency/off', stepUp: true), 'emergency'));
}

final schoolModeRepositoryProvider = Provider<SchoolModeRepository>(
  (ref) => SchoolModeRepository(ref.watch(parvozCoreProvider).api),
);

/// «Boshqaruv» (D10) va «Favqulodda» (D11); «Yangi xodim» sinflar ro'yxatini ham shundan oladi.
final AutoDisposeFutureProvider<SchoolModeOverview> schoolModeOverviewProvider =
    FutureProvider.autoDispose<SchoolModeOverview>((ref) => ref.watch(schoolModeRepositoryProvider).overview());
