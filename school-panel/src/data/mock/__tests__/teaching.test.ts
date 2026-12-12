import { beforeEach, describe, expect, it } from 'vitest';

import { __setSessionForTests } from '@/auth/session';
import type { RoleKey } from '@/data/contracts';
import { clockToday } from '../clock';
import { allowedClassIds, currentActor } from '../context';
import { getTables, transact } from '../db';
import { addDays } from '../calendar';
import { classesService } from '../services/classes';
import { staffService } from '../services/staff';
import { studentsService } from '../services/students';
import { teachingService } from '../services/teaching';
import { freshDb, loginAs } from './helpers';

/** Demo fan o'qituvchisi; har test uni sinfsiz (yuklamasiz) holatdan boshlaydi — `fresh()`. */
const TEACHER = 'stf-t-1';

/** Testlardagi fan o'qituvchilari — har test ularni sinfsiz (seed yuklamasiz) holatdan boshlaydi. */
const TEACHERS_UNDER_TEST = new Set(['stf-t-1', 'stf-t-2', 'stf-t-3', 'stf-t-4']);

/** Toza demo baza + test o'qituvchilarining seed yuklamasi va formadagi sinflari olib tashlanadi (test o'zinikini beradi). */
function fresh(): void {
  freshDb();
  transact((t) => {
    t.teachingAssignments = t.teachingAssignments.filter((a) => !TEACHERS_UNDER_TEST.has(a.staffId));
    t.staff = t.staff.map((s) => (TEACHERS_UNDER_TEST.has(s.id) ? { ...s, classIds: [] } : s));
  });
}
const yesterday = () => addDays(clockToday(), -1);
const staffOf = (id: string) => getTables().staff.find((s) => s.id === id)!;

/** Demo hisobi yo'q rol nomidan "kirish" (fan o'qituvchisi). */
function loginAsStaff(staffId: string, role: RoleKey): void {
  __setSessionForTests({ staffId, username: staffId, role, loggedInAt: new Date().toISOString() });
}

const teacherScope = (permission: Parameters<typeof allowedClassIds>[1]) => {
  loginAsStaff(TEACHER, 'TEACHER');
  return allowedClassIds(currentActor(), permission);
};

describe('dars yuklamasi: ruxsat', () => {
  beforeEach(fresh);

  it('faqat direktor va administrator (`teaching.manage`)', async () => {
    for (const role of ['DIRECTOR', 'ADMIN'] as const) {
      loginAs(role);
      await expect(teachingService.list()).resolves.toBeInstanceOf(Array);
    }
    for (const role of ['HOMEROOM', 'PSYCHOLOGIST', 'DUTY', 'ACCOUNTANT'] as const) {
      loginAs(role);
      await expect(teachingService.list()).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'PHYSICS' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(teachingService.update('ta-stf-homeroom-7a-cls-7b', { subject: 'ALGEBRA' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    loginAsStaff(TEACHER, 'TEACHER');
    await expect(teachingService.list()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('demo fan o\'qituvchisi (`ustoz`, TZ P08)', () => {
  beforeEach(() => {
    freshDb();
    loginAs('TEACHER');
  });

  it('7-A, 8-A, 9-A da fizika: fan o\'qituvchisi ruxsatlari shu sinflarda, rahbar ruxsatlari hech qayerda', async () => {
    const actor = currentActor();
    expect(actor).toMatchObject({ staffId: 'stf-teacher', role: 'TEACHER' });
    expect([...(allowedClassIds(actor, 'classes.view') ?? [])].sort()).toEqual(['cls-7a', 'cls-8a', 'cls-9a']);
    expect(allowedClassIds(actor, 'attendance.mark')).toEqual([]);
    const { items } = await studentsService.list({ classId: 'cls-8a', limit: 500 });
    expect(items.length).toBeGreaterThan(0);
    // Faqat dars beradi — vasiy va shaxsiy ma'lumotsiz (backend `restricted`).
    expect(items.every((s) => s.restricted)).toBe(true);
    await expect(studentsService.list({ classId: 'cls-7b' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('dars yuklamasi: ro\'yxat, qo\'shish, takror, tekshiruv', () => {
  beforeEach(() => {
    fresh();
    loginAs('DIRECTOR');
  });

  it('seed: 7-A rahbari 7-B da matematika (faol, o\'quv yili boshidan)', async () => {
    const rows = await teachingService.list();
    expect(rows).toContainEqual(
      expect.objectContaining({ staffId: 'stf-homeroom-7a', staffName: 'Rasulova Malika Hamidovna', staffRole: 'HOMEROOM', classId: 'cls-7b', className: '7-B', subject: 'MATH', groupName: null, endsOn: null, active: true }),
    );
    expect(rows.find((r) => r.classId === 'cls-7b')?.startsOn).toBe(getTables().school.quarters[0]?.start);
  });

  it('qo\'shish: qator, faol, audit; tartib — sinf → fan (belgilanmagan birinchi) → xodim', async () => {
    const created = await teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'PHYSICS', groupName: '  1-guruh ' });
    expect(created).toMatchObject({ staffId: TEACHER, classId: 'cls-8a', className: '8-A', subject: 'PHYSICS', groupName: '1-guruh', startsOn: clockToday(), endsOn: null, active: true });
    expect(getTables().audit.at(-1)).toMatchObject({
      action: 'teaching.assign',
      module: 'STAFF',
      entityId: created.id,
      params: { staff: staffOf(TEACHER).fullName, className: '8-A', subject: 'PHYSICS' },
    });

    await teachingService.create({ staffId: 'stf-t-2', classId: 'cls-7b', subject: 'ENGLISH' });
    // Fan belgilanmagan qator — xodim formasidan (boshqa o'qituvchi: forma uning sinflar ro'yxatini to'liq almashtiradi).
    await staffService.update('stf-t-4', { ...staffOf('stf-t-4'), classIds: ['cls-7b'] });
    // Seed'dagi boshqa yuklamalar ham bor — tartib shu testdagi xodimlar qatorlarida tekshiriladi.
    const involved = new Set([TEACHER, 'stf-t-2', 'stf-t-4', 'stf-homeroom-7a']);
    const order = (await teachingService.list())
      .filter((r) => involved.has(r.staffId) && (r.classId === 'cls-7b' || r.classId === 'cls-8a'))
      .map((r) => `${r.className}:${r.subject ?? '-'}`);
    expect(order).toEqual(['7-B:-', '7-B:ENGLISH', '7-B:MATH', '8-A:PHYSICS']);
  });

  it('takror: bir xil xodim, sinf, fan va guruh (katta-kichik harfsiz) — 409 TEACHING_DUPLICATE (kelajakdagisi ham); boshqa guruh — mumkin', async () => {
    await teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'PHYSICS' });
    await expect(teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'PHYSICS' })).rejects.toMatchObject({ code: 'CONFLICT', detail: 'TEACHING_DUPLICATE' });
    await expect(teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'PHYSICS', groupName: '2-guruh' })).resolves.toMatchObject({ groupName: '2-guruh' });
    await expect(teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'PHYSICS', groupName: '2-GURUH' })).rejects.toMatchObject({ detail: 'TEACHING_DUPLICATE' });

    const future = await teachingService.create({ staffId: TEACHER, classId: 'cls-9a', subject: 'PHYSICS', startsOn: addDays(clockToday(), 7) });
    expect(future.active).toBe(false);
    await expect(teachingService.create({ staffId: TEACHER, classId: 'cls-9a', subject: 'PHYSICS' })).rejects.toMatchObject({ detail: 'TEACHING_DUPLICATE' });

    // Tahrirlashda ham: boshqa qatorni xuddi shunday qilib bo'lmaydi.
    const other = await teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'MATH' });
    await expect(teachingService.update(other.id, { subject: 'PHYSICS' })).rejects.toMatchObject({ code: 'CONFLICT', detail: 'TEACHING_DUPLICATE' });

    // Tugagan yuklama takror hisoblanmaydi.
    await teachingService.update(other.id, { endsOn: yesterday() });
    await expect(teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'MATH' })).resolves.toMatchObject({ active: true });
  });

  it('takror — muddatlar kesishsa: yangi boshlanishdan oldin tugaydigani to\'qnashmaydi; tugashni olib tashlash yoki surish tekshiriladi; bekor qilingani hisoblanmaydi', async () => {
    const day = (n: number) => addDays(clockToday(), n);
    const first = await teachingService.create({ staffId: TEACHER, classId: 'cls-10b', subject: 'PHYSICS' });
    await teachingService.update(first.id, { endsOn: day(5) });
    await expect(teachingService.create({ staffId: TEACHER, classId: 'cls-10b', subject: 'PHYSICS', startsOn: day(3) })).rejects.toMatchObject({ detail: 'TEACHING_DUPLICATE' });
    const next = await teachingService.create({ staffId: TEACHER, classId: 'cls-10b', subject: 'PHYSICS', startsOn: day(6) });
    expect(next).toMatchObject({ startsOn: day(6), active: false });
    // Birinchisining tugashi keyinga surilsa yoki olib tashlansa — ikkinchisi bilan kesishadi.
    await expect(teachingService.update(first.id, { endsOn: day(8) })).rejects.toMatchObject({ detail: 'TEACHING_DUPLICATE' });
    await expect(teachingService.update(first.id, { endsOn: null })).rejects.toMatchObject({ detail: 'TEACHING_DUPLICATE' });
    await expect(teachingService.update(first.id, { endsOn: day(4) })).resolves.toMatchObject({ endsOn: day(4) });

    // Boshlanmasdan yakunlangan (bekor qilingan) qator — `endsOn < startsOn` — takror emas va «faol» ro'yxatda yo'q.
    const planned = await teachingService.create({ staffId: TEACHER, classId: 'cls-11a', subject: 'PHYSICS', startsOn: day(10) });
    const cancelled = await teachingService.update(planned.id, { endsOn: yesterday() });
    expect(cancelled).toMatchObject({ active: false, endsOn: yesterday() });
    expect((await teachingService.list({ classId: 'cls-11a' })).map((r) => r.id)).not.toContain(planned.id);
    expect((await teachingService.list({ classId: 'cls-11a', status: 'all' })).map((r) => r.id)).toContain(planned.id);
    await expect(teachingService.create({ staffId: TEACHER, classId: 'cls-11a', subject: 'PHYSICS', startsOn: day(10) })).resolves.toMatchObject({ classId: 'cls-11a' });
  });

  it('tekshiruv: faqat faol fan o\'qituvchisi yoki sinf rahbari; fan, sinf, sana va guruh uzunligi', async () => {
    const teachingStaff = { code: 'VALIDATION', message: 'staffId: errors.form.teachingStaff' };
    await expect(teachingService.create({ staffId: 'stf-psychologist', classId: 'cls-8a', subject: 'MATH' })).rejects.toMatchObject(teachingStaff);
    await expect(teachingService.create({ staffId: 'stf-yoq', classId: 'cls-8a', subject: 'MATH' })).rejects.toMatchObject(teachingStaff);
    await staffService.setActive('stf-t-3', false);
    await expect(teachingService.create({ staffId: 'stf-t-3', classId: 'cls-8a', subject: 'MATH' })).rejects.toMatchObject(teachingStaff);
    // Sinf rahbari ham dars beradi (boshqa sinfda).
    await expect(teachingService.create({ staffId: 'stf-hr-9b', classId: 'cls-8a', subject: 'HISTORY' })).resolves.toMatchObject({ staffRole: 'HOMEROOM' });

    await expect(teachingService.create({ staffId: TEACHER, classId: 'cls-yoq', subject: 'MATH' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(teachingService.create({ staffId: TEACHER, classId: 'cls-8a' } as never)).rejects.toMatchObject({ code: 'VALIDATION', message: 'subject: errors.form.required' });
    await expect(teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'SPACE' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'MATH', startsOn: '2026-02-31' })).rejects.toMatchObject({ message: 'startsOn: errors.form.invalidDate' });
    await expect(teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'MATH', groupName: 'x'.repeat(41) })).rejects.toMatchObject({ message: 'groupName: errors.form.tooLong' });
    await expect(teachingService.update('ta-stf-homeroom-7a-cls-7b', { endsOn: '2026-13-01' })).rejects.toMatchObject({ message: 'endsOn: errors.form.invalidDate' });
    await expect(teachingService.update('ta-yoq', { subject: 'MATH' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('fanni belgilash, bekor qilish va yakunlash: kecha bilan tugaydi, standart ro\'yxatdan chiqadi, `all` da qoladi', async () => {
    await staffService.update(TEACHER, { ...staffOf(TEACHER), classIds: ['cls-10a'] });
    const blank = (await teachingService.list({ staffId: TEACHER }))[0]!;
    expect(blank).toMatchObject({ classId: 'cls-10a', subject: null, active: true });

    const named = await teachingService.update(blank.id, { subject: 'CHEMISTRY', groupName: 'A guruh' });
    expect(named).toMatchObject({ subject: 'CHEMISTRY', groupName: 'A guruh', active: true });
    expect(getTables().audit.at(-1)).toMatchObject({ action: 'teaching.update', before: { subject: null }, after: { subject: 'CHEMISTRY' }, params: { className: '10-A', subject: 'CHEMISTRY' } });

    // O'zgarishsiz PATCH — qator qaytadi, audit yozilmaydi.
    const audits = getTables().audit.length;
    await expect(teachingService.update(blank.id, { subject: 'CHEMISTRY', groupName: 'A guruh' })).resolves.toMatchObject({ id: blank.id });
    await expect(teachingService.update(blank.id, {})).resolves.toMatchObject({ id: blank.id });
    expect(getTables().audit.length).toBe(audits);

    // Fan `null` — yana belgilanmagan; keyin qaytadan belgilanadi.
    await expect(teachingService.update(blank.id, { subject: null })).resolves.toMatchObject({ subject: null });
    await teachingService.update(blank.id, { subject: 'CHEMISTRY' });

    const ended = await teachingService.update(blank.id, { endsOn: yesterday() });
    expect(ended).toMatchObject({ endsOn: yesterday(), active: false });
    expect(getTables().audit.at(-1)).toMatchObject({ action: 'teaching.end', module: 'STAFF', params: { className: '10-A', subject: 'CHEMISTRY', endsOn: yesterday() } });
    expect((await teachingService.list({ staffId: TEACHER })).map((r) => r.id)).not.toContain(blank.id);
    expect(await teachingService.list({ staffId: TEACHER, status: 'all' })).toContainEqual(expect.objectContaining({ id: blank.id, active: false }));
    expect((await teachingService.list({ classId: 'cls-7b' })).every((r) => r.classId === 'cls-7b')).toBe(true);
  });

  it('«Yakunlash» (`end: true`): sanani servis hisoblaydi — kecha; `endsOn` dan ustun; tugagani qayta yakunlanmaydi', async () => {
    const row = await teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'PHYSICS' });
    const ended = await teachingService.update(row.id, { end: true, endsOn: '2030-01-01' });
    expect(ended).toMatchObject({ endsOn: yesterday(), active: false });
    expect(getTables().audit.at(-1)).toMatchObject({ action: 'teaching.end', params: { endsOn: yesterday() } });

    const audits = getTables().audit.length;
    await expect(teachingService.update(row.id, { end: true })).resolves.toMatchObject({ endsOn: yesterday() });
    expect(getTables().audit.length).toBe(audits);
  });

  it('sinf o\'chirilsa uning dars yuklamasi ham o\'chadi (backend: cascade)', async () => {
    const cls = await classesService.create({ grade: 11, letter: 'V', shiftId: 'shf-1' });
    await teachingService.create({ staffId: TEACHER, classId: cls.id, subject: 'LAW' });
    await classesService.remove(cls.id);
    expect(getTables().teachingAssignments.some((a) => a.classId === cls.id)).toBe(false);
  });
});

describe('dars yuklamasi — fan o\'qituvchisi doirasining yagona manbai', () => {
  beforeEach(() => {
    fresh();
    loginAs('DIRECTOR');
  });

  it('yuklama qo\'shilsa sinf ochiladi, yakunlansa yopiladi; sinf rahbari ruxsatlari hech qachon', async () => {
    expect(teacherScope('students.view')).toEqual([]);
    await expect(studentsService.list({ classId: 'cls-8a' })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    loginAs('DIRECTOR');
    const row = await teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'PHYSICS' });
    expect(teacherScope('students.view')).toEqual(['cls-8a']);
    expect(teacherScope('attendance.view')).toEqual(['cls-8a']);
    expect(teacherScope('attendance.mark')).toEqual([]);
    const page = await studentsService.list({ classId: 'cls-8a', limit: 500 });
    expect(page.items.length).toBeGreaterThan(0);

    loginAs('DIRECTOR');
    await teachingService.update(row.id, { endsOn: yesterday() });
    expect(teacherScope('students.view')).toEqual([]);
    await expect(studentsService.list({ classId: 'cls-8a' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('kelajakda boshlanadigan yuklama bugun huquq bermaydi', async () => {
    await teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'PHYSICS', startsOn: addDays(clockToday(), 1) });
    expect(teacherScope('students.view')).toEqual([]);
  });

  it('xodim formasidagi `classIds` huquq bermaydi — faqat o\'tish qoidasi orqali yuklamaga aylanadi', async () => {
    // To'g'ridan-to'g'ri (o'tish qoidasisiz) yozilgan sinf — yuklama yo'q, huquq ham yo'q.
    transact((t) => {
      t.staff = t.staff.map((s) => (s.id === TEACHER ? { ...s, classIds: ['cls-6a'] } : s));
    });
    expect(teacherScope('students.view')).toEqual([]);
  });
});

describe('yuklama — fan o\'qituvchisi xodim formasidagi sinflarining yagona manbai', () => {
  beforeEach(() => {
    fresh();
    loginAs('DIRECTOR');
  });

  it('qo\'shish / yakunlash `classIds` ni ochiq yuklamalar sinflariga keltiradi (kelajakdagisi ham)', async () => {
    const a = await teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'PHYSICS' });
    expect(staffOf(TEACHER).classIds).toEqual(['cls-8a']);
    const b = await teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'MATH' });
    await teachingService.create({ staffId: TEACHER, classId: 'cls-5b', subject: 'MATH', startsOn: addDays(clockToday(), 7) });
    expect(staffOf(TEACHER).classIds).toEqual(['cls-5b', 'cls-8a']);

    await teachingService.update(a.id, { endsOn: yesterday() });
    expect(staffOf(TEACHER).classIds).toEqual(['cls-5b', 'cls-8a']);
    // Sinfdagi oxirgi yuklama yakunlansa — sinf formadan chiqadi.
    await teachingService.update(b.id, { endsOn: yesterday() });
    expect(staffOf(TEACHER).classIds).toEqual(['cls-5b']);
  });

  it('xodim formasini saqlash «Dars yuklamasi» sahifasidagi yuklamani o\'chirmaydi', async () => {
    const row = await teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'PHYSICS' });
    await staffService.update(TEACHER, { ...staffOf(TEACHER), phone: '+998 90 777 66 55' });
    expect(getTables().teachingAssignments.find((x) => x.id === row.id)).toMatchObject({ endsOn: null, subject: 'PHYSICS' });
    expect(getTables().teachingAssignments.filter((x) => x.staffId === TEACHER)).toHaveLength(1);
  });

  it('sinf rahbarining `classIds` i tegilmaydi', async () => {
    await teachingService.create({ staffId: 'stf-homeroom-7a', classId: 'cls-8a', subject: 'ALGEBRA' });
    expect(staffOf('stf-homeroom-7a').classIds).toEqual(['cls-7a']);
  });
});

describe('xodim formasi: o\'tish qoidasi (backend `syncTeachingAssignments`)', () => {
  beforeEach(() => {
    fresh();
    loginAs('DIRECTOR');
  });

  const rowsOf = (staffId: string) => getTables().teachingAssignments.filter((a) => a.staffId === staffId);

  it('yangi sinf — fan belgilanmagan yuklama; olib tashlangan sinf — kecha bilan tugaydi; mavjudi tegilmaydi', async () => {
    await staffService.update(TEACHER, { ...staffOf(TEACHER), classIds: ['cls-8a', 'cls-8b'] });
    expect(rowsOf(TEACHER).map((a) => [a.classId, a.subject, a.startsOn, a.endsOn])).toEqual([
      ['cls-8a', null, clockToday(), null],
      ['cls-8b', null, clockToday(), null],
    ]);
    const kept = rowsOf(TEACHER).find((a) => a.classId === 'cls-8a')!;
    await teachingService.update(kept.id, { subject: 'BIOLOGY' });

    await staffService.update(TEACHER, { ...staffOf(TEACHER), classIds: ['cls-8a'] });
    expect(rowsOf(TEACHER).find((a) => a.classId === 'cls-8b')?.endsOn).toBe(yesterday());
    expect(rowsOf(TEACHER).find((a) => a.id === kept.id)).toMatchObject({ subject: 'BIOLOGY', endsOn: null });
    expect(rowsOf(TEACHER)).toHaveLength(2);
  });

  it('ochiq (kelajakdagi ham) yuklamasi bor sinf qayta yaratilmaydi', async () => {
    await teachingService.create({ staffId: TEACHER, classId: 'cls-9a', subject: 'PHYSICS', startsOn: addDays(clockToday(), 3) });
    await staffService.update(TEACHER, { ...staffOf(TEACHER), classIds: ['cls-9a'] });
    expect(rowsOf(TEACHER)).toHaveLength(1);
    expect(staffOf(TEACHER).classIds).toEqual(['cls-9a']);
  });

  it('yangi fan o\'qituvchisi — formadagi sinflari yuklamaga aylanadi', async () => {
    const created = await staffService.create({ fullName: 'Yangi O\'qituvchi', position: 'Tarix o\'qituvchisi', role: 'TEACHER', phone: '+998 91 111 22 33', classIds: ['cls-5a'] });
    expect(rowsOf(created.id)).toEqual([expect.objectContaining({ classId: 'cls-5a', subject: null, endsOn: null, createdById: 'stf-director' })]);
  });

  it('formadan chiqqan sinf: faqat forma yaratgan (fansiz) yuklama tugaydi — sahifada fan belgilangani qoladi', async () => {
    const page = await teachingService.create({ staffId: TEACHER, classId: 'cls-8b', subject: 'PHYSICS' });
    // Eskirgan forma (8-B yuklamasidan oldin ochilgan) — 8-B yo'q.
    await staffService.update(TEACHER, { ...staffOf(TEACHER), classIds: ['cls-8a'] });
    expect(rowsOf(TEACHER).find((a) => a.id === page.id)).toMatchObject({ endsOn: null });
    expect(staffOf(TEACHER).classIds).toEqual(['cls-8a', 'cls-8b']);
  });

  it('TEACHER → sinf rahbari: yuklamalar qoladi (rahbar ham dars beradi)', async () => {
    await staffService.update(TEACHER, { ...staffOf(TEACHER), classIds: ['cls-8a'] });
    const before = rowsOf(TEACHER);
    await staffService.update(TEACHER, { ...staffOf(TEACHER), role: 'HOMEROOM', position: 'Sinf rahbari', classIds: ['cls-11b'] });
    expect(rowsOf(TEACHER)).toEqual(before);
  });

  it('rol TEACHER dan boshqasiga o\'tsa — barcha faol yuklamalar tugaydi; sinf rahbari formasi yuklamaga tegmaydi', async () => {
    await staffService.update(TEACHER, { ...staffOf(TEACHER), classIds: ['cls-8a', 'cls-8b'] });
    await staffService.update(TEACHER, { ...staffOf(TEACHER), role: 'DUTY', classIds: [] });
    expect(rowsOf(TEACHER).every((a) => a.endsOn === yesterday())).toBe(true);

    const before = rowsOf('stf-homeroom-7a');
    await staffService.update('stf-homeroom-7a', { ...staffOf('stf-homeroom-7a'), phone: '+998 90 000 11 22' });
    expect(rowsOf('stf-homeroom-7a')).toEqual(before);
  });
});

describe('maktab fanlari', () => {
  beforeEach(fresh);

  it("qo'shish: nom yig'iladi, takror yaratilmaydi, lug'atdagi fan nomi — SUBJECT_BUILTIN", async () => {
    loginAs('DIRECTOR');
    const arab = await teachingService.createCustomSubject({ name: '  Arab   tili ' });
    expect(arab).toMatchObject({ name: 'Arab tili', inUse: false });
    await expect(teachingService.createCustomSubject({ name: 'ARAB TILI' })).resolves.toEqual(arab);
    await expect(teachingService.createCustomSubject({ name: 'Matematika' })).rejects.toMatchObject({ code: 'CONFLICT', detail: 'SUBJECT_BUILTIN' });
    await expect(teachingService.createCustomSubject({ name: 'Информатика' })).rejects.toMatchObject({ code: 'CONFLICT', detail: 'SUBJECT_BUILTIN' });
    await expect(teachingService.createCustomSubject({ name: 'A' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await teachingService.customSubjects()).map((s) => s.name)).toEqual(['Arab tili']);
  });

  it("ruxsat: sinf rahbari (jadval) qo'sha oladi, o'chira olmaydi; fan o'qituvchisi — hech biri", async () => {
    loginAs('HOMEROOM');
    const created = await teachingService.createCustomSubject({ name: 'Shaxmat' });
    await expect(teachingService.customSubjects()).resolves.toHaveLength(1);
    await expect(teachingService.deleteCustomSubject(created.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    loginAsStaff(TEACHER, 'TEACHER');
    await expect(teachingService.customSubjects()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(teachingService.createCustomSubject({ name: 'Robototexnika' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it("yuklamada: OTHER + maktab fani, nomi ko'rinadi; boshqa maktab fani takror emas; ishlatilgani o'chirilmaydi", async () => {
    loginAs('DIRECTOR');
    const arab = await teachingService.createCustomSubject({ name: 'Arab tili' });
    const chess = await teachingService.createCustomSubject({ name: 'Shaxmat' });
    const row = await teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'OTHER', customSubjectId: arab.id });
    expect(row).toMatchObject({ subject: 'OTHER', customSubjectId: arab.id, subjectName: 'Arab tili' });
    await expect(teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'OTHER', customSubjectId: arab.id })).rejects.toMatchObject({
      code: 'CONFLICT',
      detail: 'TEACHING_DUPLICATE',
    });
    await expect(teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'OTHER', customSubjectId: chess.id })).resolves.toMatchObject({
      subjectName: 'Shaxmat',
    });
    await expect(teachingService.create({ staffId: TEACHER, classId: 'cls-8b', subject: 'MATH', customSubjectId: arab.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(teachingService.create({ staffId: TEACHER, classId: 'cls-8b', subject: 'OTHER', customSubjectId: 'yoq' })).rejects.toMatchObject({ code: 'VALIDATION' });

    expect((await teachingService.customSubjects()).find((s) => s.id === arab.id)?.inUse).toBe(true);
    await expect(teachingService.deleteCustomSubject(arab.id)).rejects.toMatchObject({ code: 'CONFLICT', detail: 'SUBJECT_IN_USE' });

    // Lug'at faniga o'tilsa maktab fani olib tashlanadi — endi o'chirish mumkin.
    const moved = await teachingService.update(row.id, { subject: 'PHYSICS', customSubjectId: null });
    expect(moved).toMatchObject({ subject: 'PHYSICS', customSubjectId: null, subjectName: null });
    await expect(teachingService.deleteCustomSubject(arab.id)).resolves.toBeUndefined();
    expect((await teachingService.customSubjects()).map((s) => s.name)).toEqual(['Shaxmat']);
  });

  it("tahrirda bir maktab fanidan boshqasiga o'tish", async () => {
    loginAs('DIRECTOR');
    const arab = await teachingService.createCustomSubject({ name: 'Arab tili' });
    const chess = await teachingService.createCustomSubject({ name: 'Shaxmat' });
    const row = await teachingService.create({ staffId: TEACHER, classId: 'cls-8a', subject: 'OTHER', customSubjectId: arab.id });
    await expect(teachingService.update(row.id, { subject: 'OTHER', customSubjectId: chess.id })).resolves.toMatchObject({ customSubjectId: chess.id, subjectName: 'Shaxmat' });
  });
});
