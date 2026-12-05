// Ilova qulfi uchun test yordamchilari: xotiradagi ombor, tez (1 iteratsiya, sinxron) xesh, qulfni chetlab o'tadigan
// boshqaruvchi (qulf mavzu bo'lmagan testlar uchun) va PIN kiritish.

import 'dart:convert';
import 'dart:typed_data';

import 'package:farzandim_teacher/app/app_gate.dart';
import 'package:farzandim_teacher/core/lock/lock_controller.dart';
import 'package:farzandim_teacher/core/lock/lock_store.dart';
import 'package:farzandim_teacher/core/lock/pin_hash.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

const testPin = '135790';

Future<Uint8List> _sync(Uint8List Function() work) async => work();

const fastHasher = PinHasher(iterations: 1, run: _sync);

LockRecord testLockRecord({String pin = testPin, int failures = 0}) {
  final salt = Uint8List(PinHasher.saltLength);
  return LockRecord(
    salt: salt,
    hash: pbkdf2HmacSha256(utf8.encode(pin), salt, 1, PinHasher.hashLength),
    iterations: 1,
    failures: failures,
  );
}

class MemoryLockStore implements LockStore {
  MemoryLockStore([this.value]);

  LockEntry? value;
  bool failReads = false;

  /// O'zgartirilgan / buzilgan yozuv (`SecureLockStore` — `FormatException`).
  bool corrupt = false;

  /// O'rnatilgan PIN yozuvi (kutilayotgan belgi yoki bo'sh — `null`).
  LockRecord? get record => switch (value) {
    final LockRecord record => record,
    _ => null,
  };
  int clears = 0;

  @override
  Future<LockEntry?> read() async {
    if (failReads) throw StateError('keychain locked');
    if (corrupt) throw const FormatException('lock record values');
    return value;
  }

  @override
  Future<void> write(LockEntry entry) async => value = entry;

  @override
  Future<void> clear() async {
    clears++;
    value = null;
  }
}

/// Qulf mavzu bo'lmagan testlar: ulangan xodim uchun ilova doim ochiq (PIN tasdig'i esa haqiqiy — `check`).
class OpenLock extends LockController {
  @override
  AppLockState build() {
    ref.listen(appGateProvider.select((gate) => gate.signedIn), (_, signedIn) => state = _open(signedIn: signedIn));
    return _open(signedIn: ref.read(appGateProvider).signedIn);
  }

  static AppLockState _open({required bool signedIn}) => AppLockState(signedIn ? LockStatus.unlocked : LockStatus.off);
}

List<Override> openLockOverrides({MemoryLockStore? store}) => [
  lockStoreProvider.overrideWithValue(store ?? MemoryLockStore(testLockRecord())),
  pinHasherProvider.overrideWithValue(fastHasher),
  lockControllerProvider.overrideWith(OpenLock.new),
];

Future<void> enterPin(WidgetTester tester, String pin) async {
  for (final digit in pin.split('')) {
    await tester.tap(find.byKey(Key('pin.$digit')));
    await tester.pump();
  }
  await tester.pumpAndSettle();
}
