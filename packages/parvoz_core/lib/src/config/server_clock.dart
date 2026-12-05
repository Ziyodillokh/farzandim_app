// Server soati: refresh imzosidagi vaqt server vaqtidan ±5 daqiqa ichida bo'lishi kerak (U03). Telefon soati noto'g'ri
// bo'lsa — `/mobile/config` yoki `CLOCK_SKEW` javobidagi `serverTime` bo'yicha farq saqlanadi va shu farq bilan imzolanadi.

class ServerClock {
  ServerClock({DateTime Function()? now}) : _now = now ?? DateTime.now;

  final DateTime Function() _now;
  Duration _offset = Duration.zero;

  /// Server soati telefon soatidan shuncha oldinda (manfiy — orqada).
  Duration get offset => _offset;

  /// Server vaqti bo'yicha hozir (ms, Unix epoch).
  int nowMs() => _now().add(_offset).millisecondsSinceEpoch;

  /// Server javobidagi vaqt bilan tenglashtiradi.
  void sync(int serverTimeMs) {
    _offset = Duration(milliseconds: serverTimeMs - _now().millisecondsSinceEpoch);
  }
}
