// Push marshrutlash (TZ P17): `STAFF_SESSION_WIPE` — faqat ma'lumotli xabar; u faqat shu telefonning JORIY sessiyasiga
// tegishli bo'lsa bajariladi (o'sha telefonda qayta ulanganda eski sessiyaning kech kelgan xabari yangisini o'chirmaydi).
// Qolgan turlar ilovaga ochish uchun qaytariladi.

import 'package:flutter/foundation.dart';
import 'package:parvoz_core/src/auth/session_manager.dart';
import 'package:parvoz_core/src/net/api_failure.dart';

abstract final class PushTypes {
  static const sessionWipe = 'STAFF_SESSION_WIPE';
}

@immutable
sealed class PushOutcome {
  const PushOutcome();
}

/// Joriy sessiya tozalandi.
final class PushWiped extends PushOutcome {
  const PushWiped();
}

/// E'tiborsiz: boshqa (eski) sessiyaga tegishli yoki turi yo'q.
final class PushIgnored extends PushOutcome {
  const PushIgnored();
}

/// Ilova ochishi kerak bo'lgan xabar (masalan, yangi xabar yoki uy ishi).
final class PushOpen extends PushOutcome {
  const PushOpen(this.type, this.data);

  final String type;
  final Map<String, Object?> data;
}

class PushRouter {
  PushRouter(this._session);

  final SessionManager _session;

  Future<PushOutcome> handle(Map<String, Object?> data) async {
    final type = data['type'];
    if (type == PushTypes.sessionWipe) return _wipe(data['sessionId']);
    if (type is String && type.isNotEmpty) return PushOpen(type, Map.unmodifiable(data));
    return const PushIgnored();
  }

  /// Sessiya tekshiruvi tozalash navbatining ichida — ulanish tugashini kutib, ombordagi sessiya bilan solishtiriladi.
  Future<PushOutcome> _wipe(Object? target) async {
    if (target is! String || target.isEmpty) return const PushIgnored();
    final wiped = await _session.endSession(SessionEndReason.remoteWipe, onlyIfSessionId: target);
    return wiped ? const PushWiped() : const PushIgnored();
  }
}
