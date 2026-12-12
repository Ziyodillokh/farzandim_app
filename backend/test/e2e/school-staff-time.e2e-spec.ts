// Xodimlar davomati: xodim kartasi (o'quvchi kartasi bilan bitta chip maydoni), kiosk tegishi
// (keldi / ketdi / takror / kechikish), kunlik holat, oylik tabel, tuzatish va ruxsatlar.

import { resetDb } from './db';
import { at, DAY, seedWorld, Session, sessionFor, setNow, staffSession, World } from './school-attendance-fixtures';
import { createTestApp, TestApp } from './test-app';

const UID_T = '04:aa:bb:cc:dd:ee:01';
const UID_H = '04:aa:bb:cc:dd:ee:02';
const UID_S = '04:aa:bb:cc:dd:ee:03';

describe('Xodimlar davomati', () => {
  let t: TestApp;
  let w: World;
  let accountant: Session;

  const api = (s: Session, method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
    t.app.inject({ method, url: `/api/school${url}`, headers: { authorization: `Bearer ${s.token}` }, ...(payload && { payload }) });
  const tap = (uid: string) => api(w.duty, 'POST', '/attendance/kiosk/card-tap', { uid, kioskId: 'gate-1' });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    w = await seedWorld(t);
    accountant = await staffSession(t, w.schoolId, 'ACCOUNTANT', 'buxgalter');
    // Xodimlar oy boshidan beri ishlaydi (tabeldagi «kelmadi» hisobi uchun).
    await t.prisma.schoolStaff.updateMany({ where: { schoolId: w.schoolId }, data: { createdAt: new Date('2026-09-01T00:00:00Z') } });
    setNow(t, at(DAY, '07:30'));
  });

  afterAll(() => t.close());

  it('karta: xodimga biriktirish, o\'quvchi kartasi bilan bitta chip maydoni, ruxsatlar', async () => {
    const card = await api(w.director, 'POST', '/staff-time/cards', { staffId: w.teacher.staffId, uid: UID_T });
    expect(card.statusCode).toBe(201);
    expect(card.json()).toMatchObject({ uid: '04AABBCCDDEE01', status: 'ACTIVE', staffId: w.teacher.staffId, number: expect.stringMatching(/^[1-9]\d{9}$/), replacedNumber: null });

    const onStudent = await api(w.director, 'POST', '/cards', { studentId: w.vali, uid: UID_T });
    expect(onStudent.statusCode).toBe(409);
    expect(onStudent.json()).toMatchObject({ code: 'CARD_TAKEN' });
    expect((await api(w.director, 'POST', '/cards', { studentId: w.vali, uid: UID_S })).statusCode).toBe(201);
    const onStaff = await api(w.admin, 'POST', '/staff-time/cards', { staffId: w.homeroom.staffId, uid: UID_S });
    expect(onStaff.statusCode).toBe(409);
    expect(onStaff.json()).toMatchObject({ code: 'CARD_TAKEN' });

    expect((await api(w.duty, 'POST', '/staff-time/cards', { staffId: w.homeroom.staffId, uid: UID_H })).statusCode).toBe(403);
    expect((await api(accountant, 'POST', '/staff-time/cards', { staffId: w.homeroom.staffId, uid: UID_H })).statusCode).toBe(403);
    expect((await api(accountant, 'GET', '/staff-time/cards')).json().items).toHaveLength(1);
    expect((await api(w.teacher, 'GET', '/staff-time/cards')).statusCode).toBe(403);
  });

  it('kiosk: keldi (vaqtida / kech), 1 daqiqa ichida takror, ketdi; kunlik holat va tabel', async () => {
    const teacherCard = (await api(w.director, 'POST', '/staff-time/cards', { staffId: w.teacher.staffId, uid: UID_T })).json();
    await api(w.director, 'POST', '/staff-time/cards', { staffId: w.homeroom.staffId, uid: UID_H });
    // O'qituvchi kartani oy boshida olgan — «kelmadi» 1-oktyabrdan hisoblanadi; rahbarniki bugun.
    await t.prisma.schoolStaffCard.update({ where: { id: teacherCard.id }, data: { issuedAt: new Date('2026-10-01T03:00:00Z') } });

    setNow(t, at(DAY, '07:40'));
    const inTap = (await tap(UID_T)).json();
    expect(inTap).toMatchObject({ result: 'IN', status: 'PRESENT', lateMinutes: 0, student: null, staff: { id: w.teacher.staffId } });
    expect((await tap(UID_T)).json()).toMatchObject({ result: 'NONE' });

    setNow(t, at(DAY, '08:05'));
    expect((await tap(UID_H)).json()).toMatchObject({ result: 'IN', status: 'LATE', lateMinutes: 20 });

    setNow(t, at(DAY, '16:10'));
    expect((await tap(UID_T)).json()).toMatchObject({ result: 'OUT' });
    const log = await t.prisma.schoolCardTap.findMany({ where: { holderStaffId: w.teacher.staffId }, orderBy: { tappedAt: 'asc' } });
    expect(log.map((r) => r.result)).toEqual(['IN', 'NONE', 'OUT']);
    expect(await t.prisma.schoolAttendance.count()).toBe(0);

    setNow(t, at(DAY, '16:20'));
    const day = (await api(w.director, 'GET', '/staff-time/day')).json();
    expect(day).toMatchObject({ date: DAY, leadMinutes: 15 });
    const byId = new Map(day.items.map((i: { staffId: string }) => [i.staffId, i]));
    expect(byId.get(w.teacher.staffId)).toMatchObject({
      state: 'LEFT',
      expectedAt: '07:45',
      card: { status: 'ACTIVE' },
      day: { status: 'PRESENT', inAt: '07:40', outAt: '16:10', inside: false, workedMinutes: 510, source: 'CARD' },
    });
    expect(byId.get(w.homeroom.staffId)).toMatchObject({ state: 'IN', day: { status: 'LATE', lateMinutes: 20, inside: true, workedMinutes: null } });
    // Kartasi yo'q xodim «kelmadi» emas — ma'lumot yo'q (tabel buzilmaydi).
    expect(byId.get(w.director.staffId)).toMatchObject({ state: 'NO_CARD', day: null, card: null });
    expect(day.summary).toMatchObject({ total: 7, present: 2, late: 1, inside: 1, left: 1, absent: 0, noCard: 5 });

    const month = (await api(accountant, 'GET', '/staff-time/month?month=2026-10')).json();
    expect(month.dates).toHaveLength(31);
    const teacherRow = month.rows.find((r: { staffId: string }) => r.staffId === w.teacher.staffId);
    // 1–19 oktyabr: 19 kun − 3 yakshanba = 16 ish kuni yozuvsiz (20-oktyabr — bugun, hisobga kirmaydi).
    expect(teacherRow.totals).toEqual({ present: 1, late: 0, lateMinutes: 0, excused: 0, absent: 16, workedMinutes: 510 });
    expect(teacherRow.days[DAY]).toMatchObject({ inAt: '07:40', outAt: '16:10' });
    const homeroomRow = month.rows.find((r: { staffId: string }) => r.staffId === w.homeroom.staffId);
    expect(homeroomRow.totals).toMatchObject({ present: 1, late: 1, absent: 0 });
    const directorRow = month.rows.find((r: { staffId: string }) => r.staffId === w.director.staffId);
    expect(directorRow).toMatchObject({ workdays: [], totals: { absent: 0 } });

    // Kartani bir oz kech tegizgan: kecha karta olgan, bugun kelmagan — endi «kelmadi».
    setNow(t, at('2026-10-21', '10:00'));
    const next = (await api(w.director, 'GET', '/staff-time/day')).json();
    expect(next.items.find((i: { staffId: string }) => i.staffId === w.homeroom.staffId)).toMatchObject({ state: 'ABSENT' });
    setNow(t, at(DAY, '16:20'));

    const mine = (await api(w.teacher, 'GET', '/staff-time/me?month=2026-10')).json();
    expect(mine.row).toMatchObject({ staffId: w.teacher.staffId, totals: { present: 1 } });
    expect((await api(w.teacher, 'GET', '/staff-time/day')).statusCode).toBe(403);
  });

  it('tanilmagan karta: kioskda kodi ko\'rinadi, rahbar ro\'yxatdan tanlab biriktiradi, keyin kiosk taniydi', async () => {
    setNow(t, at(DAY, '07:40'));
    expect((await tap(UID_T)).json()).toMatchObject({ result: 'UNKNOWN', uid: '04AABBCCDDEE01', staff: null, student: null });
    await tap(UID_T);
    setNow(t, at(DAY, '07:41'));
    expect((await tap(UID_H)).json()).toMatchObject({ result: 'UNKNOWN', uid: '04AABBCCDDEE02' });

    const recent = await api(w.director, 'GET', '/staff-time/cards/unknown-taps');
    expect(recent.statusCode).toBe(200);
    expect(recent.json().items).toEqual([
      { uid: '04AABBCCDDEE02', lastTappedAt: at(DAY, '07:41').toISOString(), taps: 1 },
      { uid: '04AABBCCDDEE01', lastTappedAt: at(DAY, '07:40').toISOString(), taps: 2 },
    ]);
    expect((await api(w.duty, 'GET', '/staff-time/cards/unknown-taps')).statusCode).toBe(403);
    expect((await api(accountant, 'GET', '/staff-time/cards/unknown-taps')).statusCode).toBe(403);

    // Ro'yxatdan tanlab biriktirildi — ro'yxatdan chiqadi, kiosk endi o'qituvchini taniydi.
    expect((await api(w.director, 'POST', '/staff-time/cards', { staffId: w.teacher.staffId, uid: '04AABBCCDDEE01' })).statusCode).toBe(201);
    expect((await api(w.director, 'GET', '/staff-time/cards/unknown-taps')).json().items.map((i: { uid: string }) => i.uid)).toEqual(['04AABBCCDDEE02']);
    setNow(t, at(DAY, '07:45'));
    expect((await tap(UID_T)).json()).toMatchObject({ result: 'IN', uid: null, staff: { id: w.teacher.staffId } });

    // Kartalar jurnali: xodim tegishi «noma'lum karta» emas — ismi va karta raqami bilan.
    const teacher = await t.prisma.schoolStaff.findUniqueOrThrow({ where: { id: w.teacher.staffId } });
    const journal = (await api(w.director, 'GET', '/cards/taps')).json().items;
    expect(journal[0]).toMatchObject({ result: 'IN', studentName: null, staffName: teacher.fullName, cardNumber: expect.stringMatching(/^[1-9]\d{9}$/) });
    expect(journal[1]).toMatchObject({ result: 'UNKNOWN', staffName: null, uid: '04AABBCCDDEE02' });
  });

  it('bayt tartibi: boshqa o\'qigichda teskari yozilgan karta ham taniladi, chip ikkinchi egaga berilmaydi', async () => {
    // Telefonda biriktirilgan (to'g'ri tartib), kirishdagi USB o'qigich teskari tartibda yuboradi.
    expect((await api(w.director, 'POST', '/staff-time/cards', { staffId: w.teacher.staffId, uid: '04A1B2C3D4E5F6' })).statusCode).toBe(201);
    expect((await api(w.director, 'POST', '/cards', { studentId: w.vali, uid: '11223344' })).statusCode).toBe(201);
    setNow(t, at(DAY, '07:40'));
    expect((await tap('F6E5D4C3B2A104')).json()).toMatchObject({ result: 'IN', staff: { id: w.teacher.staffId } });
    setNow(t, at(DAY, '07:41'));
    expect((await tap('44332211')).json()).toMatchObject({ result: 'IN', student: { id: w.vali } });

    for (const [url, body] of [
      ['/staff-time/cards', { staffId: w.homeroom.staffId, uid: 'F6E5D4C3B2A104' }],
      ['/cards', { studentId: w.malika, uid: '44332211' }],
    ] as const) {
      const dup = await api(w.director, 'POST', url, body);
      expect(dup.statusCode).toBe(409);
      expect(dup.json()).toMatchObject({ code: 'CARD_TAKEN' });
    }
  });

  it('tuzatish: sababli kun, qo\'lda vaqt, o\'chirish; kelajak sanasi va ruxsat', async () => {
    setNow(t, at(DAY, '12:00'));
    const excused = await api(w.director, 'PUT', `/staff-time/days/${w.admin.staffId}/${DAY}`, { kind: 'EXCUSED', excuse: 'SICK', note: 'Kasallik varaqasi' });
    expect(excused.statusCode).toBe(200);
    expect(excused.json()).toMatchObject({ status: 'EXCUSED', excuse: 'SICK', source: 'MANUAL' });

    const manual = (await api(w.admin, 'PUT', `/staff-time/days/${w.duty.staffId}/${DAY}`, { kind: 'TIMES', inAt: '07:58', outAt: '11:30' })).json();
    expect(manual).toMatchObject({ status: 'LATE', lateMinutes: 13, inAt: '07:58', outAt: '11:30', workedMinutes: 212, source: 'MANUAL' });

    const day = (await api(w.director, 'GET', '/staff-time/day')).json();
    const states = new Map(day.items.map((i: { staffId: string; state: string }) => [i.staffId, i.state]));
    expect(states.get(w.admin.staffId)).toBe('EXCUSED');
    expect(states.get(w.duty.staffId)).toBe('LEFT');

    expect((await api(w.director, 'PUT', `/staff-time/days/${w.admin.staffId}/${DAY}`, { kind: 'CLEAR' })).json()).toBeNull();
    expect(await t.prisma.schoolStaffDay.count({ where: { staffId: w.admin.staffId } })).toBe(0);
    expect(await t.prisma.schoolAuditLog.count({ where: { action: 'staffTime.correct' } })).toBe(3);

    expect((await api(w.director, 'PUT', `/staff-time/days/${w.admin.staffId}/2026-10-21`, { kind: 'CLEAR' })).statusCode).toBe(400);
    expect((await api(w.director, 'PUT', `/staff-time/days/${w.admin.staffId}/2026-02-31`, { kind: 'CLEAR' })).statusCode).toBe(400);
    expect((await api(w.director, 'GET', '/staff-time/day?date=2026-13-45')).statusCode).toBe(400);
    expect((await api(w.director, 'PUT', `/staff-time/days/${w.admin.staffId}/${DAY}`, { kind: 'TIMES', inAt: '09:00', outAt: '08:00' })).statusCode).toBe(400);
    expect((await api(accountant, 'PUT', `/staff-time/days/${w.admin.staffId}/${DAY}`, { kind: 'CLEAR' })).statusCode).toBe(403);
  });

  it('bosmaxona partiyasi: raqam berish, rasmlar, ketma-ket biriktirish, ta\'minotchi fayli', async () => {
    const ids = [w.teacher.staffId, w.homeroom.staffId, w.duty.staffId];
    const reserved = await api(w.director, 'POST', '/staff-time/reservations', { staffIds: ids });
    expect(reserved.statusCode).toBe(200);
    expect(reserved.json().created).toBe(3);
    expect((await api(w.director, 'POST', '/staff-time/reservations', { staffIds: ids })).json().created).toBe(0);
    const items: Array<{ id: string; staffId: string; number: string; hasPhoto: boolean }> = reserved.json().items;
    expect(items.every((i) => /^[1-9]\d{9}$/.test(i.number) && !i.hasPhoto)).toBe(true);
    const byStaff = new Map(items.map((i) => [i.staffId, i]));

    await t.prisma.schoolStaff.update({ where: { id: w.teacher.staffId }, data: { photo: 'data:image/jpeg;base64,AAAA' } });
    expect((await api(w.director, 'GET', '/staff-time/reservations/photos')).json().items).toEqual([
      { number: byStaff.get(w.teacher.staffId)!.number, photo: 'data:image/jpeg;base64,AAAA' },
    ]);

    // Ketma-ket biriktirish: chop etilgan karta raqami saqlanadi, navbatdan chiqadi.
    const bound = await api(w.director, 'POST', `/staff-time/reservations/${byStaff.get(w.teacher.staffId)!.id}/bind`, { uid: UID_T });
    expect(bound.statusCode).toBe(201);
    expect(bound.json()).toMatchObject({ staffId: w.teacher.staffId, number: byStaff.get(w.teacher.staffId)!.number, status: 'ACTIVE' });
    // Oddiy biriktirish ham ajratilgan raqamni oladi (qo'ldagi karta — o'sha chop etilgan karta).
    const direct = (await api(w.admin, 'POST', '/staff-time/cards', { staffId: w.homeroom.staffId, uid: UID_H })).json();
    expect(direct.number).toBe(byStaff.get(w.homeroom.staffId)!.number);

    const imported = (
      await api(w.director, 'POST', '/staff-time/import', {
        rows: [
          { number: byStaff.get(w.duty.staffId)!.number, uid: '04:aa:bb:cc:dd:ee:09' },
          { number: '1234567890', uid: '04:aa:bb:cc:dd:ee:10' },
          { number: byStaff.get(w.teacher.staffId)!.number, uid: 'zz' },
        ],
      })
    ).json();
    expect(imported).toEqual({
      bound: 1,
      results: [
        { number: byStaff.get(w.duty.staffId)!.number, ok: true, code: null },
        { number: '1234567890', ok: false, code: 'RESERVATION_NOT_FOUND' },
        { number: byStaff.get(w.teacher.staffId)!.number, ok: false, code: 'INVALID_UID' },
      ],
    });
    expect((await api(w.director, 'GET', '/staff-time/reservations')).json().items).toEqual([]);
    expect(await t.prisma.schoolStaffCard.count({ where: { status: 'ACTIVE' } })).toBe(3);
    expect(await t.prisma.schoolAuditLog.count({ where: { action: 'staffCard.reserve' } })).toBe(1);

    expect((await api(accountant, 'GET', '/staff-time/reservations')).statusCode).toBe(403);
    expect((await api(w.teacher, 'POST', '/staff-time/reservations', { staffIds: ids })).statusCode).toBe(403);
  });

  it('bosmaxona navbati: faolsizlantirilgan xodim chiqadi, bo\'sh rasm — «rasm yo\'q»', async () => {
    await t.prisma.schoolStaff.update({ where: { id: w.duty.staffId }, data: { photo: '' } });
    const ids = [w.teacher.staffId, w.duty.staffId];
    const items: Array<{ staffId: string; hasPhoto: boolean }> = (await api(w.director, 'POST', '/staff-time/reservations', { staffIds: ids })).json().items;
    expect(items.find((i) => i.staffId === w.duty.staffId)?.hasPhoto).toBe(false);
    expect((await api(w.director, 'GET', '/staff-time/reservations/photos')).json().items).toEqual([]);

    expect((await api(w.director, 'PATCH', `/staff/${w.teacher.staffId}/active`, { active: false })).statusCode).toBe(200);

    expect((await api(w.director, 'GET', '/staff-time/reservations')).json().items.map((i: { staffId: string }) => i.staffId)).toEqual([w.duty.staffId]);
    expect(await t.prisma.schoolStaffCardReservation.count({ where: { staffId: w.teacher.staffId } })).toBe(0);
  });

  it('sozlama: kelish oralig\'i; bloklangan karta va faolsizlantirilgan xodim — BLOCKED', async () => {
    await t.prisma.school.update({ where: { id: w.schoolId }, data: { staffArrivalLeadMinutes: 30 } });
    // Eski panel oynasi maydonsiz saqlasa — sozlama o'zgarmaydi.
    const info = (await api(w.director, 'GET', '/info')).json().school;
    const profile = { name: info.name, shortName: info.shortName, city: info.city || 'Toshkent', address: info.address, phone: info.phone, academicYear: info.academicYear, lateAfterMinutes: info.lateAfterMinutes };
    expect((await api(w.director, 'PUT', '/info', profile)).statusCode).toBe(200);
    expect((await t.prisma.school.findUniqueOrThrow({ where: { id: w.schoolId } })).staffArrivalLeadMinutes).toBe(30);
    const card = (await api(w.director, 'POST', '/staff-time/cards', { staffId: w.teacher.staffId, uid: UID_T })).json();
    setNow(t, at(DAY, '07:40'));
    expect((await tap(UID_T)).json()).toMatchObject({ result: 'IN', status: 'LATE', lateMinutes: 10 });

    await api(w.director, 'POST', `/staff-time/cards/${card.id}/block`, { reason: 'LOST' });
    setNow(t, at(DAY, '12:00'));
    expect((await tap(UID_T)).json()).toMatchObject({ result: 'BLOCKED' });

    const director = await sessionFor(t, w.director.staffId);
    expect((await api(director, 'POST', `/staff-time/cards/${card.id}/unblock`)).json()).toMatchObject({ status: 'ACTIVE' });
    await t.prisma.schoolStaff.update({ where: { id: w.teacher.staffId }, data: { active: false } });
    setNow(t, at(DAY, '12:05'));
    expect((await tap(UID_T)).json()).toMatchObject({ result: 'BLOCKED' });
  });
});
