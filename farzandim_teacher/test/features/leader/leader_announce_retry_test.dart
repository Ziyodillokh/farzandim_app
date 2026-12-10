// Yangi e'lonni qayta yuborish (`Idempotency-Key`): javobi kelmagan e'lon o'sha qoralama bilan qayta yuborilsa — o'sha
// kalit (server ikkinchisini yubormaydi, saqlangan javobni qaytaradi). Qoralama o'zgarsa yoki server kalit bo'yicha
// saqlaydigan qat'iy xato qaytarsa (400, 404, 409, 422) — yangi kalit; 403 va 5xx da kalit bo'shaydi — o'shasi qoladi.

import 'dart:io';

import 'package:farzandim_teacher/features/leader/presentation/announce_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../support/fake_core.dart';
import '../attendance/support.dart';
import 'announce_support.dart';
import 'messages_support.dart';

const _keyHeader = 'Idempotency-Key';

/// Har POST ning kaliti, tartib bilan.
List<String?> _keys(RecordingServer server) => [
  for (final request in server.requests)
    if (request.method == 'POST' && request.uri.path == '/api$announcementsPath')
      request.headers[_keyHeader] as String?,
];

/// Navbatdagi javoblar (oxirgisi takrorlanadi). Tarmoq xatosi — so'rov serverga yetdi, javob yo'qoldi.
void _replies(RecordingServer server, List<Reply? Function()> replies) {
  var index = 0;
  server.on('POST', announcementsPath, () {
    final reply = replies[index < replies.length ? index : replies.length - 1]();
    index++;
    if (reply == null) throw const SocketException('Connection reset by peer');
    return reply;
  });
}

void main() {
  testWidgets(
    "javob kelmadi — «yuborilgan bo'lishi mumkin»; qayta yuborish o'sha kalit bilan",
    (tester) async {
      final server = await openCompose(tester);
      _replies(server, [() => null, scheduledReply]);
      await writeAnnouncement(tester);

      await sendWithPin(tester);
      expect(find.byType(AnnouncePage), findsOneWidget);
      expect(find.byKey(const Key('announce.error')), findsOneWidget);
      expect(find.textContaining("e'lon yuborilgan bo'lishi mumkin"), findsOneWidget);

      await sendWithPin(tester);
      final keys = _keys(server);
      expect(keys, hasLength(2));
      expect(keys.first, matches(RegExp(r'^[A-Za-z0-9_-]{32}$')));
      expect(keys.last, keys.first, reason: "o'sha qoralama — o'sha kalit");
      expect(find.byType(AnnouncePage), findsNothing);
      expect(find.textContaining("E'lon tanaffusda yuboriladi"), findsOneWidget);
    },
  );

  testWidgets("qoralama o'zgarsa — yangi kalit", (tester) async {
    final server = await openCompose(tester);
    _replies(server, [() => null]);
    await writeAnnouncement(tester);
    await sendWithPin(tester);

    await writeAnnouncement(tester, title: 'Qisqartirilgan kun — juma');
    await sendWithPin(tester);
    await tapVisible(tester, 'announce.students');
    await sendWithPin(tester);

    final keys = _keys(server);
    expect(keys, hasLength(3));
    expect(keys.toSet(), hasLength(3), reason: "sarlavha va «O'quvchilarga ham» o'zgardi");
  });

  testWidgets("server saqlaydigan qat'iy xato (400) — keyingi urinish yangi kalit bilan", (tester) async {
    final server = await openCompose(tester);
    _replies(server, [
      () => (status: 400, body: {'statusCode': 400, 'code': 'VALIDATION', 'message': 'audience.classIds'}),
      scheduledReply,
    ]);
    await writeAnnouncement(tester);
    await sendWithPin(tester);
    expect(find.textContaining('Tanlangan sinflar topilmadi'), findsOneWidget);

    await sendWithPin(tester);
    final keys = _keys(server);
    expect(keys, hasLength(2));
    expect(keys.last, isNot(keys.first));
  });

  testWidgets("403 va 5xx da server kalitni bo'shatadi — o'shasi qoladi", (tester) async {
    final server = await openCompose(tester);
    _replies(server, [
      () => FakeServer.error(503, 'UNAVAILABLE'),
      () => FakeServer.error(403, 'FORBIDDEN'),
      scheduledReply,
    ]);
    await writeAnnouncement(tester);
    await sendWithPin(tester);
    await sendWithPin(tester);
    expect(find.text("Bu e'lonni yuborishga huquqingiz yo'q."), findsOneWidget);
    await sendWithPin(tester);

    final keys = _keys(server);
    expect(keys, hasLength(3));
    expect(keys.toSet(), hasLength(1));
    expect(find.byType(AnnouncePage), findsNothing);
  });

  testWidgets("asl so'rov hali bajarilmoqda (409) — kalit saqlanadi, rahbarga tushunarli sabab", (tester) async {
    final server = await openCompose(tester);
    _replies(server, [() => FakeServer.error(409, 'IDEMPOTENCY_IN_PROGRESS'), scheduledReply]);
    await writeAnnouncement(tester);
    await sendWithPin(tester);
    expect(find.textContaining("E'lon hali yuborilmoqda"), findsOneWidget);

    await sendWithPin(tester);
    final keys = _keys(server);
    expect(keys.last, keys.first);
  });
}
