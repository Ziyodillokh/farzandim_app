// TZ U08 (P22b): xodim hisobini o'chirish so'rovi — darhol faolsiz, barcha sessiyalar yopiladi, telefon tozalanadi,
// direktorga bildirishnoma; 30 kun ichida qayta faollashtirish so'rovni bekor qiladi; muddat o'tgach anonimlashtirish
// («Sobiq xodim»): shaxsiy ma'lumot va izlar o'chadi, maktab yozuvlari joyida qoladi.

import { STAFF_SESSION_WIPE } from '../../src/school/mobile/staff-push.service';
import { FORMER_STAFF_NAME, StaffDeletionService } from '../../src/school/staff/staff-deletion.service';
import { resetDb } from './db';
import { createSchool, createStaff, login, LoggedIn, PASSWORD } from './school-fixtures';
import { deviceBody, newDevice, signedRefresh, stepUpHeader } from './school-mobile-fixtures';
import { createTestApp, TestApp } from './test-app';

const DAY_MS = 24 * 3_600_000;
const PHONE = '+998901234567';
const EMAIL = 'nigora@example.uz';
/** Panel (WEB) so'rovi — joriy parol bilan; ilova (MOBILE) — parolsiz, qayta tasdiq imzosi bilan (TZ U62). */
const WEB_REQUEST = { confirm: true, password: PASSWORD };

describe('Xodim hisobini o\'chirish so\'rovi (U08)', () => {
  let t: TestApp;
  let schoolId: string;
  let classB: string;
  let director: LoggedIn;

  const call = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', token: string, url: string, payload?: object, headers: Record<string, string> = {}) =>
    t.app.inject({ method, url: `/api/school${url}`, headers: { authorization: `Bearer ${token}`, ...headers }, payload });

  const anonymizeAt = (daysFromNow: number) => t.app.get(StaffDeletionService).anonymizeDue(new Date(Date.now() + daysFromNow * DAY_MS));

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    t.fcm.reset();
    const { school } = await createSchool(t.prisma);
    schoolId = school.id;
    const shift = await t.prisma.schoolShift.findFirstOrThrow({ where: { schoolId } });
    classB = (await t.prisma.schoolClass.create({ data: { schoolId, grade: 8, letter: 'B', name: '8-B', shiftId: shift.id } })).id;
    director = await login(t.app, 'direktor');
  });

  afterAll(() => t.close());

  /** Panel logini bor fan o'qituvchisi (8-B) — shaxsiy ma'lumotlari bilan. */
  async function teacher() {
    const staff = await createStaff(t.prisma, schoolId, 'TEACHER', 'nigora', [classB]);
    return t.prisma.schoolStaff.update({
      where: { id: staff.id },
      data: { fullName: 'Rahimova Nigora', phone: PHONE, email: EMAIL, position: 'Fizika o\'qituvchisi', photo: 'data:image/png;base64,AAAA' },
    });
  }

  /** Panel kod beradi, telefon ulanadi va FCM tokenini yozadi. */
  async function phone(staffId: string) {
    const code = (await call('POST', director.token, `/staff/${staffId}/app-code`)).json().code as string;
    const device = newDevice();
    const res = await t.app.inject({ method: 'POST', url: '/api/school/auth/mobile/activate', payload: { code, device: deviceBody(device) } });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { accessToken: string; refreshToken: string; sessionId: string };
    expect((await call('PUT', body.accessToken, '/auth/mobile/push-token', { token: 'fcm-nigora' })).statusCode).toBe(204);
    return { device, ...body };
  }

  const staffForm = (fullName: string) => ({ fullName, position: 'Fizika', role: 'TEACHER', phone: PHONE, email: EMAIL, classIds: [classB] });
  const feed = async (who: LoggedIn) => (await call('GET', who.token, '/notifications/feed')).json() as { kind: string; params: object; href: string | null }[];
  const listRow = async (staffId: string) =>
    ((await call('GET', director.token, '/staff?pageSize=100')).json().items as { id: string }[]).find((s) => s.id === staffId) as Record<string, unknown>;
  /** Ism nusxa sifatida yozilgan joylar (xodimga bog'lanmagan) va karta — anonimlashtirish ularni ham tozalaydi. */
  async function snapshots(staffId: string) {
    await t.prisma.schoolTimetableLesson.createMany({
      data: [
        { schoolId, classId: classB, weekday: 1, periodNo: 1, subject: 'physics', teacherName: 'Rahimova Nigora' },
        { schoolId, classId: classB, weekday: 1, periodNo: 2, subject: 'math', teacherName: 'Boshqa O\'qituvchi' },
      ],
    });
    await t.prisma.schoolStaffDay.create({
      data: { schoolId, staffId, date: '2026-12-01', status: 'EXCUSED', source: 'MANUAL', excuse: 'SICK', note: 'Nigora opa kasal, +998901234567' },
    });
    const card = await t.prisma.schoolStaffCard.create({ data: { schoolId, staffId, uid: '04A1B2C3D4E5F6', kind: 'UID', number: '000123' } });
    await t.prisma.schoolAuditLog.create({
      data: {
        schoolId, actorId: director.me.staff.id, actorName: 'Karimov Akmal', module: 'STAFF', action: 'staffCard.assign', entityId: card.id,
        summary: 'Xodim kartasi 000123 biriktirildi: Rahimova Nigora', params: { number: '000123', name: 'Rahimova Nigora' },
      },
    });
  }

  const panelLogin = () =>
    t.app.inject({ method: 'POST', url: '/api/school/auth/login', payload: { school: 'test-school', username: 'nigora', password: PASSWORD } });

  it('ilovadan so\'rov: darhol faolsiz, barcha sessiyalar yopiladi, telefon tozalanadi, direktorga faqat ism', async () => {
    const staff = await teacher();
    const web = await login(t.app, 'nigora');
    const p = await phone(staff.id);
    t.fcm.reset();

    // Imzosiz (o'g'irlangan token yolg'iz o'zi) — 403, hisob o'zgarmaydi.
    const unsigned = await call('POST', p.accessToken, '/auth/deletion-request', { confirm: true });
    expect(unsigned.json()).toMatchObject({ statusCode: 403, code: 'STEP_UP_REQUIRED' });
    expect(await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: staff.id } })).toMatchObject({ active: true, deletionRequestedAt: null });

    const stepUp = stepUpHeader(p.device, p.sessionId, 'POST', '/api/school/auth/deletion-request');
    const res = await call('POST', p.accessToken, '/auth/deletion-request', { confirm: true }, { 'x-step-up': stepUp });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { requestedAt: string; anonymizeAfter: string };
    expect(Date.parse(body.anonymizeAfter) - Date.parse(body.requestedAt)).toBe(30 * DAY_MS);

    const row = await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: staff.id } });
    expect(row).toMatchObject({ active: false, anonymizedAt: null });
    expect(row.deletionRequestedAt?.toISOString()).toBe(body.requestedAt);
    expect(await t.prisma.schoolStaffSession.count({ where: { staffId: staff.id, revokedAt: null } })).toBe(0);

    // Telefon: bir martalik tozalash xabari, keyin token, refresh va so'rovlar yopiq; panel ham chiqadi, qayta kira olmaydi.
    const wipes = t.fcm.sent.filter((s) => s.payload.data?.type === STAFF_SESSION_WIPE);
    expect(wipes.map((w) => w.payload.data?.sessionId)).toEqual([p.sessionId]);
    expect((await call('GET', p.accessToken, '/auth/me')).statusCode).toBe(401);
    const refresh = await t.app.inject({ method: 'POST', url: '/api/school/auth/mobile/refresh', payload: signedRefresh(p.device, p.refreshToken) });
    expect(refresh.statusCode).toBe(401);
    expect((await call('GET', web.token, '/auth/me')).statusCode).toBe(401);
    expect((await panelLogin()).statusCode).not.toBe(200);

    // Direktor: bildirishnoma (faqat ism, xodimlar ro'yxatiga), ro'yxat belgisi; jurnal — ilova kanali va sessiyasi.
    const note = (await feed(director)).find((n) => n.kind === 'STAFF_DELETION_REQUEST');
    expect(note).toMatchObject({ params: { name: 'Rahimova Nigora' }, href: '/staff' });
    expect(Object.keys(note!.params)).toEqual(['name']);
    expect(await listRow(staff.id)).toMatchObject({
      active: false,
      appConnected: false,
      deletionRequestedAt: body.requestedAt,
      anonymizeAfter: body.anonymizeAfter,
      anonymized: false,
    });
    const audit = await t.prisma.schoolAuditLog.findFirstOrThrow({ where: { schoolId, action: 'staff.deletionRequest' } });
    expect(audit).toMatchObject({ actorId: staff.id, entityId: staff.id, channel: 'MOBILE', sessionId: p.sessionId });
  });

  it('tasdiqsiz — 400; direktor va psixolog hisoblari — 409 (operator orqali), hech narsa o\'zgarmaydi', async () => {
    const staff = await teacher();
    const web = await login(t.app, 'nigora');
    expect((await call('POST', web.token, '/auth/deletion-request', {})).statusCode).toBe(400);
    expect((await call('POST', web.token, '/auth/deletion-request', { confirm: 'true', password: PASSWORD })).statusCode).toBe(400);
    // Panelda — joriy parolsiz yoki noto'g'ri parol bilan yo'q (ochiq qolgan tab).
    for (const body of [{ confirm: true }, { confirm: true, password: 'Noto-g-ri-2026' }]) {
      const res = await call('POST', web.token, '/auth/deletion-request', body);
      expect(res.statusCode).toBe(400);
      expect(res.json().message).toBe('password: errors.auth.wrongPassword');
    }
    expect((await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: staff.id } })).active).toBe(true);

    expect((await call('POST', director.token, '/auth/deletion-request', WEB_REQUEST)).statusCode).toBe(409);
    await createStaff(t.prisma, schoolId, 'PSYCHOLOGIST', 'psixolog');
    const psych = await login(t.app, 'psixolog');
    expect((await call('POST', psych.token, '/auth/deletion-request', WEB_REQUEST)).statusCode).toBe(409);
    expect(await t.prisma.schoolStaff.count({ where: { schoolId, deletionRequestedAt: { not: null } } })).toBe(0);
    expect(await t.prisma.schoolStaffNotification.count({ where: { schoolId, kind: 'STAFF_DELETION_REQUEST' } })).toBe(0);
  });

  it('30 kun ichida direktor qayta faollashtirsa — so\'rov bekor, anonimlashtirilmaydi', async () => {
    const staff = await teacher();
    const web = await login(t.app, 'nigora');
    expect((await call('POST', web.token, '/auth/deletion-request', WEB_REQUEST)).statusCode).toBe(200);
    expect((await feed(director)).some((n) => n.kind === 'STAFF_DELETION_REQUEST')).toBe(true);

    expect((await call('PATCH', director.token, `/staff/${staff.id}/active`, { active: true })).statusCode).toBe(200);
    // Bekor qilingan so'rov direktor lentasida qolmaydi.
    expect((await feed(director)).some((n) => n.kind === 'STAFF_DELETION_REQUEST')).toBe(false);
    const row = await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: staff.id } });
    expect(row).toMatchObject({ active: true, deletionRequestedAt: null, fullName: 'Rahimova Nigora' });
    const audit = await t.prisma.schoolAuditLog.findFirstOrThrow({ where: { schoolId, action: 'staff.activate' } });
    expect(audit.after).toMatchObject({ active: true, deletionCancelled: true });

    expect(await anonymizeAt(31)).toBe(0);
    expect((await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: staff.id } })).anonymizedAt).toBeNull();
    expect((await panelLogin()).statusCode).toBe(200);
  });

  it('30 kundan keyin anonimlashtirish: shaxsiy ma\'lumot va izlar o\'chadi, yozuvlar joyida, qayta tiklanmaydi', async () => {
    const staff = await teacher();
    const web = await login(t.app, 'nigora');
    // Izlar: idempotentlik keshi, ulanish kodi, jurnal yozuvlari (xodim — muallif va ob'ekt sifatida).
    expect((await call('PUT', web.token, `/profile/photo/${staff.id}`, { photo: null }, { 'idempotency-key': 'photo-key-0001' })).statusCode).toBe(200);
    expect(await t.prisma.schoolIdempotencyKey.count({ where: { staffId: staff.id } })).toBe(1);
    expect((await call('POST', director.token, `/staff/${staff.id}/app-code`)).statusCode).toBe(201);
    expect((await call('PUT', director.token, `/staff/${staff.id}`, staffForm('Rahimova Nigora'))).statusCode).toBe(200);
    // Ism nusxalari: dars jadvali, tabel izohi, karta va uning jurnal yozuvi (`entityId` — karta).
    await snapshots(staff.id);
    expect((await call('POST', web.token, '/auth/deletion-request', WEB_REQUEST)).statusCode).toBe(200);
    const assignments = await t.prisma.schoolTeachingAssignment.count({ where: { staffId: staff.id } });
    expect(assignments).toBeGreaterThan(0);

    expect(await anonymizeAt(29)).toBe(0);
    expect(await anonymizeAt(31)).toBe(1);
    expect(await anonymizeAt(32)).toBe(0);

    const row = await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: staff.id } });
    expect(row).toMatchObject({
      fullName: FORMER_STAFF_NAME,
      position: '',
      phone: '',
      email: '',
      photo: null,
      portrait: null,
      username: null,
      passwordHash: null,
      totpSecret: null,
      totpEnabled: false,
      active: false,
      role: 'TEACHER',
    });
    expect(row.anonymizedAt).not.toBeNull();
    expect(await t.prisma.schoolStaffSession.count({ where: { staffId: staff.id } })).toBe(0);
    expect(await t.prisma.schoolStaffActivationCode.count({ where: { staffId: staff.id } })).toBe(0);
    expect(await t.prisma.schoolIdempotencyKey.count({ where: { staffId: staff.id } })).toBe(0);
    expect(await t.prisma.schoolTeachingAssignment.count({ where: { staffId: staff.id } })).toBe(assignments);
    const lessons = await t.prisma.schoolTimetableLesson.findMany({ where: { schoolId }, orderBy: { periodNo: 'asc' } });
    expect(lessons.map((l) => l.teacherName)).toEqual([FORMER_STAFF_NAME, 'Boshqa O\'qituvchi']);
    expect(await t.prisma.schoolStaffDay.findFirstOrThrow({ where: { staffId: staff.id } })).toMatchObject({ note: null, status: 'EXCUSED' });
    expect(await t.prisma.schoolStaffCard.findFirstOrThrow({ where: { staffId: staff.id } })).toMatchObject({ status: 'BLOCKED', blockedReason: FORMER_STAFF_NAME });
    const cardLog = await t.prisma.schoolAuditLog.findFirstOrThrow({ where: { schoolId, action: 'staffCard.assign' } });
    expect(cardLog).toMatchObject({ summary: FORMER_STAFF_NAME, params: { number: '000123', name: FORMER_STAFF_NAME } });

    // Jurnal: muallif — «Sobiq xodim», IP yo'q; xodim haqidagi yozuvlarda tafsilot yo'q; anonimlashtirish — tizim yozuvi.
    const logs = await t.prisma.schoolAuditLog.findMany({ where: { schoolId, OR: [{ actorId: staff.id }, { entityId: staff.id }, { module: 'STAFF' }] } });
    expect(logs.length).toBeGreaterThanOrEqual(4);
    for (const log of logs) {
      const text = JSON.stringify(log);
      expect(text).not.toContain('Nigora');
      expect(text).not.toContain(PHONE);
      expect(text).not.toContain(EMAIL);
    }
    expect(logs.filter((l) => l.actorId === staff.id).every((l) => l.actorName === FORMER_STAFF_NAME && l.ip === null)).toBe(true);
    expect(logs.find((l) => l.action === 'staff.anonymize')).toMatchObject({ channel: 'SYSTEM', actorName: 'Tizim', params: { name: FORMER_STAFF_NAME } });

    // Direktor: bildirishnomada ham ism yo'q; ro'yxatda «o'chirilgan»; qayta faollashtirish / tahrir / login berish — 409.
    expect((await feed(director)).find((n) => n.kind === 'STAFF_DELETION_REQUEST')?.params).toEqual({ name: FORMER_STAFF_NAME });
    expect(await listRow(staff.id)).toMatchObject({ fullName: FORMER_STAFF_NAME, anonymized: true, deletionRequestedAt: null, anonymizeAfter: null });
    expect((await call('PATCH', director.token, `/staff/${staff.id}/active`, { active: true })).statusCode).toBe(409);
    expect((await call('PUT', director.token, `/staff/${staff.id}/account`, { username: 'yangi', password: 'Vaqtinchalik-2026' })).statusCode).toBe(409);
    expect((await call('PUT', director.token, `/staff/${staff.id}`, staffForm('Kimdir'))).statusCode).toBe(409);
  });

  it('maktabda shu ismli boshqa xodim bo\'lsa — ism nusxalariga tegilmaydi (uning yozuvlari buzilmaydi), hisob baribir anonim', async () => {
    const staff = await teacher();
    await t.prisma.schoolStaff.create({ data: { schoolId, fullName: 'Rahimova Nigora', role: 'TEACHER' } });
    await snapshots(staff.id);
    const web = await login(t.app, 'nigora');
    expect((await call('POST', web.token, '/auth/deletion-request', WEB_REQUEST)).statusCode).toBe(200);

    expect(await anonymizeAt(31)).toBe(1);
    expect((await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: staff.id } })).fullName).toBe(FORMER_STAFF_NAME);
    const lessons = await t.prisma.schoolTimetableLesson.findMany({ where: { schoolId }, orderBy: { periodNo: 'asc' } });
    expect(lessons[0].teacherName).toBe('Rahimova Nigora');
    expect((await t.prisma.schoolAuditLog.findFirstOrThrow({ where: { schoolId, action: 'staffCard.assign' } })).params).toMatchObject({ name: 'Rahimova Nigora' });
  });
});
