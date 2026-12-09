// TZ U35 (P30): «Sababli» ariza — ota-ona yuboradi, sinf rahbari tasdiqlaydi / rad etadi; «kelmadi» to'xtaydi;
// tasdiq qamragan o'quv kunlari davomatda EXCUSED. AT-U35: 1-dars 08:30, ota-ona 07:40 da «Kasallik» (1 kun), sinf
// rahbari 07:52 da tasdiqlaydi → EXCUSED, tarixda «Sinf rahbari tasdiqladi 07:52», ro'yxatda «Sababli», 09:10 da
// «kelmadi» ketmaydi.

import { addDays } from '../../src/common/time/tashkent';
import { AbsenceNoticeExcusedCron } from '../../src/school/attendance/absence-notice-excused';
import { AbsenceNoticesService } from '../../src/school/attendance/absence-notices.service';
import { AttendanceAbsenceCron } from '../../src/school/attendance/attendance-absence.cron';
import { resetDb } from './db';
import { addStudent, at, consumerCall, DAY, mobileSessionFor, seedWorld, Session, setNow, staffCall, World } from './school-attendance-fixtures';
import { createTestApp, TestApp } from './test-app';

const NOTICES = '/parent/school/absence-notices';

describe('School attendance — «Sababli» ariza (P30, TZ U35)', () => {
  let t: TestApp;
  let w: World;
  let phone: Session;
  /** 7-A, ota-onasi ilovada yo'q, arizasiz — cron unga «kelmadi» yozishini ko'rsatadi. */
  let aziz: string;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    t.fcm.reset();
    w = await seedWorld(t);
    // AT-U35: 1-dars 08:30 — «kelmadi» 08:30 + 10 + 30 = 09:10 da.
    await t.prisma.schoolShift.update({ where: { id: w.shiftId }, data: { start: '08:30' } });
    aziz = (await addStudent(t, w.schoolId, w.classA, 'Qodirov', 'Aziz')).id;
    phone = await mobileSessionFor(t, w.homeroom.staffId);
    setNow(t, at(DAY, '07:40'));
  });

  afterAll(() => t.close());

  const submit = (payload: object) => consumerCall(t, w.parent.token, 'POST', NOTICES, payload);
  const record = (studentId: string, date = DAY) => t.prisma.schoolAttendance.findUnique({ where: { studentId_date: { studentId, date } } });
  /** Sinf davomat olyapti (Malika keldi) — «kelmadi» cron'i faqat shunday sinflarga yozadi. */
  const malikaArrives = () => staffCall(t, w.homeroom, 'POST', '/mark', { studentId: w.malika, status: 'PRESENT' });
  const sweepAt = (hhmm: string, day = DAY) => t.app.get(AttendanceAbsenceCron).sweep(at(day, hhmm));

  it('AT-U35: 07:40 «Kasallik» → 07:52 tasdiq → EXCUSED, tarix, ro\'yxatda «Sababli», 09:10 da «kelmadi» yo\'q', async () => {
    const created = await submit({ studentId: w.vali, fromDate: DAY, reason: 'ILLNESS', note: 'Isitmasi bor, shifokorga boramiz' });
    expect(created.statusCode).toBe(201);
    const notice = created.json();
    expect(notice).toMatchObject({ status: 'PENDING', fromDate: DAY, toDate: DAY, reason: 'ILLNESS', requestedByMe: true, note: 'Isitmasi bor, shifokorga boramiz' });
    expect(notice.history).toEqual([{ kind: 'SUBMITTED', at: at(DAY, '07:40').toISOString(), by: 'PARENT' }]);
    // Sinf rahbariga darhol (NOW).
    const queued = await t.prisma.schoolStaffPushQueue.findMany({ where: { staffId: w.homeroom.staffId } });
    expect(queued).toEqual([expect.objectContaining({ kind: 'ABSENCE_NOTICE', urgency: 'NOW', dedupeKey: `ABSENCE_NOTICE:${notice.id}` })]);

    setNow(t, at(DAY, '07:52'));
    const decided = await staffCall(t, phone, 'POST', `/absence-notices/${notice.id}/decision`, { approve: true });
    expect(decided.statusCode).toBe(200);
    expect(decided.json()).toMatchObject({ status: 'CONFIRMED', decidedByName: expect.any(String), note: 'Isitmasi bor, shifokorga boramiz' });
    expect(await record(w.vali)).toMatchObject({ status: 'EXCUSED', source: 'SYSTEM' });
    // Kutilayotgan xodim pushi olib tashlandi; ota-onaga qaror.
    expect(await t.prisma.schoolStaffPushQueue.count({ where: { staffId: w.homeroom.staffId } })).toBe(0);
    expect(t.fcm.pushesTo(w.parent.userId)).toEqual([
      expect.objectContaining({ title: 'Sababli deb tasdiqlandi', data: expect.objectContaining({ type: 'school_absence_notice', status: 'CONFIRMED' }) }),
    ]);

    const history = (await consumerCall(t, w.parent.token, 'GET', `${NOTICES}?studentId=${w.vali}`)).json()[0].history;
    expect(history).toEqual([
      { kind: 'SUBMITTED', at: at(DAY, '07:40').toISOString(), by: 'PARENT' },
      { kind: 'CONFIRMED', at: at(DAY, '07:52').toISOString(), by: 'HOMEROOM' },
    ]);
    const board = (await staffCall(t, phone, 'GET', `/classes/${w.classA}/today`)).json();
    expect(board.rows.find((r: { studentId: string }) => r.studentId === w.vali).record).toMatchObject({ status: 'EXCUSED' });

    await malikaArrives();
    expect(await sweepAt('09:10')).toMatchObject({ marked: 1 });
    expect(await record(aziz)).toMatchObject({ status: 'ABSENT', source: 'SYSTEM' });
    expect(await record(w.vali)).toMatchObject({ status: 'EXCUSED' });
    expect(t.fcm.pushesTo(w.parent.userId)).toHaveLength(1);
  });

  it('kutilayotgan ariza ham «kelmadi» ni to\'xtatadi; rad etilgandan keyin — yo\'q', async () => {
    const notice = (await submit({ studentId: w.vali, fromDate: DAY, reason: 'FAMILY' })).json();
    await malikaArrives();
    expect(await sweepAt('09:10')).toMatchObject({ marked: 1 });
    expect(await record(w.vali)).toBeNull();
    expect(await t.prisma.schoolParentNotice.count({ where: { studentId: w.vali } })).toBe(0);

    setNow(t, at(DAY, '09:15'));
    expect((await staffCall(t, phone, 'POST', `/absence-notices/${notice.id}/decision`, { approve: false })).json()).toMatchObject({
      code: 'VALIDATION',
      message: 'rejectReason: errors.form.required',
    });
    const rejected = await staffCall(t, phone, 'POST', `/absence-notices/${notice.id}/decision`, { approve: false, rejectReason: 'Bugun nazorat ishi, keling' });
    expect(rejected.json()).toMatchObject({ status: 'REJECTED', rejectReason: 'Bugun nazorat ishi, keling' });
    expect(await record(w.vali)).toBeNull();
    const mine = (await consumerCall(t, w.parent.token, 'GET', NOTICES)).json()[0];
    expect(mine).toMatchObject({ status: 'REJECTED', rejectReason: 'Bugun nazorat ishi, keling' });
    expect(mine.history.at(-1)).toEqual({ kind: 'REJECTED', at: at(DAY, '09:15').toISOString(), by: 'HOMEROOM' });
    expect(t.fcm.pushesTo(w.parent.userId)).toEqual([expect.objectContaining({ title: 'Sababli ariza rad etildi' })]);
    // Qayta qaror — 409; rad etilgan ariza «kelmadi» ni endi to'xtatmaydi.
    expect((await staffCall(t, phone, 'POST', `/absence-notices/${notice.id}/decision`, { approve: true })).statusCode).toBe(409);
    expect(await sweepAt('09:20')).toMatchObject({ marked: 1 });
    expect(await record(w.vali)).toMatchObject({ status: 'ABSENT' });
  });

  it('kech kelgan ariza: cron yozgan ABSENT tasdiqda EXCUSED bo\'ladi (tuzatish tarixi bilan)', async () => {
    await malikaArrives();
    await sweepAt('09:10');
    expect(await record(w.vali)).toMatchObject({ status: 'ABSENT' });
    setNow(t, at(DAY, '10:00'));
    const notice = (await submit({ studentId: w.vali, fromDate: DAY, reason: 'ILLNESS' })).json();
    // Direktor davomatga tegmaydi (rolida `attendance.correct` yo'q) — admin hal qiladi.
    expect((await staffCall(t, w.director, 'POST', `/absence-notices/${notice.id}/decision`, { approve: true })).statusCode).toBe(403);
    await staffCall(t, w.admin, 'POST', `/absence-notices/${notice.id}/decision`, { approve: true });
    const row = await record(w.vali);
    expect(row).toMatchObject({ status: 'EXCUSED' });
    const corrections = await t.prisma.schoolAttendanceCorrection.findMany({ where: { attendanceId: row!.id } });
    expect(corrections).toEqual([expect.objectContaining({ from: 'ABSENT', to: 'EXCUSED', byStaffId: w.admin.staffId, reason: '«Sababli» ariza tasdiqlandi' })]);
    // Admin qaror qildi — ota-ona tarixida «Maktab».
    const mine = (await consumerCall(t, w.parent.token, 'GET', NOTICES)).json()[0];
    expect(mine.history.at(-1)).toMatchObject({ kind: 'CONFIRMED', by: 'SCHOOL' });
  });

  it('bir necha kun: ertangi kun o\'sha kuni cron bilan EXCUSED (idempotent); P29 uchun `covering`', async () => {
    const tomorrow = addDays(DAY, 1);
    const notice = (await submit({ studentId: w.vali, fromDate: DAY, toDate: addDays(DAY, 2), reason: 'ILLNESS' })).json();
    await staffCall(t, phone, 'POST', `/absence-notices/${notice.id}/decision`, { approve: true });
    expect(await record(w.vali)).toMatchObject({ status: 'EXCUSED' });
    expect(await record(w.vali, tomorrow)).toBeNull();

    const cron = t.app.get(AbsenceNoticeExcusedCron);
    expect(await cron.sweep(at(tomorrow, '00:05'))).toBe(1);
    expect(await cron.sweep(at(tomorrow, '00:10'))).toBe(0);
    expect(await record(w.vali, tomorrow)).toMatchObject({ status: 'EXCUSED', source: 'SYSTEM' });

    const service = t.app.get(AbsenceNoticesService);
    expect(await service.covering(w.schoolId, tomorrow, [w.vali, w.malika])).toEqual([
      expect.objectContaining({ id: notice.id, studentId: w.vali, status: 'CONFIRMED' }),
    ]);
    expect(await service.covering(w.schoolId, addDays(DAY, 3))).toEqual([]);
  });

  it('sanalar: 3 o\'quv kuni orqaga … 7 oldinga, o\'quv kuni; ustma-ust faol ariza — 409; begona farzand — 404', async () => {
    // DAY — seshanba; smena dushanba–shanba: 3-orqadagi o'quv kuni — 16-oktabr (juma), 7-oldindagi — 28-oktabr.
    const cases: Array<[object, string]> = [
      [{ fromDate: '2026-10-15' }, 'fromDate: errors.absence.outOfRange'],
      [{ fromDate: DAY, toDate: '2026-10-29' }, 'toDate: errors.absence.outOfRange'],
      [{ fromDate: '2026-10-25' }, 'fromDate: errors.absence.notSchoolDay'],
      [{ fromDate: DAY, toDate: '2026-10-19' }, 'toDate: errors.form.endBeforeStart'],
    ];
    for (const [dates, message] of cases) {
      const res = await submit({ studentId: w.vali, reason: 'OTHER', ...dates });
      expect({ status: res.statusCode, message: res.json().message }).toEqual({ status: 400, message });
    }
    expect((await submit({ studentId: w.vali, reason: 'OTHER', fromDate: '2026-10-16', toDate: '2026-10-28' })).statusCode).toBe(201);
    const overlap = await submit({ studentId: w.vali, reason: 'OTHER', fromDate: DAY });
    expect(overlap.statusCode).toBe(409);
    expect(overlap.json()).toMatchObject({ message: 'OVERLAP', noticeId: expect.any(String) });
    expect((await submit({ studentId: w.bek, reason: 'OTHER', fromDate: DAY })).statusCode).toBe(404);
    expect((await submit({ studentId: w.vali, reason: 'SICK', fromDate: DAY })).statusCode).toBe(400);
    expect((await submit({ studentId: w.vali, reason: 'OTHER', fromDate: DAY, note: 'x'.repeat(301) })).statusCode).toBe(400);
  });

  it('izohni xodimlardan faqat sinf rahbari ko\'radi; direktor, fan o\'qituvchisi va navbatchiga yopiq; jurnalda izoh yo\'q', async () => {
    const notice = (await submit({ studentId: w.vali, fromDate: DAY, reason: 'ILLNESS', note: 'Maxfiy izoh' })).json();
    const forHomeroom = (await staffCall(t, phone, 'GET', '/absence-notices')).json();
    expect(forHomeroom).toEqual([expect.objectContaining({ id: notice.id, note: 'Maxfiy izoh', guardianName: 'Aliyeva Nodira', className: '7-A' })]);
    const forAdmin = (await staffCall(t, w.admin, 'GET', '/absence-notices?status=PENDING')).json();
    expect(forAdmin).toEqual([expect.objectContaining({ id: notice.id, note: null })]);
    expect((await staffCall(t, w.director, 'GET', '/absence-notices')).statusCode).toBe(403);
    expect((await staffCall(t, w.teacher, 'GET', '/absence-notices')).statusCode).toBe(403);
    expect((await staffCall(t, w.duty, 'GET', '/absence-notices')).statusCode).toBe(403);
    const audit = await t.prisma.schoolAuditLog.findMany({ where: { entityId: notice.id } });
    expect(audit).toEqual([expect.objectContaining({ action: 'absenceNotice.create', actorId: null, actorName: 'Aliyeva Nodira' })]);
    expect(JSON.stringify(audit)).not.toContain('Maxfiy');
  });

  it('«ma\'lumotnoma ko\'rildi»: tarixga yoziladi, qayta bosish o\'zgartirmaydi; rad etilganga — 409', async () => {
    const notice = (await submit({ studentId: w.vali, fromDate: DAY, reason: 'ILLNESS' })).json();
    await staffCall(t, phone, 'POST', `/absence-notices/${notice.id}/decision`, { approve: true });
    const next = addDays(DAY, 1);
    setNow(t, at(next, '08:10'));
    const seen = await staffCall(t, phone, 'POST', `/absence-notices/${notice.id}/certificate`);
    expect(seen.statusCode).toBe(200);
    expect(seen.json()).toMatchObject({ certificateSeenAt: at(next, '08:10').toISOString(), certificateSeenByName: expect.any(String) });
    setNow(t, at(next, '09:00'));
    expect((await staffCall(t, phone, 'POST', `/absence-notices/${notice.id}/certificate`)).json().certificateSeenAt).toBe(at(next, '08:10').toISOString());
    const mine = (await consumerCall(t, w.parent.token, 'GET', NOTICES)).json()[0];
    expect(mine.history.map((h: { kind: string }) => h.kind)).toEqual(['SUBMITTED', 'CONFIRMED', 'CERTIFICATE_SEEN']);

    const other = (await submit({ studentId: w.vali, fromDate: addDays(DAY, 2), reason: 'FAMILY' })).json();
    await staffCall(t, phone, 'POST', `/absence-notices/${other.id}/decision`, { approve: false, rejectReason: 'Hujjat kerak' });
    expect((await staffCall(t, phone, 'POST', `/absence-notices/${other.id}/certificate`)).statusCode).toBe(409);
  });
});
