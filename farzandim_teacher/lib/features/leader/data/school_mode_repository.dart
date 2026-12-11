// School Mode (TZ U57) — faqat rahbar sessiyasiga (`403 MOBILE_LEADER_ONLY`):
// - `GET /school-mode/overview` — holat;
// - `POST /school-mode/emergency` — favqulodda rejimni yoqish: qayta tasdiqSIZ (tezlik muhim — ilovada 3 soniya bosib
//   turish), `Idempotency-Key` bilan (javobi yo'qolsa — o'sha kalit bilan qayta). Ixtiyoriy `parentMessage` — server
//   yoqilgandan keyin ota-onalarga shoshilinch e'lon yuboradi (yuborilmasa ham rejim yoqilgan, javobda natija);
// - `POST /school-mode/emergency/off` — «Qaytarish»: qayta tasdiq bilan (haqiqiy favqulodda holatni bekor qiladi);
// - `GET /school-mode/exceptions` — faol istisnolar; `POST /school-mode/exceptions/:id/revoke` — bekor qilish, qayta
//   tasdiq bilan (o'quvchi telefoni darhol cheklovga qaytadi). Istisno yaratish — panelda.

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_home.dart' show lenientList;
import 'package:farzandim_teacher/features/leader/domain/school_mode.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class SchoolModeRepository {
  SchoolModeRepository(this._api);

  static const _base = '/school/school-mode';

  final ApiClient _api;

  Future<SchoolModeOverview> overview() async =>
      SchoolModeOverview.fromJson(jsonObject(await _api.get('$_base/overview'), 'overview'));

  /// Butun maktab bo'yicha. [parentMessage] — ota-onalarga xabar (`null` — yuborilmaydi). [submissionKey] — shu bosib
  /// turish uchun kalit; tarmoq xatosidan keyin o'shasi beriladi.
  Future<EmergencyState> turnOn({required String reason, required String submissionKey, String? parentMessage}) async =>
      EmergencyState.fromJson(
        jsonObject(
          await _api.post(
            '$_base/emergency',
            data: {'scope': 'SCHOOL', 'reason': reason, 'parentMessage': ?parentMessage},
            idempotencyKey: submissionKey,
          ),
          'emergency',
        ),
      );

  /// PIN / barmoq izi bilan (oyna yopilsa — [StepUpCancelledFailure], so'rov ketmaydi).
  Future<EmergencyState> turnOff() async =>
      EmergencyState.fromJson(jsonObject(await _api.post('$_base/emergency/off', stepUp: true), 'emergency'));

  /// Faol istisnolar (eng tez tugaydigani birinchi).
  Future<List<ModeException>> exceptions() async =>
      lenientList(jsonObject(await _api.get('$_base/exceptions'), 'exceptions'), 'items', ModeException.fromJson);

  /// PIN / barmoq izi bilan. [submissionKey] — shu istisno uchun kalit (tarmoq xatosidan keyin o'shasi).
  Future<void> revokeException(String id, {required String submissionKey}) => _api.post(
    '$_base/exceptions/${Uri.encodeComponent(id)}/revoke',
    stepUp: true,
    idempotencyKey: submissionKey,
  );
}

final schoolModeRepositoryProvider = Provider<SchoolModeRepository>(
  (ref) => SchoolModeRepository(ref.watch(parvozCoreProvider).api),
);

/// «Boshqaruv» (D10) va «Favqulodda» (D11); «Yangi xodim» sinflar ro'yxatini ham shundan oladi.
final AutoDisposeFutureProvider<SchoolModeOverview> schoolModeOverviewProvider =
    FutureProvider.autoDispose<SchoolModeOverview>((ref) => ref.watch(schoolModeRepositoryProvider).overview());

/// «Istisnolar · N» sahifasi.
final AutoDisposeFutureProvider<List<ModeException>> modeExceptionsProvider =
    FutureProvider.autoDispose<List<ModeException>>((ref) => ref.watch(schoolModeRepositoryProvider).exceptions());
