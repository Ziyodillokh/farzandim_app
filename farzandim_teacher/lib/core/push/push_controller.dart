// Xodim pushi (TZ P17): FCM tokeni joriy sessiyaga yoziladi — ulanishda, ishga tushishda va token almashganda; oldingi
// planda kelgan xabar `parvoz_core` marshrutiga uzatiladi (tozalash xabari faqat joriy sessiyaga tegishli bo'lsa
// bajariladi) — ekran almashmaydi, faqat [PushController.onReceived] ga beriladi (ochiq ekranlar sonini yangilaydi).
// Bosilgan bildirishnoma (ilova fonda yoki yopiq edi) ham shu marshrutdan o'tadi va
// ochiladigan xabar [PushController.onOpened] ga beriladi (manzil va qulfni kutish — `app/push_taps.dart`). Ilova
// yopiq yoki fonda bo'lganda kelgan xabarlar — `background.dart`.

import 'dart:async';

import 'package:farzandim_teacher/core/push/push_transport.dart';
import 'package:flutter/foundation.dart';
import 'package:parvoz_core/parvoz_core.dart';

class PushController {
  PushController({
    required ParvozCore core,
    required PushTransport transport,
    this.onOpened,
    this.onReceived,
    this.language = 'uz',
  }) : _core = core,
       _transport = transport;

  final ParvozCore _core;
  final PushTransport _transport;

  /// Bosilgan bildirishnoma ilova ochishi kerak bo'lgan xabar bo'lsa.
  final void Function(PushOpen push)? onOpened;

  /// Ilova oldingi planda turganda kelgan xabar (tozalash xabaridan tashqari).
  final void Function(PushOpen push)? onReceived;

  /// Push matnlari tili (server xodimga saqlaydi).
  final String language;

  final _subscriptions = <StreamSubscription<Object?>>[];

  /// Tinglashni boshlaydi; saqlangan sessiya bo'lsa — tokenni yozadi (ishga tushishni kutdirmaydi).
  void start({required bool signedIn}) {
    _subscriptions
      ..add(
        _core.session.events.listen((event) {
          if (event is SessionStarted) unawaited(register());
        }),
      )
      ..add(_transport.onTokenRefresh.listen((_) => unawaited(register())))
      ..add(_transport.onMessage.listen((data) => unawaited(_handle(data))))
      ..add(_transport.onOpened.listen((data) => unawaited(_open(data))));
    if (signedIn) unawaited(register());
    unawaited(_openInitial());
  }

  /// Tokenni joriy sessiyaga yozadi. Sessiya yoki tarmoq yo'q — keyingi imkoniyatda (ishga tushish, token almashishi).
  Future<void> register() async {
    try {
      if (await _core.session.storedSessionId() == null) return;
      final token = await _transport.token();
      if (token == null || token.isEmpty) return;
      await _core.api.put('/school/auth/mobile/push-token', data: {'token': token, 'language': language});
    } on Object catch (error) {
      debugPrint('ustoz: push token not registered — ${error.runtimeType}');
    }
  }

  Future<void> _handle(Map<String, Object?> data) async {
    try {
      final outcome = await _core.push.handle(data);
      if (outcome is PushOpen) onReceived?.call(outcome);
    } on Object catch (error) {
      debugPrint('ustoz: push not handled — ${error.runtimeType}');
    }
  }

  /// Ilovani yopiq holatdan ochgan bildirishnoma.
  Future<void> _openInitial() async {
    final Map<String, Object?>? data;
    try {
      data = await _transport.initialOpened();
    } on Object catch (error) {
      debugPrint('ustoz: initial push not read — ${error.runtimeType}');
      return;
    }
    if (data != null) await _open(data);
  }

  Future<void> _open(Map<String, Object?> data) async {
    try {
      final outcome = await _core.push.handle(data);
      if (outcome is PushOpen) onOpened?.call(outcome);
    } on Object catch (error) {
      debugPrint('ustoz: push tap not handled — ${error.runtimeType}');
    }
  }

  Future<void> dispose() async {
    for (final subscription in _subscriptions) {
      await subscription.cancel();
    }
    _subscriptions.clear();
  }
}
