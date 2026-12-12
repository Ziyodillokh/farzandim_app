import { SchoolSubjectKey } from '@prisma/client';
import { nameMatches, normalizeText, resolveLessonTeacher, subjectKeysOf, TeachingCandidate } from './lesson-teacher';

const malika: TeachingCandidate = { staffId: 'malika', fullName: 'Tosheva Malika Akmalovna', subject: SchoolSubjectKey.MATH, customName: null };
const dilnoza: TeachingCandidate = { staffId: 'dilnoza', fullName: 'Karimova Dilnoza', subject: SchoolSubjectKey.ALGEBRA, customName: null };
const jasur: TeachingCandidate = { staffId: 'jasur', fullName: 'Raximov Jasur', subject: SchoolSubjectKey.LITERATURE, customName: null };
const unset: TeachingCandidate = { staffId: 'unset', fullName: 'Nazarova Saida', subject: null, customName: null };

const lesson = (over: Partial<{ subject: string; teacherName: string | null; teacherStaffId: string | null; teacherPinned: boolean }> = {}) => ({
  subject: 'math',
  teacherName: null,
  teacherStaffId: null,
  teacherPinned: false,
  ...over,
});

describe('subjectKeysOf', () => {
  it('maps LearningSubject keys, Uzbek names and SchoolSubjectKey values', () => {
    expect(subjectKeysOf('math')).toEqual(['MATH', 'ALGEBRA', 'GEOMETRY']);
    expect(subjectKeysOf('algebra')).toEqual(['ALGEBRA', 'MATH']);
    expect(subjectKeysOf(' Adabiyot ')).toEqual(['LITERATURE']);
    expect(subjectKeysOf('Oʻzbek tili')).toEqual(['UZBEK', 'NATIVE']);
    expect(subjectKeysOf('physical_education')).toEqual(['PHYSICAL_EDUCATION']);
    expect(subjectKeysOf('Robototexnika')).toEqual([]);
  });

  it('normalizeText unifies apostrophes, case and spaces', () => {
    expect(normalizeText('  O‘zbek   TILI ')).toBe("o'zbek tili");
  });
});

describe('nameMatches', () => {
  it('full name or surname with initials', () => {
    expect(nameMatches('Tosheva Malika Akmalovna', malika.fullName)).toBe(true);
    expect(nameMatches('tosheva  malika  akmalovna', malika.fullName)).toBe(true);
    expect(nameMatches('Tosheva M.', malika.fullName)).toBe(true);
    expect(nameMatches('Tosheva M. A.', malika.fullName)).toBe(true);
    expect(nameMatches('Tosheva M.A.', malika.fullName)).toBe(true);
  });

  it('Uzbek digraph initials: Sh, Ch, Oʻ, Gʻ', () => {
    expect(nameMatches('Sharipov Sh.', 'Sharipov Shavkat')).toBe(true);
    expect(nameMatches('Karimov Oʻ.', 'Karimov Oʻtkir')).toBe(true);
    expect(nameMatches("Rasulova G'.", 'Rasulova Gʻulom')).toBe(true);
    expect(nameMatches('Aliyev Ch.', 'Aliyev Chori')).toBe(true);
    expect(nameMatches('Aliyev Sh.', 'Aliyev Chori')).toBe(false);
    expect(nameMatches('Aliyev Ab.', 'Aliyev Abror')).toBe(false);
  });

  it('does not match on surname alone, a wrong initial or a different order', () => {
    expect(nameMatches('Tosheva', malika.fullName)).toBe(false);
    expect(nameMatches('Tosheva D.', malika.fullName)).toBe(false);
    expect(nameMatches('Malika Tosheva', malika.fullName)).toBe(false);
    expect(nameMatches('', malika.fullName)).toBe(false);
  });
});

describe('resolveLessonTeacher', () => {
  it('auto: the only teacher whose assignment subject matches', () => {
    expect(resolveLessonTeacher(lesson(), [malika, jasur])).toEqual({ staffId: 'malika', source: 'AUTO' });
    expect(resolveLessonTeacher(lesson({ subject: 'Adabiyot' }), [malika, jasur])).toEqual({ staffId: 'jasur', source: 'AUTO' });
  });

  it('auto: the exact subject key wins over the broad set; only broad matches stay ambiguous', () => {
    expect(resolveLessonTeacher(lesson(), [malika, dilnoza])).toEqual({ staffId: 'malika', source: 'AUTO' });
    expect(resolveLessonTeacher(lesson({ subject: 'algebra' }), [malika, dilnoza])).toEqual({ staffId: 'dilnoza', source: 'AUTO' });
    const geometry = { ...malika, staffId: 'geo', subject: SchoolSubjectKey.GEOMETRY };
    expect(resolveLessonTeacher(lesson(), [dilnoza, geometry])).toBeNull();
  });

  it('auto: a uniquely matching timetable name wins (it is the most specific signal)', () => {
    expect(resolveLessonTeacher(lesson({ teacherName: 'Karimova D.' }), [malika, dilnoza])).toEqual({ staffId: 'dilnoza', source: 'AUTO' });
    // Fan bo'yicha yagona Tosheva, lekin jadvalda boshqa o'qituvchi yozilgan — jadvaldagi ism.
    expect(resolveLessonTeacher(lesson({ teacherName: 'Nazarova S.' }), [malika, unset])).toEqual({ staffId: 'unset', source: 'AUTO' });
  });

  it('auto: the same teacher with two subject rows is one match', () => {
    const malikaGeometry = { ...malika, subject: SchoolSubjectKey.GEOMETRY };
    expect(resolveLessonTeacher(lesson(), [malika, malikaGeometry])).toEqual({ staffId: 'malika', source: 'AUTO' });
  });

  it('auto: the only PRIMARY (class) teacher takes lessons no subject teacher matched; two of them — nobody', () => {
    const primary: TeachingCandidate = { staffId: 'primary', fullName: 'Aliyeva Sabina', subject: SchoolSubjectKey.PRIMARY, customName: null };
    const english: TeachingCandidate = { staffId: 'english', fullName: 'Ismoilova Laylo', subject: SchoolSubjectKey.ENGLISH, customName: null };
    expect(resolveLessonTeacher(lesson(), [primary, english])).toEqual({ staffId: 'primary', source: 'AUTO' });
    expect(resolveLessonTeacher(lesson({ subject: 'english' }), [primary, english])).toEqual({ staffId: 'english', source: 'AUTO' });
    expect(resolveLessonTeacher(lesson({ subject: 'Robototexnika' }), [primary])).toEqual({ staffId: 'primary', source: 'AUTO' });
    expect(resolveLessonTeacher(lesson(), [primary, { ...primary, staffId: 'primary-2' }])).toBeNull();
  });

  it('PRIMARY only when nobody was found: an ambiguous subject stays unresolved, not the class teacher', () => {
    const primary: TeachingCandidate = { staffId: 'primary', fullName: 'Aliyeva Sabina', subject: SchoolSubjectKey.PRIMARY, customName: null };
    const groupA: TeachingCandidate = { staffId: 'group-a', fullName: 'Ismoilova Laylo', subject: SchoolSubjectKey.ENGLISH, customName: null };
    const groupB: TeachingCandidate = { staffId: 'group-b', fullName: 'Rahimov Aziz', subject: SchoolSubjectKey.ENGLISH, customName: null };
    expect(resolveLessonTeacher(lesson({ subject: 'english' }), [primary, groupA, groupB])).toBeNull();
    expect(resolveLessonTeacher(lesson({ subject: 'english', teacherName: 'Ismoilova L.' }), [primary, groupA, groupB])).toEqual({
      staffId: 'group-a',
      source: 'AUTO',
    });
  });

  it('auto: no subject match — by name only (also assignments without a subject)', () => {
    expect(resolveLessonTeacher(lesson({ subject: 'Robototexnika', teacherName: 'Nazarova S.' }), [malika, unset])).toEqual({
      staffId: 'unset',
      source: 'AUTO',
    });
    expect(resolveLessonTeacher(lesson({ subject: 'Robototexnika' }), [malika, unset])).toBeNull();
  });

  it('a name is never matched outside the class assignments', () => {
    expect(resolveLessonTeacher(lesson({ subject: 'Robototexnika', teacherName: 'Begimov Bek' }), [malika])).toBeNull();
  });

  it('pinned: wins over auto; pinned to nobody stays empty', () => {
    expect(resolveLessonTeacher(lesson({ teacherPinned: true, teacherStaffId: 'dilnoza' }), [malika, dilnoza])).toEqual({
      staffId: 'dilnoza',
      source: 'PINNED',
    });
    expect(resolveLessonTeacher(lesson({ teacherPinned: true, teacherStaffId: null }), [malika])).toBeNull();
  });

  it('pinned teacher without an active assignment in the class — pin ignored, auto used', () => {
    expect(resolveLessonTeacher(lesson({ teacherPinned: true, teacherStaffId: 'gone' }), [malika])).toEqual({
      staffId: 'malika',
      source: 'AUTO',
    });
  });

  it("auto: the school's own subject matches the teacher whose assignment has that name (before keys and PRIMARY)", () => {
    const arabic: TeachingCandidate = { staffId: 'arabic', fullName: 'Yusupov Anvar', subject: SchoolSubjectKey.OTHER, customName: 'Arab tili' };
    const robotics: TeachingCandidate = { staffId: 'robotics', fullName: 'Qodirov Bek', subject: SchoolSubjectKey.OTHER, customName: 'Robototexnika' };
    const primary: TeachingCandidate = { staffId: 'primary', fullName: 'Aliyeva Sabina', subject: SchoolSubjectKey.PRIMARY, customName: null };
    expect(resolveLessonTeacher(lesson({ subject: 'Arab tili' }), [arabic, robotics, primary])).toEqual({ staffId: 'arabic', source: 'AUTO' });
    expect(resolveLessonTeacher(lesson({ subject: '  arab   TILI ' }), [arabic, robotics, primary])).toEqual({ staffId: 'arabic', source: 'AUTO' });
    // Maktab fani topildi — boshlang'ich sinf o'qituvchisiga tushmaydi; topilmasa — PRIMARY.
    expect(resolveLessonTeacher(lesson({ subject: 'Robototexnika' }), [robotics, primary])).toEqual({ staffId: 'robotics', source: 'AUTO' });
    expect(resolveLessonTeacher(lesson({ subject: 'Xitoy tili' }), [arabic, primary])).toEqual({ staffId: 'primary', source: 'AUTO' });
    // Jadvaldagi ism maktab fanidan ustun; bir xil maktab fanli ikki o'qituvchi — aniqlanmaydi.
    expect(resolveLessonTeacher(lesson({ subject: 'Arab tili', teacherName: 'Qodirov B.' }), [arabic, robotics])).toEqual({ staffId: 'robotics', source: 'AUTO' });
    expect(resolveLessonTeacher(lesson({ subject: 'Arab tili' }), [arabic, { ...arabic, staffId: 'arabic-2' }])).toBeNull();
  });

  it('no candidates — nobody', () => {
    expect(resolveLessonTeacher(lesson({ teacherName: 'Tosheva M.' }), [])).toBeNull();
  });
});
