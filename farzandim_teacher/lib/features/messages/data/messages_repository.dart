// Ota-onalar xabarlari (TZ U13–U17): `/school/parent-threads` — faqat xodimning o'z suhbatlari. Javob, holat va
// «Rahbariyatga bildirish» yangilangan suhbatni qaytaradi (ekran shu bilan almashtiriladi).

import 'dart:math';

import 'package:farzandim_teacher/app/providers.dart';
import 'package:farzandim_teacher/features/messages/domain/parent_thread.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

const _base = '/school/parent-threads';

class MessagesRepository {
  MessagesRepository(this._api);

  final ApiClient _api;

  static final _random = Random.secure();

  /// Takror yuborishda ikkinchi xabar yaratilmasin (server `clientMessageId` ni 8–64 belgi qabul qiladi).
  static String newClientMessageId() => randomToken(_random);

  Future<ThreadPage> list({ThreadFilter filter = ThreadFilter.open, String? search, int page = 1}) async {
    final query = search?.trim() ?? '';
    final data = await _api.get(
      _base,
      query: {'status': filter.wire, if (query.isNotEmpty) 'search': query, 'page': page},
    );
    return ThreadPage.fromJson(jsonObject(data, 'threads'));
  }

  /// Menyu nishoni.
  Future<ThreadCounts> summary() async =>
      ThreadCounts.fromJson(jsonObject(await _api.get('$_base/summary'), 'summary'));

  Future<ThreadDetail> thread(String id) async => _detail(await _api.get(_path(id)));

  Future<ThreadDetail> reply(String id, String body, {required String clientMessageId}) async => _detail(
    await _api.post('${_path(id)}/messages', data: {'body': body.trim(), 'clientMessageId': clientMessageId}),
  );

  /// O'qildi; server vaqtini qaytaradi (sokin soatlarda ota-ona «ko'rildi»ni keyinroq ko'radi — TZ U17).
  Future<DateTime> markRead(String id) async =>
      jsonObject(await _api.post('${_path(id)}/read'), 'read').requireDateTime('readAt');

  Future<ThreadDetail> setStatus(String id, ThreadStatus status) async =>
      _detail(await _api.post('${_path(id)}/status', data: {'status': status.wire}));

  /// «Rahbariyatga bildirish» (TZ U16): takror bosish — o'zgarishsiz; direktorning o'z suhbati — 409.
  Future<ThreadDetail> escalate(String id) async => _detail(await _api.post('${_path(id)}/escalate'));

  static String _path(String id) => '$_base/${Uri.encodeComponent(id)}';

  static ThreadDetail _detail(Object? data) => ThreadDetail.fromJson(jsonObject(data, 'thread'));
}

final messagesRepositoryProvider = Provider<MessagesRepository>(
  (ref) => MessagesRepository(ref.watch(parvozCoreProvider).api),
);
