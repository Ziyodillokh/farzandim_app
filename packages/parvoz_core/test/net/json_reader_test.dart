import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

void main() {
  group('JsonRead', () {
    test('optionalInt: null/absent → null, whole number → int, otherwise ProtocolFailure', () {
      expect(<String, Object?>{}.optionalInt('n'), isNull);
      expect(<String, Object?>{'n': null}.optionalInt('n'), isNull);
      expect(<String, Object?>{'n': 4.0}.optionalInt('n'), 4);
      expect(() => <String, Object?>{'n': '4'}.optionalInt('n'), throwsA(isA<ProtocolFailure>()));
    });

    test('requireDateTime / optionalDateTime parse ISO strings strictly', () {
      final json = <String, Object?>{'at': '2026-12-09T05:00:00.000Z', 'none': null, 'bad': 'kecha'};
      expect(json.requireDateTime('at'), DateTime.utc(2026, 12, 9, 5));
      expect(json.optionalDateTime('none'), isNull);
      expect(() => json.requireDateTime('none'), throwsA(isA<ProtocolFailure>()));
      expect(() => json.optionalDateTime('bad'), throwsA(isA<ProtocolFailure>()));
    });

    test('requireObject and requireList read nested JSON', () {
      final json = <String, Object?>{
        'o': {'a': 1},
        'l': [
          {'a': 2},
          {'a': 3},
        ],
        'bad': [1],
      };
      expect(json.requireObject('o').requireInt('a'), 1);
      expect(json.requireList('l', (item) => item.requireInt('a')), [2, 3]);
      expect(() => json.requireList('bad', (item) => item), throwsA(isA<ProtocolFailure>()));
      expect(() => json.requireList('missing', (item) => item), throwsA(isA<ProtocolFailure>()));
    });

    test('stringList accepts only a list of strings', () {
      expect(
        <String, Object?>{
          's': ['7-A', '7-B'],
        }.stringList('s'),
        ['7-A', '7-B'],
      );
      expect(
        () => <String, Object?>{
          's': ['7-A', 1],
        }.stringList('s'),
        throwsA(isA<ProtocolFailure>()),
      );
    });
  });

  test('randomToken is URL-safe and the requested length', () {
    final token = randomToken(Random(1), length: 24);
    expect(token, hasLength(24));
    expect(RegExp(r'^[A-Za-z0-9_-]+$').hasMatch(token), isTrue);
  });
}
