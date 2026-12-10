// Rahbar «Xabarlar»i modellari va matnlari: server shaklini o'qish (buzilgan qator tashlab ketiladi), Toshkent devor
// soati, yuboriladigan tana va rahbar ko'radigan matnlar (bo'linmaydigan bo'laklar bilan).

import 'package:dio/dio.dart' show DioExceptionType;
import 'package:farzandim_teacher/features/leader/data/leader_messages_repository.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_announcement.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_escalation.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_page.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_message_texts.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import 'messages_support.dart';

String _fallback(ApiFailure failure) => 'umumiy';

void main() {
  group('parseTashkentWallClock', () {
    test('zonasiz devor soati — Toshkent (UTC+5)', () {
      expect(parseTashkentWallClock('2026-12-09T10:55'), DateTime.utc(2026, 12, 9, 5, 55));
      expect(parseTashkentWallClock('2026-12-09T10:55:30'), DateTime.utc(2026, 12, 9, 5, 55));
      expect(parseTashkentWallClock('2026-12-10T03:00'), DateTime.utc(2026, 12, 9, 22));
    });

    test("zona yozilgan ISO vaqt — o'zi", () {
      expect(parseTashkentWallClock('2026-12-09T05:55:00.000Z'), DateTime.utc(2026, 12, 9, 5, 55));
      expect(parseTashkentWallClock('2026-12-09T10:55:00+05:00'), DateTime.utc(2026, 12, 9, 5, 55));
    });

    test("noto'g'ri qiymat — null", () {
      expect(parseTashkentWallClock(null), isNull);
      expect(parseTashkentWallClock(42), isNull);
      expect(parseTashkentWallClock('ertaga'), isNull);
    });
  });

  group('Announcement', () {
    test("vasiy e'loni: rejalashtirilgan, sinflar va qamrov", () {
      final item = Announcement.fromJson(
        guardianAnnouncementJson(
          'a3',
          target: 'CLASSES',
          status: 'SCHEDULED',
          scheduledAt: '2026-12-09T10:55',
          audienceNames: ['7-A', '6-B'],
          includeStudents: true,
          stats: {'recipients': 58, 'delivered': 0, 'read': 0},
        ),
      );
      expect(item.target, AnnouncementTarget.classes);
      expect(item.isScheduled, isTrue);
      expect(item.at, DateTime.utc(2026, 12, 9, 5, 55));
      expect(item.sentAt, isNull);
      expect(item.audienceNames, ['7-A', '6-B']);
      expect(item.includeStudents, isTrue);
      expect(item.recipientCount, 58);
    });

    test("xodim e'loni: oluvchilar soni, statistika yo'q", () {
      final item = Announcement.fromJson(staffAnnouncementJson('a2'));
      expect(item.target, AnnouncementTarget.staff);
      expect(item.target.toGuardians, isFalse);
      expect(item.stats, isNull);
      expect(item.recipientCount, 54);
      expect(item.at, DateTime.utc(2026, 12, 9, 4, 10));
    });

    test("«—» muallif — noma'lum", () {
      final item = Announcement.fromJson(guardianAnnouncementJson('a1', authorName: '—'));
      expect(item.authorName, isNull);
    });

    test("rejalashtirilgan, lekin vaqti yo'q yoki noma'lum auditoriya — ProtocolFailure", () {
      expect(
        () => Announcement.fromJson(guardianAnnouncementJson('a1', status: 'SCHEDULED')),
        throwsA(isA<ProtocolFailure>()),
      );
      expect(
        () => Announcement.fromJson(guardianAnnouncementJson('a1', target: 'PARENTS')),
        throwsA(isA<ProtocolFailure>()),
      );
    });

    test("sahifa: buzilgan qator tashlab ketiladi, qolganlari o'qiladi", () {
      final page = announcementPage(
        announcementPageJson([
          guardianAnnouncementJson('a1'),
          guardianAnnouncementJson('bad', target: 'PARENTS'),
          staffAnnouncementJson('a2'),
        ], totalPages: 3),
      );
      expect([for (final item in page.items) item.id], ['a1', 'a2']);
      expect(page.hasMore, isTrue);
      expect(page.openCount, isNull);
    });
  });

  group('Escalation', () {
    test("ustoz ismi va ochiqlar soni; o'qilmaganlar yo'q", () {
      final page = escalationPage(escalationPageJson([escalationJson('x1'), escalationJson('x2')], open: 7));
      expect(page.openCount, 7);
      expect(page.items.first.teacherName, 'Tosheva Malika');
      expect(page.items.first.thread.unread, 0);
      expect(page.items.first.escalatedAt, DateTime.utc(2026, 12, 9, 4, 40));
    });

    test('bildirilmagan suhbat yoki ustozsiz qator — tashlab ketiladi', () {
      final notEscalated = escalationJson('x2')..['escalatedAt'] = null;
      final noTeacher = escalationJson('x3')..remove('teacher');
      final page = escalationPage(escalationPageJson([escalationJson('x1'), notEscalated, noTeacher]));
      expect([for (final item in page.items) item.id], ['x1']);
    });

    test("suhbat ichida: xabarlar va ustoz ismi; bildirilmagan bo'lsa — ProtocolFailure", () {
      final detail = EscalationDetail.fromJson(escalationDetailJson('x1'));
      expect(detail.detail.messages, hasLength(3));
      expect(detail.teacherName, 'Tosheva Malika');
      expect(
        () => EscalationDetail.fromJson(escalationDetailJson('x1')..['escalatedAt'] = null),
        throwsA(isA<ProtocolFailure>()),
      );
    });

    test('faqat direktor', () {
      expect(isDirectorRole('DIRECTOR'), isTrue);
      expect(isDirectorRole('ADMIN'), isFalse);
      expect(isDirectorRole(null), isFalse);
    });
  });

  group('LeaderPage.append', () {
    test("keyingi sahifa qo'shiladi, takror qator bir marta", () {
      const first = LeaderPage<String>(items: ['a', 'b'], page: 1, totalPages: 3, openCount: 4);
      final next = first.loading();
      expect(next.isLoadingMore, isTrue);
      final merged = next.append(const LeaderPage(items: ['b', 'c'], page: 2, totalPages: 3, openCount: 5), (s) => s);
      expect(merged.items, ['a', 'b', 'c']);
      expect(merged.page, 2);
      expect(merged.openCount, 5);
      expect(merged.isLoadingMore, isFalse);
      expect(merged.hasMore, isTrue);
    });
  });

  group('AnnouncementDraft.toJson', () {
    test("sinflar faqat CLASSES da, o'quvchilar faqat vasiylarga", () {
      const school = AnnouncementDraft(target: AnnouncementTarget.school, title: 'T', body: 'B', classIds: ['c1']);
      expect(school.toJson(), {
        'target': 'SCHOOL',
        'includeStudents': false,
        'title': 'T',
        'body': 'B',
        'urgent': false,
      });
      const classes = AnnouncementDraft(
        target: AnnouncementTarget.classes,
        title: 'T',
        body: 'B',
        classIds: ['c1', 'c2'],
        includeStudents: true,
      );
      expect(classes.toJson()['classIds'], ['c1', 'c2']);
      expect(classes.toJson()['includeStudents'], isTrue);
      const staff = AnnouncementDraft(
        target: AnnouncementTarget.staff,
        title: 'T',
        body: 'B',
        includeStudents: true,
        urgent: true,
      );
      expect(staff.toJson(), {'target': 'STAFF', 'title': 'T', 'body': 'B', 'urgent': true});
    });
  });

  group("e'lon kaliti (Idempotency-Key)", () {
    test("bir xil qoralama — teng (sinflar tartibi bilan), biror maydon o'zgarsa — boshqa", () {
      const base = AnnouncementDraft(target: AnnouncementTarget.classes, title: 'T', body: 'B', classIds: ['c1', 'c2']);
      expect(
        base,
        const AnnouncementDraft(target: AnnouncementTarget.classes, title: 'T', body: 'B', classIds: ['c1', 'c2']),
      );
      expect(
        base.hashCode,
        const AnnouncementDraft(
          target: AnnouncementTarget.classes,
          title: 'T',
          body: 'B',
          classIds: ['c1', 'c2'],
        ).hashCode,
      );
      for (final other in const [
        AnnouncementDraft(target: AnnouncementTarget.school, title: 'T', body: 'B', classIds: ['c1', 'c2']),
        AnnouncementDraft(target: AnnouncementTarget.classes, title: 'T', body: 'B', classIds: ['c1']),
        AnnouncementDraft(target: AnnouncementTarget.classes, title: 'T2', body: 'B', classIds: ['c1', 'c2']),
        AnnouncementDraft(target: AnnouncementTarget.classes, title: 'T', body: 'B2', classIds: ['c1', 'c2']),
        AnnouncementDraft(
          target: AnnouncementTarget.classes,
          title: 'T',
          body: 'B',
          classIds: ['c1', 'c2'],
          includeStudents: true,
        ),
        AnnouncementDraft(
          target: AnnouncementTarget.classes,
          title: 'T',
          body: 'B',
          classIds: ['c1', 'c2'],
          urgent: true,
        ),
      ]) {
        expect(other, isNot(base));
      }
    });

    test("yangi kalit faqat server kalit bo'yicha saqlaydigan xatoda (400, 404, 409, 422)", () {
      expect(needsNewSubmissionKey(const ValidationFailure(message: 'audience.classIds')), isTrue);
      for (final status in [400, 404, 409, 422]) {
        expect(needsNewSubmissionKey(RequestFailure(statusCode: status)), isTrue, reason: '$status');
      }
      expect(needsNewSubmissionKey(const RequestFailure(statusCode: 409, code: idempotencyInProgress)), isFalse);
      for (final status in [403, 429, 500, 503]) {
        expect(needsNewSubmissionKey(RequestFailure(statusCode: status)), isFalse, reason: '$status');
      }
      expect(needsNewSubmissionKey(const NetworkFailure(DioExceptionType.connectionError)), isFalse);
    });

    test("natija noma'lum: tarmoq, 5xx, «hali bajarilmoqda»", () {
      expect(announcementOutcomeUnknown(const NetworkFailure(DioExceptionType.receiveTimeout)), isTrue);
      expect(announcementOutcomeUnknown(const RequestFailure(statusCode: 502)), isTrue);
      expect(announcementOutcomeUnknown(const RequestFailure(statusCode: 409, code: idempotencyInProgress)), isTrue);
      expect(announcementOutcomeUnknown(const RequestFailure(statusCode: 403)), isFalse);
      expect(announcementOutcomeUnknown(const ValidationFailure(message: 'x')), isFalse);
    });

    test('kalit server talabiga mos', () {
      expect(LeaderMessagesRepository.newSubmissionKey(), matches(RegExp(r'^[A-Za-z0-9_-]{8,64}$')));
      expect(LeaderMessagesRepository.newSubmissionKey(), isNot(LeaderMessagesRepository.newSubmissionKey()));
    });
  });

  group('matnlar', () {
    test("qisqa ism: familiya va bosh harf, bo'linmaydi", () {
      expect(shortPersonName('Tosheva Malika'), 'Tosheva\u00A0M.');
      expect(shortPersonName('  Tosheva   Malika  Anvarovna '), 'Tosheva\u00A0M.');
      expect(shortPersonName('Malika'), 'Malika');
    });

    test('sinflar tartibi: raqam, keyin harf; raqamsizlar oxirida', () {
      final names = ['10-A', '5-B', 'Tayyorlov', '5-A', '9-B']..sort(compareClassNames);
      expect(names, ['5-A', '5-B', '9-B', '10-A', 'Tayyorlov']);
    });

    test('kimga', () {
      expect(audienceText(AnnouncementTarget.school, const [], includeStudents: false), 'Butun maktab');
      expect(
        audienceText(AnnouncementTarget.classes, const ['7-A', '6-B'], includeStudents: true),
        "7\u2060-\u2060A, 6\u2060-\u2060B · o'quvchilarga ham",
      );
      expect(audienceText(AnnouncementTarget.staff, const [], includeStudents: true), 'Barcha xodimlar');
    });

    test("qamrov: yetkazildi / o'qidi, rejalashtirilgan — oluvchilar, xodimlar — son", () {
      expect(
        announcementReach(Announcement.fromJson(guardianAnnouncementJson('a1'))),
        "612\u00A0/\u00A0648 yetkazildi · 400\u00A0o'qidi",
      );
      expect(
        announcementReach(
          Announcement.fromJson(guardianAnnouncementJson('a3', status: 'SCHEDULED', scheduledAt: '2026-12-09T10:55')),
        ),
        '648\u00A0oluvchi',
      );
      expect(announcementReach(Announcement.fromJson(staffAnnouncementJson('a2'))), '54\u00A0xodim');
    });

    test('qachon: bugun — soat, boshqa kun — sana bilan (Toshkent vaqti)', () {
      final now = DateTime.utc(2026, 12, 9, 6);
      expect(tashkentMoment(DateTime.utc(2026, 12, 9, 5, 55), now), '10:55');
      expect(
        tashkentMoment(DateTime.utc(2026, 12, 9, 22), now),
        '10.12\u00A0·\u00A003:00',
        reason: 'sana va soat ajralmaydi',
      );
      final scheduled = Announcement.fromJson(
        guardianAnnouncementJson('a3', status: 'SCHEDULED', scheduledAt: '2026-12-09T10:55'),
      );
      expect(announcementWhen(scheduled, now), 'Tanaffusda · 10:55');
      expect(announcementWhen(Announcement.fromJson(guardianAnnouncementJson('a1')), now), 'Yuborildi · 10:55');
    });

    test('yuborilgandan keyin', () {
      final now = DateTime.utc(2026, 12, 9, 6);
      expect(sentText(null, now), "E'lon yuborildi.");
      expect(
        sentText(
          Announcement.fromJson(guardianAnnouncementJson('a', status: 'SCHEDULED', scheduledAt: '2026-12-09T10:55')),
          now,
        ),
        "E'lon tanaffusda yuboriladi · 10:55.",
      );
      expect(sentText(Announcement.fromJson(guardianAnnouncementJson('a')), now), "E'lon yuborildi.");
      expect(sentText(Announcement.fromJson(staffAnnouncementJson('a')), now), "E'lon xodimlarga yuborildi.");
    });

    test("tasdiq varag'idagi «Qachon»", () {
      expect(draftWhenText(AnnouncementTarget.school, urgent: true), 'Darhol — dars va sokin soatda ham');
      expect(draftWhenText(AnnouncementTarget.classes, urgent: false), "Birinchi tanaffusda (dars bo'lmasa — darhol)");
      expect(draftWhenText(AnnouncementTarget.staff, urgent: false), 'Lentada darhol, push — dars tugagach');
    });

    test('yuborish xatosi: server sababi tushunarli matnga', () {
      expect(
        sendFailureText(const RequestFailure(statusCode: 403, code: 'URGENT_DIRECTOR_ONLY'), _fallback),
        "Shoshilinch e'lonni faqat direktor yuboradi.",
      );
      expect(
        sendFailureText(
          const ValidationFailure(field: 'target', message: 'errors.announcements.noRecipients'),
          _fallback,
        ),
        contains('hech kim topilmadi'),
      );
      expect(
        sendFailureText(const ValidationFailure(field: 'classIds', message: 'errors.x'), _fallback),
        contains('sinflar topilmadi'),
      );
      // Ro'yxat tekshiruvi: `invalid('audience.classIds')` — maydonsiz.
      expect(
        sendFailureText(const ValidationFailure(message: 'audience.classIds'), _fallback),
        contains('sinflar topilmadi'),
      );
      expect(
        sendFailureText(const NetworkFailure(DioExceptionType.receiveTimeout), _fallback),
        contains("yuborilgan bo'lishi mumkin"),
      );
      expect(
        sendFailureText(const RequestFailure(statusCode: 409, code: 'IDEMPOTENCY_IN_PROGRESS'), _fallback),
        contains('hali yuborilmoqda'),
      );
      expect(sendFailureText(const RequestFailure(statusCode: 403), _fallback), contains("huquqingiz yo'q"));
      expect(sendFailureText(const RequestFailure(statusCode: 500), _fallback), 'umumiy');
    });

    test('ustoz bildirgani: qisqa ism bilan', () {
      final now = DateTime.utc(2026, 12, 9, 6);
      expect(
        escalatedByLine('Tosheva Malika', DateTime.utc(2026, 12, 9, 4, 40), now),
        startsWith('Tosheva\u00A0M. yubordi · '),
      );
      expect(escalatedByTitle('Tosheva Malika'), 'Tosheva\u00A0M. yubordi', reason: "gap ichida ism bo'linmaydi");
    });
  });
}
