// «Dars yuklamasi» API (TZ P14): faqat direktor va administrator (`teaching.manage`), yaratish / ro'yxat / takror (409),
// tekshiruvlar, eski (fan aniqlanmagan) yuklamaga fan belgilash, tugatish — fan o'qituvchisi sinfga kirishni yo'qotadi,
// `/auth/me` sinflari (shapka, fanlar), audit.

import { addDays, tashkentDay } from '../../src/common/time/tashkent';
import { resetDb } from './db';
import { seedWorld, Session, sessionFor, World } from './school-attendance-fixtures';
import { schoolReq } from './school-child-fixtures';
import { createSchool } from './school-fixtures';
import { createTestApp, TestApp } from './test-app';

type Method = 'GET' | 'POST' | 'PATCH';

describe('School dars yuklamasi (P14)', () => {
  let t: TestApp;
  let w: World;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    w = await seedWorld(t);
  });

  afterAll(() => t.close());

  const api = (s: Session, method: Method, url = '', payload?: object) => schoolReq(t, s, method, `/teaching-assignments${url}`, payload);
  const me = async (s: Session) => (await schoolReq(t, s, 'GET', '/auth/me')).json();
  const detail = (s: Session, classId: string) => schoolReq(t, s, 'GET', `/classes/${classId}/detail`);
  /** Fixture: fan o'qituvchisining 8-B dagi eski yuklamasi (fan aniqlanmagan, xodim formasidan ko'chirilgan). */
  const legacyRow = () => t.prisma.schoolTeachingAssignment.findFirstOrThrow({ where: { staffId: w.teacher.staffId, classId: w.classB } });
  const teachingAudit = () =>
    t.prisma.schoolAuditLog.findMany({ where: { schoolId: w.schoolId, action: { startsWith: 'teaching.' } }, orderBy: { at: 'asc' } });

  /** Boshqa maktab: direktor sessiyasi va sinf. */
  async function otherSchool() {
    const { school, director } = await createSchool(t.prisma, 'other-school');
    const shift = await t.prisma.schoolShift.findFirstOrThrow({ where: { schoolId: school.id } });
    const cls = await t.prisma.schoolClass.create({ data: { schoolId: school.id, grade: 9, letter: 'V', name: '9-V', shiftId: shift.id } });
    return { director: await sessionFor(t, director.id), classId: cls.id };
  }

  it('ruxsat: faqat direktor va administrator; sinf rahbari, fan o\'qituvchisi, navbatchi, psixolog — 403', async () => {
    const legacy = await legacyRow();
    for (const who of [w.director, w.admin]) expect((await api(who, 'GET')).statusCode).toBe(200);

    for (const who of [w.homeroom, w.teacher, w.duty, w.psych]) {
      const list = await api(who, 'GET');
      expect(list.statusCode).toBe(403);
      expect(list.json()).toMatchObject({ code: 'FORBIDDEN' });
      expect((await api(who, 'POST', '', { staffId: w.teacher.staffId, classId: w.classA, subject: 'MATH' })).statusCode).toBe(403);
      expect((await api(who, 'PATCH', `/${legacy.id}`, { subject: 'MATH' })).statusCode).toBe(403);
    }
    expect(await t.prisma.schoolTeachingAssignment.count()).toBe(1);
    expect((await legacyRow()).subject).toBeNull();
    expect(await teachingAudit()).toEqual([]);
  });

  it('yaratish: qator shakli, createdById, ro\'yxat tartibi va filtrlari; takror — 409 TEACHING_DUPLICATE', async () => {
    const today = tashkentDay();
    const created = await api(w.director, 'POST', '', { staffId: w.teacher.staffId, classId: w.classA, subject: 'MATH', groupName: '  1-guruh ' });
    expect(created.statusCode).toBe(201);
    const row = created.json();
    expect(row).toEqual({
      id: expect.any(String),
      staffId: w.teacher.staffId,
      staffName: 'TEACHER xodim',
      staffRole: 'TEACHER',
      classId: w.classA,
      className: '7-A',
      subject: 'MATH',
      customSubjectId: null,
      subjectName: null,
      groupName: '1-guruh',
      startsOn: today,
      endsOn: null,
      active: true,
      createdAt: expect.any(String),
    });
    expect((await t.prisma.schoolTeachingAssignment.findUniqueOrThrow({ where: { id: row.id } })).createdById).toBe(w.director.staffId);

    // Sinf rahbari boshqa sinfda dars berishi mumkin.
    const homeroomTeaches = await api(w.admin, 'POST', '', { staffId: w.homeroom.staffId, classId: w.classB, subject: 'ENGLISH' });
    expect(homeroomTeaches.statusCode).toBe(201);
    expect(homeroomTeaches.json()).toMatchObject({ staffRole: 'HOMEROOM', className: '8-B', groupName: null });

    // Tartib: sinf (7-A, 8-B), keyin fan — belgilanmagani birinchi.
    const list = (await api(w.admin, 'GET')).json() as Array<{ className: string; subject: string | null; staffId: string }>;
    expect(list.map((r) => [r.className, r.subject])).toEqual([
      ['7-A', 'MATH'],
      ['8-B', null],
      ['8-B', 'ENGLISH'],
    ]);
    expect((await api(w.admin, 'GET', `?classId=${w.classA}`)).json()).toHaveLength(1);
    expect(((await api(w.admin, 'GET', `?staffId=${w.teacher.staffId}`)).json() as unknown[]).length).toBe(2);
    expect((await api(w.admin, 'GET', '?status=ended')).statusCode).toBe(400);

    // Takror: shu xodim × sinf × fan × guruh (guruh registrsiz) — hozir faol yoki kelgusida boshlanadigan.
    for (const startsOn of [undefined, addDays(today, 30)]) {
      const duplicate = await api(w.admin, 'POST', '', { staffId: w.teacher.staffId, classId: w.classA, subject: 'MATH', groupName: '1-GURUH', startsOn });
      expect(duplicate.statusCode).toBe(409);
      expect(duplicate.json()).toMatchObject({ code: 'TEACHING_DUPLICATE', duplicateId: row.id });
    }
    // Boshqa guruh — takror emas.
    expect((await api(w.admin, 'POST', '', { staffId: w.teacher.staffId, classId: w.classA, subject: 'MATH', groupName: '2-guruh' })).statusCode).toBe(201);
    expect(await t.prisma.schoolTeachingAssignment.count({ where: { classId: w.classA } })).toBe(2);
  });

  it('tekshiruvlar: navbatchi / nofaol xodim — 400, boshqa maktab sinfi — 404, noto\'g\'ri fan va sana — 400', async () => {
    const other = await otherSchool();
    const post = (body: object) => api(w.director, 'POST', '', { staffId: w.teacher.staffId, classId: w.classA, subject: 'MATH', ...body });

    const duty = await post({ staffId: w.duty.staffId });
    expect(duty.statusCode).toBe(400);
    expect(duty.json()).toMatchObject({ code: 'VALIDATION', message: 'staffId: errors.form.teachingStaff' });
    expect((await post({ staffId: w.psych.staffId })).json()).toMatchObject({ message: 'staffId: errors.form.teachingStaff' });

    expect((await post({ classId: other.classId })).statusCode).toBe(404);
    expect((await post({ subject: 'ASTROLOGY' })).json()).toMatchObject({ code: 'VALIDATION', message: 'subject: errors.form.required' });
    expect((await post({ startsOn: '2026-02-30' })).json()).toMatchObject({ code: 'VALIDATION', message: 'startsOn: errors.form.invalidDate' });
    expect((await post({ groupName: 'x'.repeat(41) })).json()).toMatchObject({ message: 'groupName: errors.form.tooLong' });

    await t.prisma.schoolStaff.update({ where: { id: w.teacher.staffId }, data: { active: false } });
    expect((await post({})).json()).toMatchObject({ code: 'VALIDATION', message: 'staffId: errors.form.teachingStaff' });

    // Boshqa maktab xodimi bizning xodimga yuklama bera olmaydi (o'z maktabida bunday xodim yo'q).
    expect((await api(other.director, 'POST', '', { staffId: w.homeroom.staffId, classId: other.classId, subject: 'MATH' })).statusCode).toBe(400);
    expect(await t.prisma.schoolTeachingAssignment.count()).toBe(1);
  });

  it('PATCH: eski yuklamaga fan belgilash; boshqa maktab qatori — 404; takror fan — 409', async () => {
    const legacy = await legacyRow();
    const other = await otherSchool();

    const patched = await api(w.director, 'PATCH', `/${legacy.id}`, { subject: 'PHYSICS' });
    expect(patched.statusCode).toBe(200);
    expect(patched.json()).toMatchObject({ id: legacy.id, subject: 'PHYSICS', groupName: null, startsOn: legacy.startsOn, endsOn: null, active: true });

    expect((await api(other.director, 'PATCH', `/${legacy.id}`, { subject: 'MATH' })).statusCode).toBe(404);
    expect((await api(other.director, 'GET', '?status=all')).json()).toEqual([]);
    expect((await api(w.director, 'PATCH', '/no-such-id', { subject: 'MATH' })).statusCode).toBe(404);

    const math = (await api(w.director, 'POST', '', { staffId: w.teacher.staffId, classId: w.classB, subject: 'MATH' })).json();
    const clash = await api(w.director, 'PATCH', `/${legacy.id}`, { subject: 'MATH' });
    expect(clash.statusCode).toBe(409);
    expect(clash.json()).toMatchObject({ code: 'TEACHING_DUPLICATE', duplicateId: math.id });
    expect((await legacyRow()).subject).toBe('PHYSICS');

    // Guruh: bo'sh — `null`; bir xil qiymat — o'zgarish yo'q (audit yozilmaydi).
    expect((await api(w.director, 'PATCH', `/${legacy.id}`, { groupName: '1-guruh' })).json()).toMatchObject({ groupName: '1-guruh' });
    expect((await api(w.director, 'PATCH', `/${legacy.id}`, { groupName: '  ' })).json()).toMatchObject({ groupName: null });
    expect((await api(w.director, 'PATCH', `/${legacy.id}`, { subject: 'PHYSICS' })).statusCode).toBe(200);
    expect((await teachingAudit()).map((a) => a.action).sort()).toEqual(['teaching.assign', 'teaching.update', 'teaching.update', 'teaching.update']);
  });

  it('tugatish: endsOn = kecha — faol ro\'yxatdan chiqadi, fan o\'qituvchisi sinfga kira olmaydi; kelgusi yuklama, bekor qilish, noto\'g\'ri sana', async () => {
    const legacy = await legacyRow();
    const today = tashkentDay();
    const yesterday = addDays(today, -1);
    expect((await detail(w.teacher, w.classB)).statusCode).toBe(200);

    const ended = await api(w.director, 'PATCH', `/${legacy.id}`, { endsOn: yesterday });
    expect(ended.statusCode).toBe(200);
    expect(ended.json()).toMatchObject({ id: legacy.id, endsOn: yesterday, active: false });

    const ids = async (query: string) => ((await api(w.director, 'GET', query)).json() as Array<{ id: string }>).map((r) => r.id);
    expect(await ids(`?classId=${w.classB}`)).not.toContain(legacy.id);
    expect(await ids(`?classId=${w.classB}&status=active`)).not.toContain(legacy.id);
    expect(await ids(`?classId=${w.classB}&status=all`)).toContain(legacy.id);
    expect((await detail(w.teacher, w.classB)).statusCode).toBe(403);
    expect((await me(w.teacher)).classes).toEqual([]);

    // Kelgusi yuklama: «faol» ro'yxatda bor (hali boshlanmagan — `active: false`), kirish bermaydi.
    const future = (await api(w.director, 'POST', '', { staffId: w.teacher.staffId, classId: w.classA, subject: 'MATH', startsOn: addDays(today, 10) })).json();
    expect(future).toMatchObject({ startsOn: addDays(today, 10), endsOn: null, active: false });
    expect(await ids(`?classId=${w.classA}`)).toEqual([future.id]);
    expect((await detail(w.teacher, w.classA)).statusCode).toBe(403);

    // Bekor qilish: tugash boshlanishdan oldin — qabul qilinadi, hech qachon faol emas, «faol» ro'yxatdan chiqadi.
    const cancelled = await api(w.director, 'PATCH', `/${future.id}`, { endsOn: today });
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json()).toMatchObject({ startsOn: addDays(today, 10), endsOn: today, active: false });
    expect(await ids(`?classId=${w.classA}`)).toEqual([]);
    expect(await ids(`?classId=${w.classA}&status=all`)).toEqual([future.id]);

    expect((await api(w.director, 'PATCH', `/${legacy.id}`, { endsOn: '2026-13-01' })).json()).toMatchObject({
      code: 'VALIDATION',
      message: 'endsOn: errors.form.invalidDate',
    });

    // Tugash sanasini olib tashlash — yuklama yana faol, kirish qaytadi.
    expect((await api(w.director, 'PATCH', `/${legacy.id}`, { endsOn: null })).json()).toMatchObject({ endsOn: null, active: true });
    expect((await detail(w.teacher, w.classB)).statusCode).toBe(200);
  });

  it('«Yakunlash» (end: true): sanani server hisoblaydi (Toshkent kuni — kecha); tugagan yuklama qayta yakunlanmaydi', async () => {
    const legacy = await legacyRow();
    const yesterday = addDays(tashkentDay(), -1);

    const ended = await api(w.director, 'PATCH', `/${legacy.id}`, { end: true, endsOn: '2030-01-01' });
    expect(ended.statusCode).toBe(200);
    expect(ended.json()).toMatchObject({ id: legacy.id, endsOn: yesterday, active: false });
    expect((await detail(w.teacher, w.classB)).statusCode).toBe(403);

    const before = await teachingAudit();
    expect((await api(w.director, 'PATCH', `/${legacy.id}`, { end: true })).json()).toMatchObject({ endsOn: yesterday });
    expect(await teachingAudit()).toHaveLength(before.length);
  });

  it('fan o\'qituvchisining formadagi sinflari yuklamaga tenglashadi: sahifadagi yuklamani formani saqlash o\'chirmaydi', async () => {
    const staffClasses = async () =>
      (await t.prisma.schoolStaffClass.findMany({ where: { staffId: w.teacher.staffId }, select: { classId: true } })).map((r) => r.classId).sort();
    const created = (await api(w.director, 'POST', '', { staffId: w.teacher.staffId, classId: w.classA, subject: 'PHYSICS' })).json();
    expect(await staffClasses()).toEqual([w.classA, w.classB].sort());

    // Formani saqlash (masalan, telefonni o'zgartirish) — forma endi ikkala sinfni ko'rsatadi, yuklama saqlanadi.
    const view = (await schoolReq(t, w.director, 'GET', '/staff')).json().items.find((x: { id: string }) => x.id === w.teacher.staffId);
    // Fixture lavozimi bo'sh — forma uni talab qiladi.
    const body = { fullName: view.fullName, position: 'Fizika o\'qituvchisi', role: 'TEACHER', phone: '+998901112244', classIds: view.classIds };
    const openClasses = async () => (await api(w.director, 'GET', `?staffId=${w.teacher.staffId}`)).json().map((r: { classId: string }) => r.classId).sort();
    expect((await schoolReq(t, w.director, 'PUT', `/staff/${w.teacher.staffId}`, body)).statusCode).toBe(200);
    expect(await openClasses()).toEqual([w.classA, w.classB].sort());

    // Eskirgan forma (fizika yuklamasidan oldin ochilgan — 7-A yo'q): fan belgilangan yuklama tugamaydi, sinf formaga qaytadi.
    expect((await schoolReq(t, w.director, 'PUT', `/staff/${w.teacher.staffId}`, { ...body, classIds: [w.classB] })).statusCode).toBe(200);
    expect(await openClasses()).toEqual([w.classA, w.classB].sort());
    expect(await staffClasses()).toEqual([w.classA, w.classB].sort());

    // Sahifada oxirgi yuklama tugatilsa — sinf formadan ham chiqadi.
    const yesterday = addDays(tashkentDay(), -1);
    expect((await api(w.director, 'PATCH', `/${created.id}`, { endsOn: yesterday })).statusCode).toBe(200);
    expect(await staffClasses()).toEqual([w.classB]);
  });

  it('/auth/me classes: sinf rahbari — HOMEROOM, fan o\'qituvchisi — TEACHER va fanlar; butun maktab roli — []', async () => {
    expect((await me(w.homeroom)).classes).toEqual([{ id: w.classA, name: '7-A', hats: ['HOMEROOM'], subjects: [] }]);
    expect((await me(w.teacher)).classes).toEqual([{ id: w.classB, name: '8-B', hats: ['TEACHER'], subjects: [] }]);
    expect((await me(w.director)).classes).toEqual([]);
    expect((await me(w.admin)).classes).toEqual([]);

    const legacy = await legacyRow();
    expect((await api(w.director, 'PATCH', `/${legacy.id}`, { subject: 'PHYSICS' })).statusCode).toBe(200);
    expect((await api(w.director, 'POST', '', { staffId: w.teacher.staffId, classId: w.classB, subject: 'MATH', groupName: '1-guruh' })).statusCode).toBe(201);
    expect((await api(w.director, 'POST', '', { staffId: w.homeroom.staffId, classId: w.classA, subject: 'ALGEBRA' })).statusCode).toBe(201);
    expect((await api(w.director, 'POST', '', { staffId: w.homeroom.staffId, classId: w.classB, subject: 'ENGLISH' })).statusCode).toBe(201);

    const teacher = await me(w.teacher);
    expect(teacher.classes).toEqual([{ id: w.classB, name: '8-B', hats: ['TEACHER'], subjects: ['MATH', 'PHYSICS'] }]);
    expect(teacher.classIds).toEqual([w.classB]);
    expect((await me(w.homeroom)).classes).toEqual([
      { id: w.classA, name: '7-A', hats: ['HOMEROOM', 'TEACHER'], subjects: ['ALGEBRA'] },
      { id: w.classB, name: '8-B', hats: ['TEACHER'], subjects: ['ENGLISH'] },
    ]);
  });

  it('audit: teaching.assign / teaching.update / teaching.end — direktor nomidan, parametrlar bilan', async () => {
    const legacy = await legacyRow();
    const created = (await api(w.director, 'POST', '', { staffId: w.teacher.staffId, classId: w.classA, subject: 'MATH' })).json();
    expect((await api(w.director, 'POST', '', { staffId: w.teacher.staffId, classId: w.classA, subject: 'MATH' })).statusCode).toBe(409);
    expect((await api(w.director, 'PATCH', `/${legacy.id}`, { subject: 'PHYSICS' })).statusCode).toBe(200);
    const yesterday = addDays(tashkentDay(), -1);
    expect((await api(w.admin, 'PATCH', `/${created.id}`, { endsOn: yesterday })).statusCode).toBe(200);

    const logs = await teachingAudit();
    expect(logs.map((l) => l.action).sort()).toEqual(['teaching.assign', 'teaching.end', 'teaching.update']);
    const byAction = (action: string) => logs.find((l) => l.action === action);
    const [assign, update, end] = [byAction('teaching.assign'), byAction('teaching.update'), byAction('teaching.end')];
    expect(assign).toMatchObject({
      module: 'STAFF',
      actorId: w.director.staffId,
      entityId: created.id,
      params: { staff: 'TEACHER xodim', className: '7-A', subject: 'MATH' },
      after: { staffId: w.teacher.staffId, classId: w.classA, subject: 'MATH', groupName: null, endsOn: null },
    });
    expect(update).toMatchObject({
      actorId: w.director.staffId,
      entityId: legacy.id,
      params: { staff: 'TEACHER xodim', className: '8-B', subject: 'PHYSICS' },
      before: { subject: null },
      after: { subject: 'PHYSICS' },
    });
    expect(end).toMatchObject({
      actorId: w.admin.staffId,
      entityId: created.id,
      params: { staff: 'TEACHER xodim', className: '7-A', subject: 'MATH', endsOn: yesterday },
      before: { endsOn: null },
      after: { endsOn: yesterday },
    });
  });
});
