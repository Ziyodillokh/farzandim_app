// «Dars jadvali» sof qoidalari: to'r ↔ API, kunni nusxalash, tekshiruv, server 400 xatosini kataklarga bog'lash, fan
// matnlari, o'qituvchi taklifi, o'rinbosar sanalari, «Haftalik jadval» dars holati va guruhlashlar.

import 'package:farzandim_teacher/features/home/data/today_repository.dart' show LessonState;
import 'package:farzandim_teacher/features/timetable/domain/class_timetable.dart';
import 'package:farzandim_teacher/features/timetable/domain/my_week.dart';
import 'package:farzandim_teacher/features/timetable/domain/school_dates.dart';
import 'package:farzandim_teacher/features/timetable/domain/substitution.dart';
import 'package:farzandim_teacher/features/timetable/domain/teacher_choices.dart';
import 'package:farzandim_teacher/features/timetable/domain/timetable_grid.dart';
import 'package:farzandim_teacher/features/timetable/domain/timetable_subjects.dart';
import 'package:farzandim_teacher/features/timetable/presentation/my_week_page.dart' show lessonStateAt;
import 'package:farzandim_teacher/features/timetable/presentation/timetable_classes_page.dart';
import 'package:farzandim_teacher/features/timetable/presentation/timetable_texts.dart';
import 'package:farzandim_teacher/features/timetable/presentation/widgets/substitution_add_sheet.dart';
import 'package:farzandim_teacher/features/timetable/presentation/widgets/substitutions_view.dart';
import 'package:flutter_test/flutter_test.dart';

import 'timetable_support.dart';

const _nb = '\u00A0';

ClassTimetable _timetable() => ClassTimetable.fromJson(timetableJson());

void main() {
  group("to'r", () {
    test("saqlangan jadval → to'r: faqat qotirilgan o'qituvchi tanlangan, tanaffus va smenadan tashqari tushadi", () {
      final timetable = ClassTimetable.fromJson(
        timetableJson(
          lessons: [
            ...defaultLessons(),
            lessonJson('x1', 7, 1, 'math'),
            lessonJson('x2', 1, 9, 'math'),
          ],
        ),
      );
      final grid = gridOf(timetable);

      expect(timetable.shift.periodNos, [1, 2, 3, 4]);
      expect(timetable.shift.period(3)?.start, '10:00');
      expect(grid.keys, unorderedEquals(['1:1', '1:2', '3:1', '3:2', '3:3']));
      expect(grid['1:1']?.teacherStaffId, '', reason: "avtomatik o'qituvchi tanlangan hisoblanmaydi");
      expect(grid['1:2']?.teacherStaffId, 'st-eng');
      expect(grid['3:3']?.teacherName, 'Qodirov Anvar');
    });

    test("PUT tanasi: kun va dars tartibida, o'qituvchi doim aniq (id yoki null), bo'sh xona yuborilmaydi", () {
      final timetable = _timetable();
      final grid = setCell(gridOf(timetable), 2, 4, const CellValue(subject: 'physics', teacherStaffId: 'st-phys'));
      final payload = lessonsPayload(grid, timetable.shift);

      expect(payload.slots.map((slot) => cellKey(slot.weekday, slot.periodNo)), [
        '1:1',
        '1:2',
        '2:4',
        '3:1',
        '3:2',
        '3:3',
      ]);
      expect(payload.lessons.first, {'weekday': 1, 'periodNo': 1, 'subject': 'math', 'teacherStaffId': null});
      expect(payload.lessons[2], {'weekday': 2, 'periodNo': 4, 'subject': 'physics', 'teacherStaffId': 'st-phys'});
      expect(payload.lessons[1], {
        'weekday': 1,
        'periodNo': 2,
        'subject': 'english',
        'room': '204',
        'teacherName': 'Ergasheva Lola',
        'teacherStaffId': 'st-eng',
      });
    });

    test("kunni nusxalash: maqsad kun butunlay almashadi, nechtasi yo'qolishi oldindan aytiladi", () {
      final timetable = _timetable();
      final grid = gridOf(timetable);
      final periods = timetable.shift.periodNos;

      expect(overwriteCount(grid, from: 1, to: 3, periodNos: periods), 1, reason: "3-dars «Robototexnika» yo'qoladi");
      final copied = copyDay(grid, from: 1, to: 3, periodNos: periods);
      expect(lessonsOnDay(copied, 3, periods), 2);
      expect(copied['3:3'], isNull);
      expect(copied['3:2'], grid['1:2']);
      expect(changedCells(grid, copied), {'3:3'}, reason: '3:1 va 3:2 bir xil edi');
      expect(copyDay(grid, from: 1, to: 1, periodNos: periods), same(grid));
      expect(overwriteCount(grid, from: 1, to: 2, periodNos: periods), 0);
    });

    test("tekshiruv: fansiz katak, uzun xona; bo'sh katak — xato emas", () {
      expect(validateCell(null), isNull);
      expect(validateCell(const CellValue(room: '204')), CellError.subjectRequired);
      expect(validateCell(CellValue(subject: 'math', room: 'x' * 21)), CellError.roomTooLong);
      expect(validateCell(CellValue(subject: 'x' * 61)), CellError.subjectTooLong);
      final errors = validateGrid({
        '2:1': const CellValue(room: '7'),
        '7:1': const CellValue(room: '7'),
      }, _timetable().shift);
      expect(errors, {'2:1': CellError.subjectRequired}, reason: 'smenadan tashqari katak saqlanmaydi');
    });

    test("server 400: bir nechta bo'lak `;` bilan, indeks yuborilgan tartib bo'yicha", () {
      const sent = [(weekday: 1, periodNo: 1), (weekday: 1, periodNo: 2), (weekday: 3, periodNo: 4)];
      final mapped = mapSaveError(
        'lessons.2.teacherStaffId: errors.form.invalidTeacher; lessons.0.subject: errors.form.customSubjectLimit',
        sent,
      );
      expect(mapped.cells, {'3:4': CellError.teacherInvalid, '1:1': CellError.subjectLimit});
      expect(mapped.hasUnmapped, isFalse);

      expect(mapSaveError('lessons.1.subject: errors.form.tooShort', sent).cells, {'1:2': CellError.subjectTooShort});
      expect(mapSaveError('lessons.1.teacherName: errors.form.tooLong', sent).cells, {'1:2': CellError.teacherTooLong});
      final unknown = mapSaveError('lessons: errors.timetable.periodNotInShift', sent);
      expect(unknown.cells, isEmpty);
      expect(unknown.hasUnmapped, isTrue);
      expect(mapSaveError('lessons.9.subject: errors.form.required', sent).hasUnmapped, isTrue);
    });
  });

  group('fanlar', () {
    test("Growth kaliti ↔ nomi, solishtirish, o'qituvchi qamrovi", () {
      expect(timetableSubjectLabel('math'), 'Matematika');
      expect(timetableSubjectLabel('Robototexnika'), 'Robototexnika');
      expect(timetableTextOf('MATH'), 'math');
      expect(builtinSubjectOf('matematika'), 'MATH');
      expect(sameSubject('math', 'Matematika'), isTrue);
      expect(sameSubject('Robototexnika', 'robototexnika '), isTrue);
      expect(sameSubject('math', 'physics'), isFalse);
      expect(teachesSubject(subjects: const ['ALGEBRA'], customSubjects: const [], text: 'math'), isTrue);
      expect(
        teachesSubject(subjects: const [], customSubjects: const ['Robototexnika'], text: 'robototexnika'),
        isTrue,
      );
      expect(positionMentions("Matematika o'qituvchisi", 'math'), isTrue);
    });

    test("tez tugmalar: hozirgi fan, sinf o'qituvchilari fanlari, qoralamadagi fanlar — takrorsiz", () {
      final timetable = _timetable();
      final subjects = suggestedSubjects(
        classTeachers: timetable.teachers,
        draft: gridOf(timetable),
        current: 'Shaxmat',
      );
      expect(subjects.first, 'Shaxmat');
      expect(subjects, containsAll(['math', 'english', 'physics', 'Robototexnika']));
      expect(subjects.where((subject) => sameSubject(subject, 'math')), hasLength(1));
    });
  });

  group("o'qituvchi taklifi", () {
    test("sinfda shu fanning bitta o'qituvchisi — o'zi tanlanadi; maktab o'qituvchilari keyin", () {
      final timetable = _timetable();
      final choices = teacherChoices(
        subject: 'physics',
        classTeachers: timetable.teachers,
        schoolTeachers: const [
          (staffId: 'st-x', fullName: 'Boboyev Sardor', position: "Fizika o'qituvchisi"),
          (staffId: 'st-y', fullName: 'Avazova Gulnora', position: "Tarix o'qituvchisi"),
        ],
        draft: gridOf(timetable),
        editingKey: '2:4',
      );
      expect(choices.preselect, 'st-phys');
      expect(choices.suggested.map((option) => option.staffId), ['st-phys', 'st-x']);
      expect(choices.others.map((option) => option.staffId), ['st-math', 'st-y', 'st-eng'], reason: "ism bo'yicha");
      expect(choices.nameOf('st-x'), 'Boboyev Sardor');
    });

    test("qoralamada shu fanga qotirilgan o'qituvchi — eng yangi qaror", () {
      final timetable = _timetable();
      final draft = setCell(gridOf(timetable), 2, 1, const CellValue(subject: 'math', teacherStaffId: 'st-phys'));
      final choices = teacherChoices(
        subject: 'Matematika',
        classTeachers: timetable.teachers,
        schoolTeachers: const [],
        draft: draft,
        editingKey: '4:1',
      );
      expect(choices.preselect, 'st-phys');
    });

    test("fan tanlanmagan — sinf o'qituvchilari boshida, o'zi tanlanmaydi", () {
      final choices = teacherChoices(
        subject: '',
        classTeachers: _timetable().teachers,
        schoolTeachers: const [(staffId: 'st-x', fullName: 'Boboyev Sardor', position: '')],
        draft: const {},
        editingKey: '1:1',
      );
      expect(choices.preselect, isNull);
      expect(choices.suggested, hasLength(3));
      expect(choices.others.single.staffId, 'st-x');
    });
  });

  group('sanalar va matnlar', () {
    test("kun kalitlari, hafta boshi, o'rinbosar sanalari (60 kun, faqat smena kunlari)", () {
      expect(isoWeekdayOf('2026-12-09'), 3);
      expect(weekStartOf('2026-12-09'), '2026-12-07');
      expect(addDays('2026-12-29', 5), '2027-01-03');
      expect(daysBetween('2026-12-09', '2026-12-14'), 5);
      expect(parseDayKey('2026-02-30'), isNull);
      final dates = substitutionDates(today: '2026-12-09', weekdays: const [1, 2, 3, 4, 5, 6]);
      expect(dates.first, '2026-12-09');
      expect(dates, isNot(contains('2026-12-13')), reason: 'yakshanba');
      expect(dates.last, '2027-02-06');
    });

    test("sarlavhalar: «Bugun», «Ertaga», hafta oralig'i, saqlash natijasi", () {
      expect(dayTitle('2026-12-09', today: '2026-12-09'), 'Bugun$_nb· 9⁠-⁠dekabr');
      expect(dayTitle('2026-12-10', today: '2026-12-09'), 'Ertaga$_nb· 10⁠-⁠dekabr');
      expect(dayTitle('2026-12-12', today: '2026-12-09'), 'Shanba$_nb· 12⁠-⁠dekabr');
      expect(weekRangeText('2026-12-07', '2026-12-12', today: '2026-12-09'), '7–12⁠-⁠dekabr');
      expect(saveDoneText(noTeachingSync), 'Jadval saqlandi');
      expect(
        saveDoneText((created: 2, ended: 1)),
        "Jadval saqlandi. Dars yuklamasi: 2${_nb}ta qo'shildi, 1${_nb}ta tugatildi.",
      );
      expect(cellSubtitle(teacher: '', room: '204'), "O'qituvchi belgilanmagan$_nb· 204${_nb}xona");
    });

    test("«Haftalik jadval»: bugungi dars holati Toshkent soati bo'yicha", () {
      final day = WeekDay.fromJson((thisWeekJson()['days']! as List)[2] as Map<String, Object?>);
      final now = DateTime.utc(2026, 12, 9, 3, 33); // 08:33
      expect(lessonStateAt(day.lessons[0], day.lessons, now), LessonState.now);
      expect(lessonStateAt(day.lessons[1], day.lessons, now), LessonState.next);
      expect(lessonStateAt(day.lessons[0], day.lessons, DateTime.utc(2026, 12, 9, 4)), LessonState.done);
    });

    test("«Haftalik jadval»: ikki smenadagi darslar boshlanish vaqti bo'yicha tartiblanadi", () {
      Map<String, Object?> lesson(int periodNo, String start, String end) => {
        'classId': 'c-$periodNo-$start',
        'className': '5-A',
        'subject': 'math',
        'periodNo': periodNo,
        'start': start,
        'end': end,
      };
      final day = WeekDay.fromJson({
        'date': '2026-12-14',
        'weekday': 1,
        'holiday': null,
        'lessons': [lesson(1, '13:30', '14:15'), lesson(2, '08:55', '09:40'), lesson(1, '08:00', '08:45')],
      });
      expect(day.lessons.map((item) => item.start), ['08:00', '08:55', '13:30']);
    });

    test("guruhlash: sinflar parallel bo'yicha (noma'lum — oxirida), o'rinbosarlar sana bo'yicha", () {
      final classes = [
        SchoolClassItem.fromJson(classJson('c-10', '10-A')),
        SchoolClassItem.fromJson(classJson('c-x', 'Tayyorlov', grade: 0)),
        SchoolClassItem.fromJson(classJson('c-5b', '5-B')),
        SchoolClassItem.fromJson(classJson('c-5a', '5-A')),
      ];
      final groups = groupByGrade(classes);
      expect(groups.map((group) => group.grade), [5, 10, 0]);
      expect(groups.first.classes.map((item) => item.name), ['5-A', '5-B']);
      expect(gradeTitle(0), 'Boshqa sinflar');

      final board = SubstitutionBoard.fromJson(
        substitutionsJson(
          items: [
            substitutionJson('a', date: '2026-12-11', periodNo: 3),
            substitutionJson('b', periodNo: 2),
            substitutionJson('c'),
          ],
        ),
      );
      final dates = groupByDate(board.items);
      expect(dates.map((group) => group.date), ['2026-12-10', '2026-12-11']);
      expect(dates.first.items.map((item) => item.id), ['c', 'b']);
      expect(board.takenPeriods('2026-12-10'), {1, 2});
      expect(board.staff, hasLength(3));
    });
  });
}
