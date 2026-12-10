import { isValidCardNumber } from '../attendance/card-number';
import { TEACHING_ROLES } from '../teaching/teaching-rules';
import { buildDemoSchool, DEMO_REVIEWERS, DEMO_SCHOOL_CODE } from './demo-school.data';
import { demoId } from './demo-ids';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('demoId', () => {
  it('bir xil kalit — bir xil UUID, boshqa kalit — boshqa', () => {
    expect(demoId('school')).toBe(demoId('school'));
    expect(demoId('school')).not.toBe(demoId('class:6-B'));
    expect(demoId('school')).toMatch(UUID);
  });
});

describe('buildDemoSchool («Namuna maktabi», TZ P23)', () => {
  const plan = buildDemoSchool('2026-12-08');

  it('deterministik: bir kunda ikki marta qurilsa — bir xil', () => {
    expect(buildDemoSchool('2026-12-08')).toEqual(plan);
  });

  it('maktab: demo kodi, nomi, o\'quv yili', () => {
    expect(plan.school).toMatchObject({ id: demoId('school'), code: DEMO_SCHOOL_CODE, name: 'Namuna maktabi', academicYear: '2026–2027' });
  });

  it('TZ demo tarkibi: 6-B, sinf rahbari Malika Tosheva, matematika — Nigora Rahimova, o\'quvchi Aziza Karimova, 1-dars 08:30', () => {
    const sixB = plan.classes.find((c) => c.name === '6-B')!;
    const homeroom = plan.staff.find((s) => s.id === sixB.homeroomStaffId)!;
    expect(homeroom.fullName).toBe('Malika Tosheva');
    const math = plan.assignments.find((a) => a.classId === sixB.id && a.subject === 'MATH')!;
    expect(plan.staff.find((s) => s.id === math.staffId)!.fullName).toBe('Nigora Rahimova');
    expect(plan.students.some((s) => s.classId === sixB.id && s.firstName === 'Aziza' && s.lastName === 'Karimova')).toBe(true);
    expect(plan.shift.periods[0]).toEqual({ no: 1, start: '08:30', end: '09:15', kind: 'LESSON' });
  });

  it('haqiqiy tizim invarianti: har sinfning rahbari — HOMEROOM roli (classes.service `assertRefs`), yuklama — o\'qitadigan rol', () => {
    const roleOf = new Map(plan.staff.map((s) => [s.id, s.role]));
    for (const c of plan.classes) expect(roleOf.get(c.homeroomStaffId)).toBe('HOMEROOM');
    for (const a of plan.assignments) expect(TEACHING_ROLES).toContain(roleOf.get(a.staffId));
    // Sinf rahbari bo'lmagan HOMEROOM yo'q (davomat tugmalari bo'sh ekranga olib bormasin).
    const homerooms = new Set(plan.classes.map((c) => c.homeroomStaffId));
    expect(plan.staff.filter((s) => s.role === 'HOMEROOM').every((s) => homerooms.has(s.id))).toBe(true);
  });

  it('tekshiruvchilar: sinf rahbari (HOMEROOM) va fan o\'qituvchisi — kamida 2 sinfda dars yuklamasi; loginlar kodda, parol yo\'q', () => {
    expect(DEMO_REVIEWERS).toEqual(['app-review', 'play-review']);
    for (const username of DEMO_REVIEWERS) {
      const staff = plan.staff.find((s) => s.username === username)!;
      expect(staff).toMatchObject({ role: 'HOMEROOM', storeReviewer: true });
      expect(staff).not.toHaveProperty('passwordHash');
      expect(new Set(plan.assignments.filter((a) => a.staffId === staff.id).map((a) => a.classId)).size).toBeGreaterThanOrEqual(2);
      expect(plan.classes.filter((c) => c.homeroomStaffId === staff.id)).toHaveLength(1);
    }
    expect(plan.staff.filter((s) => s.username !== null).map((s) => s.username).sort()).toEqual([...DEMO_REVIEWERS]);
  });

  it('dars yuklamasi bugun faol (boshlanish ≤ bugun, tugash yo\'q)', () => {
    expect(plan.assignments.every((a) => a.startsOn <= '2026-12-08' && a.endsOn === null)).toBe(true);
    expect(buildDemoSchool('2027-08-15').assignments.every((a) => a.startsOn <= '2027-08-15')).toBe(true);
  });

  it('dars jadvali: du–sh, 6 dars, katak yagona; har darsning o\'qituvchisi shu sinfda shu fandan yuklamaga ega', () => {
    const cells = new Set(plan.lessons.map((l) => `${l.classId}:${l.weekday}:${l.periodNo}`));
    expect(cells.size).toBe(plan.lessons.length);
    expect(plan.lessons.length).toBe(plan.classes.length * 6 * 6);
    for (const lesson of plan.lessons) {
      expect(lesson.weekday).toBeGreaterThanOrEqual(1);
      expect(lesson.weekday).toBeLessThanOrEqual(6);
      expect(plan.assignments.some((a) => a.staffId === lesson.teacherStaffId && a.classId === lesson.classId && a.subject === lesson.subjectKey)).toBe(true);
    }
  });

  it('o\'quvchilar: har sinfda 12, kodlar yagona, har biriga kamida bitta vasiy', () => {
    for (const cls of plan.classes) expect(plan.students.filter((s) => s.classId === cls.id)).toHaveLength(12);
    expect(new Set(plan.students.map((s) => s.studentCode)).size).toBe(plan.students.length);
    const withGuardian = new Set(plan.studentGuardians.map((l) => l.studentId));
    expect(plan.students.every((s) => withGuardian.has(s.id))).toBe(true);
  });

  it('kartalar: aksar o\'quvchida faol karta; bir nechtasi kartasiz, bittasi bloklangan; raqam/UID yagona va to\'g\'ri', () => {
    const studentIds = new Set(plan.students.map((s) => s.id));
    expect(plan.cards.every((c) => studentIds.has(c.studentId))).toBe(true);
    expect(new Set(plan.cards.map((c) => c.studentId)).size).toBe(plan.cards.length);
    expect(new Set(plan.cards.map((c) => c.number)).size).toBe(plan.cards.length);
    expect(new Set(plan.cards.map((c) => c.uid)).size).toBe(plan.cards.length);
    expect(plan.cards.every((c) => isValidCardNumber(c.number) && /^[0-9A-F]{14}$/.test(c.uid))).toBe(true);

    const active = plan.cards.filter((c) => c.status === 'ACTIVE');
    const blocked = plan.cards.filter((c) => c.status === 'BLOCKED');
    expect(active.length).toBeGreaterThanOrEqual(plan.students.length - 4);
    expect(plan.students.length - plan.cards.length).toBeGreaterThanOrEqual(2);
    expect(blocked).toHaveLength(1);
    expect(blocked[0]).toMatchObject({ blockedReason: expect.any(String), blockedAt: expect.any(Date) });

    const aziza = plan.students.find((s) => s.firstName === 'Aziza' && s.lastName === 'Karimova')!;
    expect(active.some((c) => c.studentId === aziza.id)).toBe(true);
  });

  it('telefonlar haqiqiy raqam bo\'la olmaydi (+998 00 …) — ota-ona hisobiga bog\'lanib qolmaydi', () => {
    const phones = [...plan.guardians.map((g) => g.phone), ...plan.staff.map((s) => s.phone)];
    expect(phones.every((p) => /^\+998 00 \d{3} \d{2} \d{2}$/.test(p))).toBe(true);
    expect(new Set(plan.guardians.map((g) => g.phone)).size).toBe(plan.guardians.length);
  });

  it('uy ishi namunalari: tekshiruvchilarning yozma vazifalari, muddati bugunga nisbatan; topshirilganlari ham bor', () => {
    const reviewerIds = new Set(plan.staff.filter((s) => s.storeReviewer).map((s) => s.id));
    expect(plan.homework.length).toBeGreaterThanOrEqual(4);
    for (const hw of plan.homework) {
      expect(hw).toMatchObject({ materialKind: 'WRITTEN', materialId: 'written' });
      expect(reviewerIds.has(hw.byStaffId)).toBe(true);
      expect(plan.assignments.some((a) => a.staffId === hw.byStaffId && hw.classIds.includes(a.classId) && a.subject === hw.subjectKey)).toBe(true);
    }
    expect(plan.homework.map((h) => h.dueDate)).toEqual(expect.arrayContaining(['2026-12-07', '2026-12-09']));
    expect(plan.submissions.some((s) => s.status === 'SUBMITTED')).toBe(true);
  });
});
