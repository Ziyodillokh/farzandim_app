// Ziddiyat tugmalari → server qiymati (backend `conflictResolveSchema`: `{}` yoki `{ status }` — 5 holatdan biri) va
// «Darsda yo'q» da ota-onaga xabargacha qolgan vaqt (Q03: ochilgandan 15 daqiqa).

import 'dart:convert';

import 'package:farzandim_teacher/features/attendance/domain/attendance_conflict.dart';
import 'package:farzandim_teacher/features/classes/presentation/conflict_texts.dart';
import 'package:flutter_test/flutter_test.dart';

import '../attendance/support.dart';
import 'requests_support.dart';

const _serverStatuses = {'PRESENT', 'LATE', 'ABSENT', 'LEFT_EARLY', 'EXCUSED'};

AttendanceConflict _conflict(String kind, {String time = '08:31'}) =>
    AttendanceConflict.fromJson(conflictItem('k1', kind: kind, time: time, name: 'Yusupov Kamron'));

void main() {
  test('har tur tugmalari va server qiymati (birinchisi — asosiy)', () {
    // «Tugma → so'rov tanasi» (JSON matni — xaritalarni qiymati bo'yicha solishtirish uchun).
    final table = {
      for (final kind in ConflictKind.values)
        kind: [for (final choice in kind.choices) '${choice.label} → ${jsonEncode(choice.resolution.toJson())}'],
    };

    expect(table[ConflictKind.notInClass], [
      'Topildi — maktabda → {}',
      'Erta ketdi → {"status":"LEFT_EARLY"}',
      'Sababli → {"status":"EXCUSED"}',
    ]);
    expect(table[ConflictKind.steppedOut], [
      'Erta ketdi → {"status":"LEFT_EARLY"}',
      'Sababli → {"status":"EXCUSED"}',
      'Ruxsat bilan chiqdi → {}',
    ]);
    expect(table[ConflictKind.excusedArrival], [
      'Keldi → {"status":"PRESENT"}',
      'Kechikdi → {"status":"LATE"}',
      'Sababli qolsin → {}',
    ]);
    expect(table[ConflictKind.absentArrival], [
      "Keldi — to'g'ri → {}",
      'Kelmadi → {"status":"ABSENT"}',
    ]);
  });

  test("katta shriftda uzun tugma yozuvlari qisqaradi, qolgani o'zi; oddiy shriftda — to'liq", () {
    expect(
      {for (final choice in ConflictChoice.values) choice.name: choice.labelFor(large: true)},
      {
        'foundInSchool': 'Topildi',
        'wentOutAllowed': 'Ruxsat bilan',
        'keepExcused': 'Sababli qolsin',
        'confirmArrived': 'Keldi',
        'present': 'Keldi',
        'late': 'Kechikdi',
        'absent': 'Kelmadi',
        'leftEarly': 'Erta ketdi',
        'excused': 'Sababli',
      },
    );
    for (final choice in ConflictChoice.values) {
      expect(choice.labelFor(large: false), choice.label, reason: choice.name);
    }
  });

  test("hech bir tugma server rad etadigan qiymat yubormaydi (sabab yo'q — server o'zi tuzadi)", () {
    for (final choice in ConflictChoice.values) {
      final json = choice.resolution.toJson();
      expect(json.keys, everyElement('status'), reason: choice.name);
      if (json.isNotEmpty) expect(_serverStatuses, contains(json['status']), reason: choice.name);
    }
  });

  test("ota-onaga qolgan vaqt: yuqoriga yaxlitlanadi, ko'pi bilan 15, o'tgach 0; boshqa turda — yo'q", () {
    final notInClass = _conflict('NOT_IN_CLASS');
    final at = notInClass.at;

    expect(parentNoticeMinutesLeft(notInClass, at), 15);
    expect(parentNoticeMinutesLeft(notInClass, at.subtract(const Duration(minutes: 3))), 15, reason: 'soat farqi');
    expect(parentNoticeMinutesLeft(notInClass, at.add(const Duration(minutes: 2))), 13);
    expect(parentNoticeMinutesLeft(notInClass, at.add(const Duration(minutes: 2, seconds: 30))), 13);
    expect(parentNoticeMinutesLeft(notInClass, at.add(const Duration(minutes: 14, seconds: 59))), 1);
    expect(parentNoticeMinutesLeft(notInClass, at.add(const Duration(minutes: 15))), 0);
    expect(parentNoticeMinutesLeft(notInClass, at.add(const Duration(hours: 2))), 0);
    expect(parentNoticeMinutesLeft(_conflict('STEPPED_OUT'), testNow), isNull);
  });

  test(
    "server xabar ketganini aytsa (`parentNotifiedAt`) — telefon soati orqada bo'lsa ham «ketdi»; hal qilinganda saqlanadi",
    () {
      const sentAt = '2026-12-09T03:46:00.000Z';
      final sent = AttendanceConflict.fromJson({
        ...conflictItem('k1', kind: 'NOT_IN_CLASS', time: '08:31', name: 'Yusupov Kamron'),
        'parentNotifiedAt': sentAt,
      });
      final pending = _conflict('NOT_IN_CLASS');
      final phoneBehind = pending.at.add(const Duration(minutes: 10));

      expect(sent.parentNotifiedAt!.isAtSameMomentAs(DateTime.parse(sentAt)), isTrue);
      expect(pending.parentNotifiedAt, isNull);
      expect(parentNoticeMinutesLeft(sent, phoneBehind), 0);
      expect(parentNoticeMinutesLeft(pending, phoneBehind), 5);

      final resolved = sent.withResolution({...conflictResolvedJson('k1'), 'parentNotifiedAt': null});
      expect(resolved.parentNotifiedAt, sent.parentNotifiedAt, reason: "javobda yo'q bo'lsa — oldingisi qoladi");
    },
  );

  test("belgi va xabar matnlari: son birlik bilan ajralmas bo'shliq orqali", () {
    expect(parentNoticeChip(12).label, 'Ota-onaga 12\u00A0daq');
    expect(parentNoticeChip(12, compact: true).label, '12\u00A0daq');
    expect(parentNoticeChip(0).label, 'Ota-onaga xabar ketdi');
    expect(conflictDoneText('Yusupov Kamron', ConflictChoice.foundInSchool), 'Tasdiqlandi: Yusupov Kamron');
    expect(conflictDoneText('Yusupov Kamron', ConflictChoice.leftEarly), 'Yusupov Kamron — «Erta ketdi»');
  });
}
