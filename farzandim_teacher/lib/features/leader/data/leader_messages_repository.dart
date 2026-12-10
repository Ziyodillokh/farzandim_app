// Rahbar «Xabarlar»i yo'llari (TZ U55, U56) — faqat rahbar sessiyasiga (`403 MOBILE_LEADER_ONLY`):
// - `/leader/escalations` — ustoz bildirgan suhbatlar, faqat direktor (admin — `403`): ro'yxat, ko'rish, javob, ✓;
// - `/leader/announcements` — e'lonlar: ro'yxat (`messages.view`), yuborishdan oldin qamrov (`/reach`, oddiy GET) va
//   yuborish (qayta tasdiq bilan, TZ U62).
// Rahbarga to'g'ridan-to'g'ri yozilgan suhbatlar — ustozniki bilan bir xil `/parent-threads` (`messages` moduli).

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/leader/domain/announcement_reach.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_announcement.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_escalation.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

/// E'lon yuborildi. `announcement` — server javobi; o'qib bo'lmasa `null` (e'lon baribir ketgan — qayta yuborilmasin).
typedef SentAnnouncement = ({Announcement? announcement});

class LeaderMessagesRepository {
  LeaderMessagesRepository(this._api);

  static const _escalations = '/school/leader/escalations';
  static const _announcements = '/school/leader/announcements';

  final ApiClient _api;

  static String _escalation(String id) => '$_escalations/${Uri.encodeComponent(id)}';

  /// [query] — holat va qidiruv (D06 lupa: o'quvchi, sinf, ustoz yoki ota-ona ismi; server 2 belgidan kamini rad etadi).
  Future<LeaderPage<Escalation>> escalations({required ThreadQuery query, int page = 1}) async => escalationPage(
    jsonObject(
      await _api.get(
        _escalations,
        query: {'status': query.filter.wire, 'page': page, 'search': ?query.term},
      ),
      'escalations',
    ),
  );

  /// Menyu nishoni uchun: ochiq bildirilgan suhbatlar soni (`counts.open`; bitta qator so'raladi).
  Future<int> openEscalationCount() async {
    final json = jsonObject(await _api.get(_escalations, query: {'status': 'OPEN', 'limit': 1}), 'escalations');
    final open = json.requireObject('counts').requireInt('open');
    if (open < 0) throw const ProtocolFailure('counts.open: non-negative count expected');
    return open;
  }

  Future<EscalationDetail> escalation(String id) async =>
      EscalationDetail.fromJson(jsonObject(await _api.get(_escalation(id)), 'escalation'));

  /// Direktor javobi: ota-onaga va ustozga ko'rinadi. Takror yuborish (o'sha [clientMessageId]) ikkinchi xabar yaratmaydi.
  Future<EscalationDetail> reply(String id, String body, {required String clientMessageId}) async =>
      EscalationDetail.fromJson(
        jsonObject(
          await _api.post('${_escalation(id)}/messages', data: {'body': body, 'clientMessageId': clientMessageId}),
          'escalation',
        ),
      );

  /// «Hal qilindi» (✓). Qayta ochish — faqat ustozda.
  Future<EscalationDetail> resolve(String id) async =>
      EscalationDetail.fromJson(jsonObject(await _api.post('${_escalation(id)}/resolve'), 'escalation'));

  Future<LeaderPage<Announcement>> announcements({int page = 1}) async => announcementPage(
    jsonObject(await _api.get(_announcements, query: {'page': page, 'limit': announcementPageSize}), 'announcements'),
  );

  /// Tasdiq varag'i uchun: e'lon kimga yetadi va qachon ketadi (qayta tasdiqsiz; yuborishni to'xtatmaydi).
  Future<AnnouncementReach> reach(AnnouncementAudience audience) async => AnnouncementReach.fromJson(
    jsonObject(await _api.get('$_announcements/reach', query: audience.toQuery()), 'reach'),
  );

  /// Bitta e'lon uchun kalit: javobi kelmay qolgan e'lon shu kalit bilan qayta yuborilsa, server uni ikkinchi marta
  /// yubormaydi (saqlangan javobni qaytaradi).
  static String newSubmissionKey() => newIdempotencyKey();

  /// PIN / barmoq izi bilan tasdiqlanadi (oyna yopilsa — [StepUpCancelledFailure], so'rov ketmaydi). [submissionKey] —
  /// shu qoralama uchun saqlangan kalit ([newSubmissionKey]); qayta urinishda o'shasi beriladi.
  Future<SentAnnouncement> send(AnnouncementDraft draft, {required String submissionKey}) async {
    final data = await _api.post(_announcements, data: draft.toJson(), stepUp: true, idempotencyKey: submissionKey);
    try {
      return (announcement: Announcement.fromJson(jsonObject(data, 'announcement')));
    } on ProtocolFailure catch (failure) {
      // E'lon serverda yaratilgan — xato ko'rsatilsa, rahbar uni qayta yuborib qo'yadi. Matn jurnalga yozilmaydi.
      debugPrint('ustoz: announcement response unreadable — ${failure.detail}');
      return (announcement: null);
    }
  }
}

/// Xato serverda shu kalit bo'yicha saqlanadimi (400, 404, 409, 422): o'sha kalit bilan qayta yuborilsa, o'sha xato
/// qaytadi — tuzatilgan e'lon yangi kalit bilan ketishi kerak. «Hali bajarilmoqda» (`IDEMPOTENCY_IN_PROGRESS`) saqlanmaydi
/// (asl so'rov tugashi kutiladi); 403, 5xx va tarmoq xatosida kalit bo'shaydi yoki natija noma'lum — o'shasi qoladi.
bool needsNewSubmissionKey(ApiFailure failure) => switch (failure) {
  ValidationFailure() => true,
  RequestFailure(code: idempotencyInProgress) => false,
  RequestFailure(:final statusCode) => const {400, 404, 409, 422}.contains(statusCode),
  _ => false,
};

/// Javob kelmadi yoki natija noma'lum: e'lon serverda yaratilgan bo'lishi mumkin.
bool announcementOutcomeUnknown(ApiFailure failure) => switch (failure) {
  NetworkFailure() => true,
  RequestFailure(code: idempotencyInProgress) => true,
  RequestFailure(:final isServerError) => isServerError,
  _ => false,
};

/// Server: shu kalitli asl so'rov hali bajarilmoqda (`409`).
const idempotencyInProgress = 'IDEMPOTENCY_IN_PROGRESS';

final leaderMessagesRepositoryProvider = Provider<LeaderMessagesRepository>(
  (ref) => LeaderMessagesRepository(ref.watch(parvozCoreProvider).api),
);
