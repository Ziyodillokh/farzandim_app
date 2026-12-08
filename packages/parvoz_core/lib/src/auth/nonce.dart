// Tasodifiy URL-xavfsiz qator: imzolar uchun bir martalik nonce (refresh, qayta tasdiq — server `[A-Za-z0-9_-]{16,64}` ni
// qabul qiladi va har birini bir marta sarflaydi) va yozish so'rovlarining `Idempotency-Key` i.

import 'dart:math';

const _alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/// Imzo nonce'i: 22 belgi ≈ 132 bit tasodif.
const nonceLength = 22;

String randomToken(Random random, {int length = nonceLength}) =>
    String.fromCharCodes(List.generate(length, (_) => _alphabet.codeUnitAt(random.nextInt(_alphabet.length))));
