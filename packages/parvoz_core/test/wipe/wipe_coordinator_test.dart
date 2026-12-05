import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

void main() {
  test("qadamlar tartib bilan; xato bergani qolganlarini to'xtatmaydi va hisobotga tushadi", () async {
    final order = <String>[];
    final errors = <String>[];
    final wipe = WipeCoordinator(onError: (step, error, _) => errors.add('$step: $error'))
      ..register('session', () async => order.add('session'))
      ..register('cache', () async => throw StateError('disk'))
      ..register('images', () async => order.add('images'));

    final report = await wipe.run();

    expect(order, ['session', 'images']);
    expect(report.failedSteps, ['cache']);
    expect(report.isClean, isFalse);
    expect(errors, ['cache: Bad state: disk']);
  });

  test('bir vaqtdagi chaqiruvlar bitta ishni kutadi; keyingisi qayta bajaradi', () async {
    var runs = 0;
    final gate = Completer<void>();
    final wipe = WipeCoordinator()
      ..register('slow', () async {
        runs++;
        await gate.future;
      });

    final first = wipe.run();
    final second = wipe.run();
    gate.complete();
    await Future.wait([first, second]);
    expect(runs, 1);

    await wipe.run();
    expect(runs, 2);
  });

  test("bir nomli qadam ikki marta qo'shilmaydi", () {
    final wipe = WipeCoordinator()..register('cache', () async {});

    expect(() => wipe.register('cache', () async {}), throwsStateError);
  });
}
