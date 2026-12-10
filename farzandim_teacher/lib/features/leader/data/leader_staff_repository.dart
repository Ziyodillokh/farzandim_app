// «Xodimlar» (TZ U58) — faqat rahbar sessiyasiga. Ro'yxat va varaq — ikkala rahbar; yangi xodim, to'xtatish va qayta
// faollashtirish — faqat direktor (`staff.manage`); ilovadan chiqarish va ulanish kodi — ikkalasi (`staff.appAccess`,
// admin direktorga tegmaydi). Yozishlarning hammasi PIN / barmoq izi bilan (TZ U62). Javob shakli — docs/USTOZ-AUTH-API.md
// «Rahbar: xodimlar».

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_staff.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class LeaderStaffRepository {
  LeaderStaffRepository(this._api);

  static const _leader = '/school/leader/staff';
  static const _panel = '/school/staff';

  final ApiClient _api;

  static String _card(String id) => '$_leader/${Uri.encodeComponent(id)}';
  static String _access(String id) => '$_panel/${Uri.encodeComponent(id)}';

  Future<StaffDirectory> list() async => StaffDirectory.fromJson(jsonObject(await _api.get(_leader), 'staff'));

  Future<StaffCard> card(String id) async => StaffCard.fromJson(jsonObject(await _api.get(_card(id)), 'staff'));

  /// Yangi o'qituvchi / sinf rahbari + bir martalik ulanish kodi (server bitta javobda beradi; kod berilmasa — `null`,
  /// keyin varaqdan [issueCode]). [submissionKey] — shu forma uchun kalit: javobi yo'qolsa, o'sha kalit bilan qayta
  /// yuborilganda ikkinchi xodim yaratilmaydi.
  Future<CreatedStaff> create(StaffDraft draft, {required String submissionKey}) async {
    final data = jsonObject(
      await _api.post(_leader, data: draft.toJson(), stepUp: true, idempotencyKey: submissionKey),
      'created',
    );
    final staff = StaffCard.fromJson(data.requireObject('staff'));
    final activation = data['activation'];
    try {
      return (staff: staff, code: activation is Map ? InviteCode.fromJson(jsonObject(activation, 'activation')) : null);
    } on ProtocolFailure catch (failure) {
      // Xodim yaratilgan — xato ko'rsatilsa, rahbar uni qayta qo'shib qo'yadi. Kod varaqdan qayta olinadi.
      debugPrint('ustoz: activation unreadable — ${failure.detail}');
      return (staff: staff, code: null);
    }
  }

  /// «Vaqtincha to'xtatish» (1–300 belgi sabab): sessiyalari yopiladi, telefoni tozalanadi.
  Future<StaffCard> suspend(String id, String reason) async => StaffCard.fromJson(
    jsonObject(await _api.post('${_card(id)}/suspend', data: {'reason': reason}, stepUp: true), 'staff'),
  );

  Future<StaffCard> resume(String id) async =>
      StaffCard.fromJson(jsonObject(await _api.post('${_card(id)}/resume', stepUp: true), 'staff'));

  /// «Ilovadan chiqarish»: barcha telefon sessiyalari yopiladi. Natija — yopilgan sessiyalar soni.
  Future<int> revokeMobile(String id) async =>
      jsonObject(await _api.post('${_access(id)}/mobile-revoke', stepUp: true), 'revoke').requireInt('revoked');

  /// Yangi kod (oldingi ishlatilmagani bekor bo'ladi). Kod faqat shu javobda ko'rinadi.
  Future<InviteCode> issueCode(String id, {required String submissionKey}) async => InviteCode.fromJson(
    jsonObject(await _api.post('${_access(id)}/app-code', stepUp: true, idempotencyKey: submissionKey), 'code'),
  );
}

final leaderStaffRepositoryProvider = Provider<LeaderStaffRepository>(
  (ref) => LeaderStaffRepository(ref.watch(parvozCoreProvider).api),
);

/// «Xodimlar» (D12).
final AutoDisposeFutureProvider<StaffDirectory> leaderStaffListProvider = FutureProvider.autoDispose<StaffDirectory>(
  (ref) => ref.watch(leaderStaffRepositoryProvider).list(),
);

/// Xodim varag'i (D13).
final AutoDisposeFutureProviderFamily<StaffCard, String> leaderStaffCardProvider = FutureProvider.autoDispose
    .family<StaffCard, String>((ref, id) => ref.watch(leaderStaffRepositoryProvider).card(id));
