import 'dart:convert';
import 'dart:typed_data';

import 'package:farzandim_teacher/core/lock/lock_store.dart';
import 'package:farzandim_teacher/core/lock/pin_hash.dart';
import 'package:flutter_test/flutter_test.dart';

import '../support/fake_lock.dart';

String _hex(List<int> bytes) => bytes.map((byte) => byte.toRadixString(16).padLeft(2, '0')).join();

void main() {
  group('PBKDF2-HMAC-SHA256 (Python hashlib.pbkdf2_hmac bilan solishtirilgan)', () {
    test("ma'lum vektorlar", () {
      final password = utf8.encode('password');
      final salt = utf8.encode('salt');
      expect(
        _hex(pbkdf2HmacSha256(password, salt, 1, 32)),
        '120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b',
      );
      expect(
        _hex(pbkdf2HmacSha256(password, salt, 2, 32)),
        'ae4d0c95af6b46d32d0adff928f06dd02a303f8ef3c251dfd6e2d85a95474c43',
      );
      expect(
        _hex(pbkdf2HmacSha256(password, salt, 4096, 32)),
        'c5e478d59288c841aa530db6845c4c8d962893a001ce4e11a4963873aa98134a',
      );
      expect(
        _hex(pbkdf2HmacSha256(utf8.encode('123456'), List<int>.generate(16, (i) => i), 1000, 32)),
        '6e3849111be8d3070634220666e93c55dbfd75e923f34d35716805464c0a7eaf',
      );
    });

    test("noto'g'ri parametr — xato", () {
      expect(() => pbkdf2HmacSha256([1], [2], 0, 32), throwsArgumentError);
      expect(() => pbkdf2HmacSha256([1], [2], 1, 0), throwsArgumentError);
    });

    test('PinHasher: tuz tasodifiy, xesh 32 bayt', () async {
      final salt = fastHasher.newSalt();
      expect(salt, hasLength(PinHasher.saltLength));
      expect(fastHasher.newSalt(), isNot(salt));
      final hash = await fastHasher.hash(testPin, salt);
      expect(hash, pbkdf2HmacSha256(utf8.encode(testPin), salt, 1, 32));
    });
  });

  test('PIN qoidalari: 6 raqam; bir xil va ketma-ket raqamlar — oson', () {
    for (final pin in ['135790', '802461', '112358', '000001']) {
      expect(PinPolicy.isWeak(pin), isFalse, reason: pin);
    }
    for (final pin in ['000000', '777777', '123456', '345678', '987654', '654321', '12345', '1234567', 'abcdef']) {
      expect(PinPolicy.isWeak(pin), isTrue, reason: pin);
    }
  });

  test('vaqti teng taqqoslash', () {
    expect(constantTimeEquals([1, 2, 3], [1, 2, 3]), isTrue);
    expect(constantTimeEquals([1, 2, 3], [1, 2, 4]), isFalse);
    expect(constantTimeEquals([1, 2, 3], [1, 2]), isFalse);
  });

  group('LockRecord', () {
    test('JSON orqali aylanadi', () {
      final record = testLockRecord(failures: 3);
      final copy = LockRecord.fromJson(jsonDecode(jsonEncode(record.toJson())) as Map<String, Object?>);
      expect(copy.salt, record.salt);
      expect(copy.hash, record.hash);
      expect(copy.iterations, 1);
      expect(copy.failures, 3);
      expect(copy.withFailures(0).hash, record.hash);
    });

    test("buzilgan, boshqa versiyadagi yoki o'zgartirilgan yozuv — FormatException (telefon tozalanadi)", () {
      final json = testLockRecord().toJson();
      expect(() => LockEntry.fromJson({...json, 'v': 2}), throwsFormatException);
      expect(() => LockEntry.fromJson({...json, 'failures': '0'}), throwsFormatException);
      expect(() => LockEntry.fromJson({...json}..remove('hash')), throwsFormatException);
      expect(() => LockEntry.fromJson({...json, 'salt': '%%%'}), throwsFormatException);
      expect(() => LockEntry.fromJson({...json, 'iterations': 0}), throwsFormatException);
      expect(() => LockEntry.fromJson({...json, 'iterations': PinHasher.maxIterations + 1}), throwsFormatException);
      expect(() => LockEntry.fromJson({...json, 'failures': -1}), throwsFormatException);
      expect(() => LockEntry.fromJson({...json, 'hash': base64Encode(Uint8List(8))}), throwsFormatException);
      expect(LockEntry.fromJson(json), isA<LockRecord>());
    });

    test('«PIN kutilmoqda» belgisi', () {
      expect(LockEntry.fromJson(const PendingPin().toJson()), isA<PendingPin>());
      expect(() => LockEntry.fromJson(const {'pending': true}), throwsFormatException);
    });
  });
}
