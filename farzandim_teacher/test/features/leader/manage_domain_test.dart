// «Boshqaruv» domeni: telefon shakli, amal kaliti (`Idempotency-Key`), School Mode sarlavhasi, xodim holati va karta
// raqami; server javobidagi yangi maydonlar (bugun ilovada, o'quvchi kodi va kirishi, ota-onalarga xabar natijasi).

import 'package:farzandim_teacher/features/leader/application/action_key.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_staff.dart';
import 'package:farzandim_teacher/features/leader/domain/leader_student.dart';
import 'package:farzandim_teacher/features/leader/domain/school_mode.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/school_mode_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/staff_texts.dart';
import 'package:farzandim_teacher/features/leader/presentation/manage/student_card_texts.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:parvoz_core/parvoz_core.dart';

import 'manage_support.dart';

void main() {
  test('telefon: 9 raqam yoki 998 bilan — server shakli, boshqasi — null', () {
    expect(uzPhone('90 123 45 67'), '+998901234567');
    expect(uzPhone('+998 (90) 123-45-67'), '+998901234567');
    expect(uzPhone('998901234567'), '+998901234567');
    expect(uzPhone('12345'), isNull);
    expect(uzPhone('+7 901 234 56 78'), isNull);
  });

  group('amal kaliti', () {
    test("o'sha amal — o'sha kalit; boshqasi — yangi", () {
      final key = ActionKey<String>();
      final first = key.keyFor('a');
      expect(key.keyFor('a'), first);
      expect(key.keyFor('b'), isNot(first));
    });

    test("server saqlaydigan xato — yangi kalit; tarmoq va 5xx — o'shasi", () {
      final key = ActionKey<String>();
      final first = key.keyFor('a');
      key.settle(const NetworkFailure());
      expect(key.keyFor('a'), first);
      key.settle(const RequestFailure(statusCode: 503));
      expect(key.keyFor('a'), first);
      key.settle(const RequestFailure(statusCode: 409));
      final second = key.keyFor('a');
      expect(second, isNot(first));
      key.clear();
      expect(key.keyFor('a'), isNot(second));
    });
  });

  test('School Mode sarlavhasi: dars, darsdan oldin, favqulodda', () {
    final lesson = schoolModeHeadline(SchoolModeOverview.fromJson(overviewJson()));
    expect(lesson.title, 'Yoqilgan · 3-dars');
    expect(lesson.badge.label, 'Ishlayapti');

    final before = schoolModeHeadline(SchoolModeOverview.fromJson(overviewJson(phase: 'BEFORE')));
    expect(before.title, 'Darslar 08:00 da boshlanadi');
    expect(before.badge.label, 'Kutmoqda');

    final emergency = schoolModeHeadline(SchoolModeOverview.fromJson(overviewJson(emergency: true)));
    expect(emergency.title, 'Favqulodda: telefonlar ochiq');
    expect(emergency.subtitle, 'Butun maktab');
  });

  test("noma'lum bosqichli smena e'tiborsiz qoldiriladi", () {
    final json = overviewJson(phase: 'SOMETHING_NEW');
    expect(SchoolModeOverview.fromJson(json).shifts, isEmpty);
  });

  test('xodim holati va ilovaga ulash sharti', () {
    expect(staffStatus(active: false, appConnected: true).label, "To'xtatilgan");
    expect(staffStatus(active: true, appConnected: false).label, 'Ulanmagan');
    expect(staffStatus(active: true, appConnected: true).label, 'Faol');

    expect(StaffCard.fromJson(staffCardJson()).canLinkApp, isTrue);
    expect(StaffCard.fromJson(staffCardJson(active: false)).canLinkApp, isFalse);
    expect(
      StaffCard.fromJson({
        ...staffCardJson(),
        'homeroomClasses': const <Object?>[],
        'teaching': const <Object?>[],
      }).canLinkApp,
      isFalse,
    );
    expect(StaffCard.fromJson(staffCardJson(role: 'PSYCHOLOGIST')).canLinkApp, isFalse);
  });

  test("karta raqami guruhlab, bo'linmaydi", () {
    expect(cardNumberText('0024001912'), '0024 0019 12');
    expect(cardNumberText('ABC'), 'ABC');
  });

  group('server javobi', () {
    test('xodimlar: «bugun ilovada» — server sonidan; eski serverda — ulanganlar soni', () {
      final directory = StaffDirectory.fromJson(staffListJson(inAppToday: 1));
      expect((directory.total, directory.connected, directory.inAppToday), (5, 3, 1));

      final old = staffListJson();
      (old['summary']! as Map<String, Object?>).remove('inAppToday');
      expect(StaffDirectory.fromJson(old).inAppToday, 3);
    });

    test("o'quvchi: kod, bugungi kirish, ilovadagi vasiy", () {
      final student = LeaderStudent.fromJson(leaderStudentJson());
      expect(student.studentCode, 'P-0912');
      expect(student.entryToday?.time, '08:41');
      expect(student.entryToday?.method, EntryMethod.card);
      expect(student.guardians.single.inApp, isTrue);
      expect(student.hasGuardianInApp, isTrue);

      final offline = LeaderStudent.fromJson(leaderStudentJson(guardianInApp: false, entry: null));
      expect(offline.entryToday, isNull);
      expect(offline.hasGuardianInApp, isFalse);

      final legacy = leaderStudentJson()..remove('studentCode');
      (legacy['guardians']! as List).cast<Map<String, Object?>>().single.remove('inApp');
      final parsed = LeaderStudent.fromJson(legacy);
      expect(parsed.studentCode, isNull);
      expect(parsed.hasGuardianInApp, isFalse, reason: "noma'lum — xabar va'da qilinmaydi");
    });

    test("o'quvchilar soni va kartasizlar", () {
      final summary = StudentsSummary.fromJson(studentsSummaryJson(total: 30, withoutCard: 2));
      expect((summary.total, summary.withoutCard), (30, 2));
    });

    test("favqulodda: ota-onalarga xabar natijasi faqat so'ralganda", () {
      expect(EmergencyState.fromJson(emergencyJson(active: true)).parentMessage, isNull);
      final state = EmergencyState.fromJson({
        ...emergencyJson(active: true),
        'parentMessage': const {'status': 'SENT', 'announcementId': 'an-1', 'recipients': 2},
      });
      expect(state.parentMessage?.sent, isTrue);
      expect(state.parentMessage?.recipients, 2);
    });

    test('istisno: ism, sinf, muddat, sabab, kim berdi', () {
      final exception = ModeException.fromJson(exceptionJson('ex-1'));
      expect(exception.studentName, 'Aliyev Ali');
      expect(exception.className, '6-B');
      expect(exception.until, DateTime.utc(2026, 12, 9, 9, 30));
      expect(exception.reason, 'Shifokor qabuli');
      expect(exception.byName, 'Tosheva Malika');
    });
  });
}
