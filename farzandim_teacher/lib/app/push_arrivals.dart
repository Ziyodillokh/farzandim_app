// Oldingi planda kelgan push (ekran almashmaydi): ochiq ekranlar o'z sonlarini yangilashi uchun xabar beriladi
// (masalan, rahbar «Xabarlar» nishoni — `features/leader/shell/leader_shell.dart`). Tozalash xabari bu yerga kelmaydi
// (`PushController` faqat `PushOpen` ni beradi).

import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:parvoz_core/parvoz_core.dart';

class PushArrivals {
  final _arrivals = StreamController<PushOpen>.broadcast();

  Stream<PushOpen> get stream => _arrivals.stream;

  /// `PushController` dan: ilova ochiq turganda kelgan xabar.
  void add(PushOpen push) {
    if (!_arrivals.isClosed) _arrivals.add(push);
  }

  Future<void> dispose() => _arrivals.close();
}

/// `bootstrap()` `PushController` bilan bir xil nusxani beradi; push o'chiq build'da (va testlarda) — hech narsa kelmaydi.
final pushArrivalsProvider = Provider<PushArrivals>((ref) {
  final arrivals = PushArrivals();
  ref.onDispose(arrivals.dispose);
  return arrivals;
});
