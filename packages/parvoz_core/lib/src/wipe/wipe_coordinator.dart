// Tozalash (TZ U06): sessiya tugaganda tokenlar, qurilma kaliti, kesh va rasmlar o'chiriladi. Har qadam ro'yxatga olingan
// tartibda bajariladi; bittasi xato bersa ham qolganlari davom etadi (yarim tozalangan telefon qolmasin). Bir vaqtdagi
// chaqiruvlar bitta ishni kutadi.

typedef WipeStep = Future<void> Function();

/// Qadam xatosi haqida xabar (masalan, xatolar jurnaliga).
typedef WipeErrorListener = void Function(String step, Object error, StackTrace stackTrace);

final class WipeReport {
  const WipeReport(this.failedSteps);

  /// Xato bergan qadamlar nomi.
  final List<String> failedSteps;

  bool get isClean => failedSteps.isEmpty;
}

class WipeCoordinator {
  WipeCoordinator({WipeErrorListener? onError}) : _onError = onError;

  final WipeErrorListener? _onError;
  final _steps = <(String, WipeStep)>[];
  Future<WipeReport>? _running;

  /// Qadam qo'shadi (nomlar takrorlanmaydi). Avval eng muhimi — sessiya tokeni.
  void register(String name, WipeStep step) {
    if (_steps.any((entry) => entry.$1 == name)) throw StateError('Wipe step "$name" is already registered');
    _steps.add((name, step));
  }

  Future<WipeReport> run() => _running ??= _run().whenComplete(() => _running = null);

  Future<WipeReport> _run() async {
    final failed = <String>[];
    for (final (name, step) in List.of(_steps)) {
      try {
        await step();
      } on Object catch (error, stackTrace) {
        failed.add(name);
        _onError?.call(name, error, stackTrace);
      }
    }
    return WipeReport(List.unmodifiable(failed));
  }
}
