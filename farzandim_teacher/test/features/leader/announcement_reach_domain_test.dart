// E'lon qamrovi (`GET /leader/announcements/reach`, backend PR #120): so'rov parametrlari, javobni o'qish, varaqdagi
// matnlar (son va so'z bo'linmaydi; «Shoshilinch» tanaffusga qaramaydi) va «Xabarlar» nishoni yig'indisi.

import 'package:farzandim_teacher/features/leader/application/leader_inbox_badge.dart';
import 'package:farzandim_teacher/features/leader/domain/announcement_reach.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_announcement.dart';
import 'package:farzandim_teacher/features/leader/presentation/leader_message_texts.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import 'messages_support.dart';

const _nbsp = ' ';

void main() {
  group('AnnouncementAudience', () {
    test("so'rov: sinflar faqat CLASSES da (vergul bilan), o'quvchilar bayrog'i faqat vasiylarga", () {
      const draft = AnnouncementDraft(
        target: AnnouncementTarget.classes,
        title: 'T',
        body: 'B',
        classIds: ['c-5a', 'c-7a'],
        includeStudents: true,
        urgent: true,
      );
      expect(draft.audience.toQuery(), {'target': 'CLASSES', 'classIds': 'c-5a,c-7a', 'includeStudents': 'true'});
      expect(const AnnouncementAudience(target: AnnouncementTarget.school).toQuery(), {
        'target': 'SCHOOL',
        'includeStudents': 'false',
      });

      // Formada qolgan sinflar va o'quvchilar bayrog'i boshqa auditoriyaga ketmaydi.
      const staff = AnnouncementDraft(
        target: AnnouncementTarget.staff,
        title: 'T',
        body: 'B',
        classIds: ['c-5a'],
        includeStudents: true,
      );
      expect(staff.audience, const AnnouncementAudience(target: AnnouncementTarget.staff));
      expect(staff.audience.toQuery(), {'target': 'STAFF'});
    });

    test("tenglik: sarlavha, matn va «Shoshilinch» qamrovni o'zgartirmaydi", () {
      const a = AnnouncementDraft(target: AnnouncementTarget.classes, title: 'A', body: 'A', classIds: ['c1']);
      const b = AnnouncementDraft(
        target: AnnouncementTarget.classes,
        title: 'B',
        body: 'B',
        classIds: ['c1'],
        urgent: true,
      );
      expect(a.audience, b.audience);
      expect(a.audience.hashCode, b.audience.hashCode);
      expect(
        a.audience,
        isNot(const AnnouncementAudience(target: AnnouncementTarget.classes, classIds: ['c1', 'c2'])),
      );
    });
  });

  group('AnnouncementReach.fromJson', () {
    test('vasiylarga: sonlar va tanaffus (Toshkent devor soati)', () {
      final reach = AnnouncementReach.fromJson(guardianReachJson(includeStudents: true)) as GuardianReach;
      expect(reach.guardians, 312);
      expect(reach.linked, 280);
      expect(reach.sms, 32);
      expect(reach.students, 540);
      expect(reach.includeStudents, isTrue);
      expect(reach.breakAt, DateTime.utc(2026, 12, 9, 3, 45));
      expect((AnnouncementReach.fromJson(guardianReachJson(breakAt: null)) as GuardianReach).breakAt, isNull);
    });

    test('xodimlarga: faqat son', () {
      final reach = AnnouncementReach.fromJson(staffReachJson(staff: 7));
      expect(reach, isA<StaffReach>().having((r) => r.staff, 'staff', 7));
    });

    test('buzilgan javob — ProtocolFailure (varaq sonlarsiz ochiladi)', () {
      for (final json in <Map<String, Object?>>[
        {...guardianReachJson(), 'guardians': -1},
        {...guardianReachJson(), 'linked': '280'},
        {...guardianReachJson(), 'breakAt': 'ertaga'},
        {...guardianReachJson(), 'target': 'PARENTS'},
        {'target': 'STAFF', 'breakAt': null},
      ]) {
        expect(() => AnnouncementReach.fromJson(json), throwsA(isA<ProtocolFailure>()), reason: '$json');
      }
    });
  });

  group('varaq matnlari', () {
    const guardians = GuardianReach(guardians: 312, linked: 280, sms: 32, students: 540, includeStudents: false);
    final now = DateTime.utc(2026, 12, 9, 3, 33);

    test("kimga: ota-ona (o'quvchilar — faqat ularga ham yuborilsa) yoki xodim; son va so'z bo'linmaydi", () {
      expect(reachWho(guardians), '312${_nbsp}ota-ona');
      expect(
        reachWho(const GuardianReach(guardians: 312, linked: 280, sms: 32, students: 540, includeStudents: true)),
        "312${_nbsp}ota-ona · 540${_nbsp}o'quvchi",
      );
      expect(reachWho(const StaffReach(staff: 54)), '54${_nbsp}xodim');
    });

    test('qanday yetadi: ilovada va SMS; nol qism yozilmaydi', () {
      expect(reachChannels(guardians), '280${_nbsp}ilovada, 32${_nbsp}SMS');
      expect(
        reachChannels(const GuardianReach(guardians: 5, linked: 0, sms: 5, students: 0, includeStudents: false)),
        '5${_nbsp}SMS',
      );
      expect(
        reachChannels(const GuardianReach(guardians: 0, linked: 0, sms: 0, students: 0, includeStudents: false)),
        isNull,
      );
      expect(reachChannels(const StaffReach(staff: 54)), isNull);
    });

    test("qachon: server tanaffusi yoki «Hozir»; «Shoshilinch» — har doim darhol; xodimlarga — o'z tanaffusida", () {
      final atBreak = GuardianReach(
        guardians: 1,
        linked: 1,
        sms: 0,
        students: 0,
        includeStudents: false,
        breakAt: DateTime.utc(2026, 12, 9, 3, 45),
      );
      expect(
        draftWhenText(AnnouncementTarget.school, urgent: false, reach: atBreak, now: now),
        'Tanaffusda · 08:45',
      );
      expect(
        draftWhenText(AnnouncementTarget.school, urgent: true, reach: atBreak, now: now),
        'Darhol — dars va sokin soatda ham',
      );
      expect(draftWhenText(AnnouncementTarget.classes, urgent: false, reach: guardians, now: now), 'Hozir');
      expect(
        draftWhenText(AnnouncementTarget.staff, urgent: false, reach: const StaffReach(staff: 3), now: now),
        "Lentada darhol, push — har biriga o'z tanaffusida",
      );
      // Ertangi tanaffus — sana bilan.
      final tomorrow = GuardianReach(
        guardians: 1,
        linked: 1,
        sms: 0,
        students: 0,
        includeStudents: false,
        breakAt: DateTime.utc(2026, 12, 10, 3, 45),
      );
      expect(
        draftWhenText(AnnouncementTarget.school, urgent: false, reach: tomorrow, now: now),
        'Tanaffusda · 10.12$_nbsp·${_nbsp}08:45',
      );
    });
  });

  test("nishon: tegishli qismlar yig'indisi, 403 qismi — hisobga kirmaydi", () {
    expect(const LeaderInboxBadge(escalations: 2, unread: 1).total, 3);
    expect(const LeaderInboxBadge(unread: 4).total, 4);
    expect(const LeaderInboxBadge().total, 0);
  });
}
