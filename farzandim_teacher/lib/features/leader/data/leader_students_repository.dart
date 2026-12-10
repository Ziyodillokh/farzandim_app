// O'quvchi kartasi (TZ U59) — faqat rahbar sessiyasiga: `GET /leader/students/:id` va kartani bloklash
// (`POST /cards/:id/block`, PIN / barmoq izi bilan — TZ U62). Bloklangan karta kioskda darhol rad etiladi; allaqachon
// bloklangan kartani qayta bloklash xato emas (server o'sha holatni qaytaradi).

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_student.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class LeaderStudentsRepository {
  LeaderStudentsRepository(this._api);

  final ApiClient _api;

  Future<LeaderStudent> student(String id) async => LeaderStudent.fromJson(
    jsonObject(await _api.get('/school/leader/students/${Uri.encodeComponent(id)}'), 'student'),
  );

  /// [submissionKey] — shu bloklash uchun kalit (tarmoq xatosidan keyin o'shasi).
  Future<StudentCardInfo> blockCard(String cardId, CardBlockChoice choice, {required String submissionKey}) async =>
      StudentCardInfo.fromJson(
        jsonObject(
          await _api.post(
            '/school/cards/${Uri.encodeComponent(cardId)}/block',
            data: choice.toJson(),
            stepUp: true,
            idempotencyKey: submissionKey,
          ),
          'card',
        ),
      );
}

final leaderStudentsRepositoryProvider = Provider<LeaderStudentsRepository>(
  (ref) => LeaderStudentsRepository(ref.watch(parvozCoreProvider).api),
);

/// O'quvchi kartasi (D15).
final AutoDisposeFutureProviderFamily<LeaderStudent, String> leaderStudentProvider = FutureProvider.autoDispose
    .family<LeaderStudent, String>((ref, id) => ref.watch(leaderStudentsRepositoryProvider).student(id));
