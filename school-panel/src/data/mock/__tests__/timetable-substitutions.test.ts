import { beforeEach, describe, expect, it } from 'vitest';

import type { SubstitutionInput } from '@/data/contracts';
import { addDays, isoWeekday } from '../calendar';
import { getTables, transact } from '../db';
import { timetableService } from '../services/timetable';
import { freshDb, HOMEROOM_TEACHING_CLASS, loginAs } from './helpers';

/** `freshDb` bugungi kuni — 2026-10-12, dushanba. */
const TODAY = '2026-10-12';
const TOMORROW = '2026-10-13';

/** Saqlangan jadvalda sinfning shu sanadagi birinchi darsi raqami. */
function firstLessonNo(classId: string, date: string): number {
  const weekday = isoWeekday(date);
  const lessons = getTables().timetables.find((r) => r.classId === classId)?.lessons ?? [];
  const nos = lessons.filter((l) => l.weekday === weekday).map((l) => l.periodNo);
  if (nos.length === 0) throw new Error(`${classId} ${date}: dars yo'q`);
  return Math.min(...nos);
}

function staffIdOf(role: string, skip: readonly string[] = []): string {
  const staff = getTables().staff.find((s) => s.role === role && s.active && !skip.includes(s.id));
  if (!staff) throw new Error(role);
  return staff.id;
}

const input = (over: Partial<SubstitutionInput> = {}): SubstitutionInput => {
  const classId = over.classId ?? 'cls-7a';
  const date = over.date ?? TOMORROW;
  return { classId, date, periodNo: over.periodNo ?? firstLessonNo(classId, date), staffId: over.staffId ?? staffIdOf('TEACHER') };
};

describe('dars o\'rinbosarlari: ruxsat va doira', () => {
  beforeEach(freshDb);

  it.each(['DUTY', 'PSYCHOLOGIST', 'TEACHER', 'ACCOUNTANT'] as const)('%s — timetable.manage yo\'q: ro\'yxat, tayinlash, olib tashlash FORBIDDEN', async (role) => {
    loginAs(role);
    await expect(timetableService.substitutions()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(timetableService.addSubstitution(input())).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(timetableService.removeSubstitution('sub-x')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('sinf rahbari — faqat o\'z sinfi (dars yuklamasi bor sinf ham emas)', async () => {
    loginAs('DIRECTOR');
    const other = await timetableService.addSubstitution(input({ classId: HOMEROOM_TEACHING_CLASS }));
    loginAs('HOMEROOM');
    const own = await timetableService.addSubstitution(input());
    expect(own.classId).toBe('cls-7a');
    await expect(timetableService.addSubstitution(input({ classId: HOMEROOM_TEACHING_CLASS }))).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(timetableService.substitutions(HOMEROOM_TEACHING_CLASS)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(timetableService.removeSubstitution(other.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // Filtrsiz ro'yxat — faqat doiradagi sinflar.
    expect((await timetableService.substitutions()).items.map((i) => i.id)).toEqual([own.id]);
  });

  it('noma\'lum sinf — NOT_FOUND (tekshiruvlardan oldin)', async () => {
    loginAs('ADMIN');
    await expect(timetableService.addSubstitution({ ...input(), classId: 'cls-yoq', date: 'x' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('dars o\'rinbosarlari: tayinlash', () => {
  beforeEach(freshDb);

  it('ko\'rinish: sinf nomi, jadvaldagi fan, xodim; audit `timetable.substitute` parametrlar bilan', async () => {
    loginAs('DIRECTOR');
    const data = input();
    const created = await timetableService.addSubstitution(data);
    const t = getTables();
    const lesson = t.timetables.find((r) => r.classId === 'cls-7a')?.lessons.find((l) => l.weekday === isoWeekday(TOMORROW) && l.periodNo === data.periodNo);
    const staff = t.staff.find((s) => s.id === data.staffId);
    expect(created).toMatchObject({ classId: 'cls-7a', className: '7-A', date: TOMORROW, periodNo: data.periodNo, subject: lesson?.subject, staffId: data.staffId, staffName: staff?.fullName });
    expect(created.id).toMatch(/^sub-/);
    const audit = t.audit.at(-1);
    expect(audit).toMatchObject({ action: 'timetable.substitute', module: 'CLASSES', entityId: created.id });
    expect(audit?.params).toEqual({ name: '7-A', date: TOMORROW, periodNo: data.periodNo, staffName: staff?.fullName });
  });

  it('bugun va bugun+60 — mumkin; kecha va bugun+61 — outOfRange', async () => {
    loginAs('ADMIN');
    await expect(timetableService.addSubstitution(input({ date: TODAY }))).resolves.toMatchObject({ date: TODAY });
    const last = addDays(TODAY, 60);
    await expect(timetableService.addSubstitution(input({ date: last }))).resolves.toMatchObject({ date: last });
    for (const date of [addDays(TODAY, -1), addDays(TODAY, 61)]) {
      await expect(timetableService.addSubstitution(input({ date, periodNo: 1 }))).rejects.toMatchObject({ code: 'VALIDATION', message: 'date: errors.substitution.outOfRange' });
    }
  });

  it('noto\'g\'ri sana / dars raqami / xodim — VALIDATION maydon bilan', async () => {
    loginAs('ADMIN');
    await expect(timetableService.addSubstitution(input({ date: '2026-02-31', periodNo: 1 }))).rejects.toMatchObject({ code: 'VALIDATION', message: 'date: errors.form.invalidDate' });
    await expect(timetableService.addSubstitution({ ...input(), periodNo: 0 })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^periodNo: /) });
    await expect(timetableService.addSubstitution({ ...input(), staffId: '' })).rejects.toMatchObject({ code: 'VALIDATION', message: 'staffId: errors.form.required' });
  });

  it('dam olish, smena kuni emas va bayram — notSchoolDay', async () => {
    loginAs('ADMIN');
    const notSchoolDay = { code: 'VALIDATION', message: 'date: errors.substitution.notSchoolDay' };
    // Yakshanba.
    await expect(timetableService.addSubstitution(input({ date: '2026-10-18', periodNo: 1 }))).rejects.toMatchObject(notSchoolDay);
    // 2-smena (1–4-sinf) shanba o'qimaydi.
    await expect(timetableService.addSubstitution(input({ classId: 'cls-2a', date: '2026-10-17', periodNo: 1 }))).rejects.toMatchObject(notSchoolDay);
    // Konstitutsiya kuni (seshanba) — bayram.
    await expect(timetableService.addSubstitution(input({ date: '2026-12-08', periodNo: 1 }))).rejects.toMatchObject(notSchoolDay);
  });

  it('jadvalda shu kuni bunday dars yo\'q — noLesson', async () => {
    loginAs('ADMIN');
    await timetableService.save('cls-7a', { lessons: [{ weekday: 2, periodNo: 1, subject: 'math' }] });
    await expect(timetableService.addSubstitution(input({ periodNo: 2 }))).rejects.toMatchObject({ code: 'VALIDATION', message: 'periodNo: errors.substitution.noLesson' });
    await expect(timetableService.addSubstitution(input({ periodNo: 1 }))).resolves.toMatchObject({ periodNo: 1, subject: 'math' });
  });

  it('psixolog, buxgalter, faol emas va noma\'lum xodim — staff xatosi', async () => {
    loginAs('ADMIN');
    const teacherId = staffIdOf('TEACHER');
    transact((t) => {
      t.staff = t.staff.map((s) => (s.id === teacherId ? { ...s, active: false } : s));
    });
    for (const staffId of [staffIdOf('PSYCHOLOGIST'), staffIdOf('ACCOUNTANT'), teacherId, 'stf-yoq']) {
      await expect(timetableService.addSubstitution(input({ staffId }))).rejects.toMatchObject({ code: 'VALIDATION', message: 'staffId: errors.substitution.staff' });
    }
    for (const role of ['HOMEROOM', 'DUTY', 'DIRECTOR'] as const) {
      const date = addDays(TOMORROW, 1);
      const periodNo = firstLessonNo('cls-7a', date) + ['HOMEROOM', 'DUTY', 'DIRECTOR'].indexOf(role);
      await expect(timetableService.addSubstitution(input({ date, periodNo, staffId: staffIdOf(role) }))).resolves.toBeTruthy();
    }
  });

  it('shu darsga ikkinchi o\'rinbosar — CONFLICT; boshqa dars yoki boshqa sinf — mumkin', async () => {
    loginAs('DIRECTOR');
    const data = input();
    await timetableService.addSubstitution(data);
    await expect(timetableService.addSubstitution({ ...data, staffId: staffIdOf('TEACHER', [data.staffId]) })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(timetableService.addSubstitution({ ...data, periodNo: data.periodNo + 1 })).resolves.toBeTruthy();
    await expect(timetableService.addSubstitution(input({ classId: 'cls-7b' }))).resolves.toBeTruthy();
  });
});

describe('dars o\'rinbosarlari: ro\'yxat va olib tashlash', () => {
  beforeEach(freshDb);

  it('faqat bugundan boshlab; sana, dars, sinf bo\'yicha tartib; classId filtri', async () => {
    loginAs('DIRECTOR');
    const later = await timetableService.addSubstitution(input({ date: addDays(TOMORROW, 1) }));
    const b = await timetableService.addSubstitution(input({ classId: 'cls-7b' }));
    const a = await timetableService.addSubstitution(input());
    const today = await timetableService.addSubstitution(input({ date: TODAY }));
    transact((t) => {
      t.substitutions = [...(t.substitutions ?? []), { id: 'sub-past', classId: 'cls-7a', date: addDays(TODAY, -2), periodNo: 1, staffId: staffIdOf('TEACHER'), createdAt: TODAY }];
    });
    expect((await timetableService.substitutions()).items.map((i) => i.id)).toEqual([today.id, a.id, b.id, later.id]);
    expect((await timetableService.substitutions('cls-7a')).items.map((i) => i.id)).toEqual([today.id, a.id, later.id]);
  });

  it('xodim tanlovi: faol o\'qituvchi, sinf rahbari, rahbariyat (zavuch ham), navbatchi — ism bo\'yicha; psixolog va buxgalter yo\'q', async () => {
    loginAs('ADMIN');
    const { staff } = await timetableService.substitutions('cls-7a');
    const byId = new Map(getTables().staff.map((s) => [s.id, s]));
    expect(staff.length).toBeGreaterThan(3);
    for (const option of staff) {
      const s = byId.get(option.staffId);
      expect(s?.active).toBe(true);
      expect(['TEACHER', 'HOMEROOM', 'ADMIN', 'DIRECTOR', 'ACADEMIC_DEPUTY', 'DUTY']).toContain(s?.role);
      expect(option.fullName).toBe(s?.fullName);
    }
    const names = staff.map((s) => s.fullName);
    expect(names).toEqual([...names].sort((x, y) => x.localeCompare(y)));
    expect(staff.some((s) => s.staffId === 'stf-psychologist' || s.staffId === 'stf-accountant')).toBe(false);
    expect(staff.some((s) => s.staffId === 'stf-zavuch')).toBe(true);
  });

  it('olib tashlash: kelgusi — mumkin va audit; o\'tgan kunniki — CONFLICT (saqlanadi); noma\'lum — NOT_FOUND', async () => {
    loginAs('HOMEROOM');
    const created = await timetableService.addSubstitution(input());
    await expect(timetableService.removeSubstitution(created.id)).resolves.toEqual({ id: created.id });
    expect((await timetableService.substitutions('cls-7a')).items).toEqual([]);
    const audit = getTables().audit.at(-1);
    expect(audit).toMatchObject({ action: 'timetable.substituteRemove', module: 'CLASSES', entityId: created.id });
    expect(audit?.params).toEqual({ name: '7-A', date: TOMORROW, periodNo: created.periodNo, staffName: created.staffName });

    transact((t) => {
      t.substitutions = [...(t.substitutions ?? []), { id: 'sub-past', classId: 'cls-7a', date: addDays(TODAY, -1), periodNo: 1, staffId: staffIdOf('TEACHER'), createdAt: TODAY }];
    });
    await expect(timetableService.removeSubstitution('sub-past')).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(getTables().substitutions?.some((r) => r.id === 'sub-past')).toBe(true);
    await expect(timetableService.removeSubstitution('sub-yoq')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('eski saqlangan baza (jadval yo\'q) — bo\'sh ro\'yxat, tayinlash ishlaydi', async () => {
    loginAs('ADMIN');
    transact((t) => {
      delete t.substitutions;
    });
    expect((await timetableService.substitutions()).items).toEqual([]);
    const created = await timetableService.addSubstitution(input());
    expect(getTables().substitutions?.map((r) => r.id)).toEqual([created.id]);
  });
});
