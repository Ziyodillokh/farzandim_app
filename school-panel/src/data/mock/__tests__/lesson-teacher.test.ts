import { describe, expect, it } from 'vitest';

import { nameMatches, normalizeText, resolveLessonTeacher, subjectKeysOf, type TeachingCandidate } from '../lesson-teacher';

// Backend `lesson-teacher.spec.ts` bilan bir xil holatlar (mock backend qoidasini takrorlaydi).
const malika: TeachingCandidate = { staffId: 'malika', fullName: 'Tosheva Malika Akmalovna', subject: 'MATH' };
const dilnoza: TeachingCandidate = { staffId: 'dilnoza', fullName: 'Karimova Dilnoza', subject: 'ALGEBRA' };
const jasur: TeachingCandidate = { staffId: 'jasur', fullName: 'Raximov Jasur', subject: 'LITERATURE' };
const unset: TeachingCandidate = { staffId: 'unset', fullName: 'Nazarova Saida', subject: null };

const lesson = (over: Partial<{ subject: string; teacherName: string | null; teacherStaffId: string | null; teacherPinned: boolean }> = {}) => ({
  subject: 'math',
  teacherName: null,
  teacherStaffId: null,
  teacherPinned: false,
  ...over,
});

describe('subjectKeysOf', () => {
  it("jadval kalitlari, o'zbekcha nomlar va fan kalitlari", () => {
    expect(subjectKeysOf('math')).toEqual(['MATH', 'ALGEBRA', 'GEOMETRY']);
    expect(subjectKeysOf(' Adabiyot ')).toEqual(['LITERATURE']);
    expect(subjectKeysOf('Oʻzbek tili')).toEqual(['UZBEK', 'NATIVE']);
    expect(subjectKeysOf('physical_education')).toEqual(['PHYSICAL_EDUCATION']);
    expect(subjectKeysOf('Robototexnika')).toEqual([]);
    expect(normalizeText('  O‘zbek   TILI ')).toBe("o'zbek tili");
  });
});

describe('nameMatches', () => {
  it("to'liq ism yoki «Familiya I.»; o'zbekcha ikki harfli bosh harflar", () => {
    expect(nameMatches('Tosheva M.A.', malika.fullName)).toBe(true);
    expect(nameMatches('Sharipov Sh.', 'Sharipov Shavkat')).toBe(true);
    expect(nameMatches('Aliyev Sh.', 'Aliyev Chori')).toBe(false);
    expect(nameMatches('Tosheva', malika.fullName)).toBe(false);
    expect(nameMatches('Malika Tosheva', malika.fullName)).toBe(false);
  });
});

describe('resolveLessonTeacher', () => {
  it("maktab fani: jadvaldagi nom (registrsiz) shu fan yuklamasi bor yagona o'qituvchiga; ism undan ustun", () => {
    const arab: TeachingCandidate = { staffId: 'arab', fullName: 'Yusupov Anvar', subject: 'OTHER', customName: 'Arab tili' };
    const primary: TeachingCandidate = { staffId: 'primary', fullName: 'Aliyeva Sabina', subject: 'PRIMARY' };
    expect(resolveLessonTeacher(lesson({ subject: ' arab  TILI ' }), [arab, primary, malika])).toEqual({ staffId: 'arab', source: 'AUTO' });
    expect(resolveLessonTeacher(lesson({ subject: 'Arab tili', teacherName: 'Tosheva M.' }), [arab, malika])).toEqual({ staffId: 'malika', source: 'AUTO' });
    // Ikki o'qituvchi bir xil maktab fanida — ikki ma'noli: hech kim (boshlang'ich o'qituvchiga ham emas).
    expect(resolveLessonTeacher(lesson({ subject: 'Arab tili' }), [arab, { ...arab, staffId: 'arab2' }, primary])).toBeNull();
  });

  it("avtomatik: jadvaldagi ism → aniq fan kaliti → keng to'plam, faqat bir ma'noli", () => {
    expect(resolveLessonTeacher(lesson(), [malika, jasur])).toEqual({ staffId: 'malika', source: 'AUTO' });
    expect(resolveLessonTeacher(lesson({ subject: 'algebra' }), [malika, dilnoza])).toEqual({ staffId: 'dilnoza', source: 'AUTO' });
    expect(resolveLessonTeacher(lesson({ teacherName: 'Karimova D.' }), [malika, dilnoza])).toEqual({ staffId: 'dilnoza', source: 'AUTO' });
    expect(resolveLessonTeacher(lesson(), [dilnoza, { ...malika, staffId: 'geo', subject: 'GEOMETRY' }])).toBeNull();
    expect(resolveLessonTeacher(lesson({ subject: 'Robototexnika' }), [malika, unset])).toBeNull();
  });

  it("avtomatik: fan o'qituvchisi topilmasa — sinfdagi yagona PRIMARY (boshlang'ich) o'qituvchi; ikkitasi — hech kim", () => {
    const primary: TeachingCandidate = { staffId: 'primary', fullName: 'Aliyeva Sabina', subject: 'PRIMARY' };
    const english: TeachingCandidate = { staffId: 'english', fullName: 'Ismoilova Laylo', subject: 'ENGLISH' };
    expect(resolveLessonTeacher(lesson(), [primary, english])).toEqual({ staffId: 'primary', source: 'AUTO' });
    expect(resolveLessonTeacher(lesson({ subject: 'english' }), [primary, english])).toEqual({ staffId: 'english', source: 'AUTO' });
    expect(resolveLessonTeacher(lesson(), [primary, { ...primary, staffId: 'primary-2' }])).toBeNull();
  });

  it("PRIMARY faqat hech kim topilmaganda: fan bo'yicha ikki ma'noli bo'lsa — hech kim (boshlang'ich o'qituvchiga emas)", () => {
    const primary: TeachingCandidate = { staffId: 'primary', fullName: 'Aliyeva Sabina', subject: 'PRIMARY' };
    const groupA: TeachingCandidate = { staffId: 'group-a', fullName: 'Ismoilova Laylo', subject: 'ENGLISH' };
    const groupB: TeachingCandidate = { staffId: 'group-b', fullName: 'Rahimov Aziz', subject: 'ENGLISH' };
    expect(resolveLessonTeacher(lesson({ subject: 'english' }), [primary, groupA, groupB])).toBeNull();
    expect(resolveLessonTeacher(lesson({ subject: 'english', teacherName: 'Ismoilova L.' }), [primary, groupA, groupB])).toEqual({ staffId: 'group-a', source: 'AUTO' });
  });

  it("qo'lda: nomzod bo'lsa — o'sha; «hech kim»; yuklamasi tugagan bo'lsa — avtomatik", () => {
    expect(resolveLessonTeacher(lesson({ teacherPinned: true, teacherStaffId: 'dilnoza' }), [malika, dilnoza])).toEqual({ staffId: 'dilnoza', source: 'PINNED' });
    expect(resolveLessonTeacher(lesson({ teacherPinned: true, teacherStaffId: null }), [malika])).toBeNull();
    expect(resolveLessonTeacher(lesson({ teacherPinned: true, teacherStaffId: 'gone' }), [malika])).toEqual({ staffId: 'malika', source: 'AUTO' });
  });
});
