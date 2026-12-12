import { describe, expect, it } from 'vitest';

import type { TeachingAssignment, TimetableTeacherOption } from '@/data/contracts';
import { cellKey, type CellValue, type Grid } from '../grid';
import { type TeacherChoiceInput, teacherChoices } from '../teacher-options';

const cell = (subject: string, teacherStaffId = ''): CellValue => ({ subject, room: '', teacherName: '', teacherStaffId });

const classTeacher = (staffId: string, fullName: string, subjects: TimetableTeacherOption['subjects'], customSubjects: string[] = []): TimetableTeacherOption => ({
  staffId,
  fullName,
  subjects,
  customSubjects,
});

const assignment = (staffId: string, className: string, subject: TeachingAssignment['subject'], subjectName: string | null = null): TeachingAssignment => ({
  id: `${staffId}-${className}-${subject}`,
  staffId,
  staffName: staffId,
  staffRole: 'TEACHER',
  classId: className,
  className,
  subject,
  customSubjectId: subjectName ? `cs-${subjectName}` : null,
  subjectName,
  groupName: null,
  startsOn: '2026-09-01',
  endsOn: null,
  active: true,
  createdAt: '2026-09-01T08:00:00',
});

const MALIKA = classTeacher('malika', 'Tosheva Malika', ['MATH', 'ALGEBRA']);
const DILNOZA = classTeacher('dilnoza', 'Karimova Dilnoza', ['ENGLISH']);
const STAFF = [
  { id: 'malika', fullName: 'Tosheva Malika', position: 'Matematika oʻqituvchisi' },
  { id: 'dilnoza', fullName: 'Karimova Dilnoza', position: 'Ingliz tili oʻqituvchisi' },
  { id: 'aziz', fullName: 'Aliyev Aziz', position: 'Fizika oʻqituvchisi' },
  { id: 'bekzod', fullName: 'Rasulov Bekzod', position: '' },
];

const input = (over: Partial<TeacherChoiceInput>): TeacherChoiceInput => ({
  subject: null,
  classTeachers: [MALIKA, DILNOZA],
  draft: {},
  editingKey: cellKey(1, 1),
  customs: [],
  ...over,
});

const ids = (list: { staffId: string }[]) => list.map((o) => o.staffId);

describe("jadval katagi: o'qituvchi tanlovi", () => {
  it("fan tanlanmagan — taklif yo'q, hammasi ism bo'yicha, o'zi tanlanmaydi", () => {
    const result = teacherChoices(input({ staff: STAFF }));

    expect(result.suggested).toEqual([]);
    expect(ids(result.others)).toEqual(['aziz', 'dilnoza', 'bekzod', 'malika']);
    expect(result.preselect).toBeNull();
  });

  it("sinfda shu fanni bitta o'qituvchi o'tsa — u birinchi va o'zi tanlanadi; yaqin fan (Algebra) ham hisoblanadi", () => {
    const result = teacherChoices(input({ subject: { kind: 'builtin', key: 'GEOMETRY' }, staff: STAFF }));

    expect(result.preselect).toBe('malika');
    expect(ids(result.suggested)[0]).toBe('malika');
    expect(ids(result.others)).toEqual(expect.arrayContaining(['dilnoza', 'bekzod']));
  });

  it("maktab yuklamasi (sinflari bilan) va lavozim bo'yicha taklif qilinadi", () => {
    const assignments = [assignment('aziz', '9-B', 'PHYSICS'), assignment('aziz', '10-A', 'PHYSICS'), assignment('aziz', '8-A', 'CHEMISTRY')];

    const result = teacherChoices(input({ subject: { kind: 'builtin', key: 'PHYSICS' }, staff: STAFF, assignments }));

    expect(result.suggested).toEqual([{ staffId: 'aziz', fullName: 'Aliyev Aziz', classNames: ['9-B', '10-A'], position: 'Fizika oʻqituvchisi' }]);
    expect(result.preselect).toBeNull();
    expect(ids(result.others)).toEqual(['dilnoza', 'bekzod', 'malika']);
  });

  it("qoralamadagi boshqa katakda shu fanga tanlangan o'qituvchi — sinf yuklamasidan ustun", () => {
    const draft: Grid = { [cellKey(2, 1)]: cell('math', 'aziz'), [cellKey(1, 1)]: cell('math', 'bekzod') };

    const result = teacherChoices(input({ subject: { kind: 'builtin', key: 'MATH' }, staff: STAFF, draft }));

    expect(result.preselect).toBe('aziz');
    expect(ids(result.suggested)).toEqual(['aziz', 'malika']);
  });

  it("ikki o'qituvchi bo'lsa — o'zi tanlanmaydi", () => {
    const second = classTeacher('aziz', 'Aliyev Aziz', ['MATH']);

    const result = teacherChoices(input({ subject: { kind: 'builtin', key: 'MATH' }, classTeachers: [MALIKA, second], staff: STAFF }));

    expect(result.preselect).toBeNull();
    expect(ids(result.suggested)).toEqual(['aziz', 'malika']);
  });

  it("maktab fani: sinf o'qituvchisining maktab fanlari nomi bo'yicha", () => {
    const robo = classTeacher('bekzod', 'Rasulov Bekzod', ['OTHER'], ['Robototexnika']);

    const result = teacherChoices(input({ subject: { kind: 'custom', id: 'cs-1', name: 'Robototexnika' }, classTeachers: [MALIKA, robo] }));

    expect(result.preselect).toBe('bekzod');
    expect(ids(result.suggested)).toEqual(['bekzod']);
  });

  it("sinfda fan o'qituvchisi yo'q — boshlang'ich sinf o'qituvchisi taklif qilinadi", () => {
    const primary = classTeacher('nodira', 'Usmonova Nodira', ['PRIMARY']);

    const result = teacherChoices(input({ subject: { kind: 'builtin', key: 'MUSIC' }, classTeachers: [primary] }));

    expect(result.preselect).toBe('nodira');
  });

  it("sinf rahbari (`staff` yo'q) — faqat sinf o'qituvchilari ro'yxatda", () => {
    const result = teacherChoices(input({ subject: { kind: 'builtin', key: 'ENGLISH' } }));

    expect(ids([...result.suggested, ...result.others]).sort()).toEqual(['dilnoza', 'malika']);
    expect(result.preselect).toBe('dilnoza');
  });
});

describe("jadval katagi: yozilgan ism bo'yicha o'qituvchi", () => {
  it("sinfda yuklama yo'q, lekin shu fan kataklarida «Familiya I.O.» yozilgan — mos xodim o'zi tanlanadi", () => {
    const draft: Grid = { [cellKey(1, 1)]: { ...cell('physics'), teacherName: 'Aliyev A.' }, [cellKey(2, 1)]: { ...cell('math'), teacherName: 'Rasulov B.' } };

    const result = teacherChoices(input({ subject: { kind: 'builtin', key: 'PHYSICS' }, staff: STAFF, draft }));

    expect(result.preselect).toBe('aziz');
    expect(ids(result.suggested)[0]).toBe('aziz');
  });

  it("sinf yuklamasi ismdan ustun", () => {
    const draft: Grid = { [cellKey(2, 1)]: { ...cell('english'), teacherName: 'Aliyev A.' } };

    expect(teacherChoices(input({ subject: { kind: 'builtin', key: 'ENGLISH' }, staff: STAFF, draft })).preselect).toBe('dilnoza');
  });
});
