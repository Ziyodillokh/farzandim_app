// «Parvoz Ustoz» — davomat ziddiyatlari, xodim pushlari va eskalatsiya (TZ P21b: U31, U32, U42):
// - «Sababli» (EXCUSED) yoki xodim «Kelmadi» qo'ygan o'quvchi kartani tegizdi → ziddiyat + sinf rahbariga NOW push;
// - dars vaqtida maktabdan chiqib ketdi → ziddiyat + NEXT_BREAK push; qaytsa — ziddiyat yopiladi, kutayotgan push bekor;
// - ziddiyat 1–2 bosishda hal qilinadi (tasdiqlash yoki holatni o'zgartirish — tuzatish va sabab bilan);
// - erta ketish so'rovi → sinf rahbariga push: olib ketishgacha ≤ 45 daqiqa — NOW, aks holda NEXT_BREAK; kutilayotgan
//   so'rov 45 daqiqa qolganda bir marta NOW ga ko'tariladi (cron).

import { AttendanceArrivalService } from '../../src/school/attendance/attendance-arrival.service';
import { AttendanceEscalationCron } from '../../src/school/attendance/attendance-escalation.cron';
import { AttendanceMovementService } from '../../src/school/attendance/attendance-movement.service';
import { StaffPushQueueService } from '../../src/school/staff-notify/staff-push-queue.service';
import { resetDb } from './db';
import { at, consumerCall, DAY, mobileSessionFor, seedWorld, Session, setNow, staffCall, World } from './school-attendance-fixtures';
import { Device, newDevice, signedReq } from './school-mobile-fixtures';
import { createTestApp, TestApp } from './test-app';

describe('School attendance — ziddiyatlar, pushlar, eskalatsiya (P21b)', () => {
  let t: TestApp;
  let w: World;
  let phone: Session;
  let device: Device;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    t.fcm.reset();
    w = await seedWorld(t);
    setNow(t, at(DAY, '08:05'));
    device = newDevice();
    phone = await mobileSessionFor(t, w.homeroom.staffId, { devicePublicKey: device.publicKey });
  });

  afterAll(() => t.close());

  const queue = () =>
    t.prisma.schoolStaffPushQueue.findMany({ where: { staffId: w.homeroom.staffId }, orderBy: { createdAt: 'asc' } });
  const record = (studentId: string) => t.prisma.schoolAttendance.findUnique({ where: { studentId_date: { studentId, date: DAY } } });

  async function cardArrival(studentId: string, hhmm = '08:05') {
    const shift = await t.prisma.schoolShift.findUniqueOrThrow({ where: { id: w.shiftId } });
    await t.app.get(AttendanceArrivalService).arrive({
      schoolId: w.schoolId,
      studentId,
      classId: w.classA,
      shiftStart: shift.start,
      lateAfterMinutes: 10,
      source: 'CARD',
      byStaffId: w.director.staffId,
      now: at(DAY, hhmm),
    });
  }

  async function move(studentId: string, direction: 'OUT' | 'IN', hhmm: string, duringShift = true) {
    const rec = await record(studentId);
    return t.app.get(AttendanceMovementService).move(
      { schoolId: w.schoolId, studentId, classId: w.classA, source: 'CARD', now: at(DAY, hhmm), duringShift, studentName: 'Aliyev Vali', className: '7-A' },
      rec!.id,
      direction,
    );
  }

  describe('karta tegishi ziddiyatlari (U31)', () => {
    it('«Sababli» o\'quvchi keldi: holat saqlanadi, ziddiyat ochiladi, sinf rahbariga NOW push; hal qilish — «Kechikdi»', async () => {
      await staffCall(t, w.homeroom, 'POST', '/mark', { studentId: w.malika, status: 'EXCUSED' });
      await cardArrival(w.malika, '08:20');
      expect(await record(w.malika)).toMatchObject({ status: 'EXCUSED', inAt: '08:20' });

      const list = (await staffCall(t, phone, 'GET', '/conflicts')).json();
      expect(list).toEqual([
        expect.objectContaining({ kind: 'EXCUSED_ARRIVAL', studentId: w.malika, studentName: 'Karimova Malika', className: '7-A', time: '08:20', status: 'OPEN' }),
      ]);
      expect(list[0].record).toMatchObject({ status: 'EXCUSED', inAt: '08:20' });
      expect(await queue()).toEqual([
        expect.objectContaining({ kind: 'ATTENDANCE_CONFLICT', urgency: 'NOW', classId: w.classA, status: 'PENDING', data: { conflictId: list[0].id } }),
      ]);

      const resolved = await staffCall(t, phone, 'POST', `/conflicts/${list[0].id}/resolve`, { status: 'LATE' });
      expect(resolved.statusCode).toBe(200);
      expect(resolved.json()).toMatchObject({ status: 'RESOLVED', resolution: 'CHANGED', resolvedByStaffId: w.homeroom.staffId });
      const rec = (await staffCall(t, phone, 'GET', `/classes/${w.classA}/today`)).json().rows.find((r: { studentId: string }) => r.studentId === w.malika).record;
      expect(rec.status).toBe('LATE');
      expect(rec.corrections.at(-1)).toMatchObject({ from: 'EXCUSED', to: 'LATE', reason: expect.stringContaining('08:20') });
      expect((await staffCall(t, phone, 'GET', '/conflicts')).json()).toEqual([]);
      // Hal qilingan ziddiyatning hali yuborilmagan pushi navbatdan olib tashlanadi.
      expect(await queue()).toEqual([]);

      const again = await staffCall(t, phone, 'POST', `/conflicts/${list[0].id}/resolve`, {});
      expect(again.json()).toMatchObject({ code: 'CONFLICT', message: 'RESOLVED' });
    });

    it('xodim «Kelmadi» qo\'ygan o\'quvchi keldi: kirish yoziladi + ziddiyat; tasdiqlash — yozuv o\'zgarmaydi', async () => {
      await staffCall(t, w.homeroom, 'POST', '/mark', { studentId: w.malika, status: 'ABSENT' });
      await cardArrival(w.malika, '08:30');
      expect(await record(w.malika)).toMatchObject({ status: 'LATE', inAt: '08:30' });
      const [conflict] = (await staffCall(t, phone, 'GET', '/conflicts')).json();
      expect(conflict).toMatchObject({ kind: 'ABSENT_ARRIVAL', time: '08:30' });

      const ok = await staffCall(t, phone, 'POST', `/conflicts/${conflict.id}/resolve`, {});
      expect(ok.json()).toMatchObject({ status: 'RESOLVED', resolution: 'CONFIRMED' });
      expect(await record(w.malika)).toMatchObject({ status: 'LATE' });
    });

    it('tizim «kelmadi»si (cron) yoki yozuvsiz kirish — oddiy kechikish, ziddiyat yo\'q', async () => {
      await t.prisma.schoolAttendance.create({ data: { schoolId: w.schoolId, date: DAY, studentId: w.malika, classId: w.classA, status: 'ABSENT', source: 'SYSTEM' } });
      await cardArrival(w.malika, '08:40');
      await cardArrival(w.vali);
      expect(await t.prisma.schoolAttendanceConflict.count()).toBe(0);
      expect(await queue()).toEqual([]);
    });

    it('sinf rahbari yo\'q sinf — ziddiyat ochiladi (panel uchun), push yo\'q', async () => {
      await t.prisma.schoolClass.update({ where: { id: w.classA }, data: { homeroomStaffId: null } });
      await staffCall(t, w.admin, 'POST', '/mark', { studentId: w.malika, status: 'EXCUSED' });
      await cardArrival(w.malika);
      expect(await t.prisma.schoolAttendanceConflict.count()).toBe(1);
      expect(await t.prisma.schoolStaffPushQueue.count()).toBe(0);
    });
  });

  describe('dars vaqtida chiqib ketish (U31, STAFF_STEPPED_OUT)', () => {
    it('chiqdi → ziddiyat + NEXT_BREAK push; qaytdi → ziddiyat o\'zi yopiladi va kutayotgan push bekor', async () => {
      await cardArrival(w.vali);
      expect(await move(w.vali, 'OUT', '10:12')).toBe(true);
      const [conflict] = (await staffCall(t, phone, 'GET', '/conflicts')).json();
      expect(conflict).toMatchObject({ kind: 'STEPPED_OUT', studentId: w.vali, time: '10:12' });
      expect(await queue()).toEqual([expect.objectContaining({ kind: 'STEPPED_OUT', urgency: 'NEXT_BREAK', status: 'PENDING', data: { conflictId: conflict.id } })]);

      expect(await move(w.vali, 'IN', '10:25')).toBe(true);
      expect((await staffCall(t, phone, 'GET', '/conflicts')).json()).toEqual([]);
      expect(await t.prisma.schoolAttendanceConflict.findUniqueOrThrow({ where: { id: conflict.id } })).toMatchObject({
        status: 'RESOLVED',
        resolution: 'RETURNED',
        resolvedByStaffId: null,
      });
      expect(await queue()).toEqual([]);
    });

    it('qaytmadi — sinf rahbari «Erta ketdi» deb hal qiladi; dars tugagach chiqish — ziddiyat emas', async () => {
      await cardArrival(w.vali);
      await move(w.vali, 'OUT', '10:12');
      const [conflict] = (await staffCall(t, phone, 'GET', '/conflicts')).json();
      const res = await staffCall(t, phone, 'POST', `/conflicts/${conflict.id}/resolve`, { status: 'LEFT_EARLY', reason: 'Ota-onasi olib ketdi' });
      expect(res.json()).toMatchObject({ resolution: 'CHANGED' });
      expect(await record(w.vali)).toMatchObject({ status: 'LEFT_EARLY' });

      await cardArrival(w.malika);
      await move(w.malika, 'OUT', '14:10', false);
      expect(await t.prisma.schoolAttendanceConflict.count({ where: { studentId: w.malika } })).toBe(0);
    });
  });

  describe('ziddiyatlar: doira va ruxsat', () => {
    it('faqat o\'z sinfi; fan o\'qituvchisi va navbatchi — 403; panelda administrator butun maktabni ko\'radi (direktorda tuzatish ruxsati yo\'q)', async () => {
      await staffCall(t, w.homeroom, 'POST', '/mark', { studentId: w.malika, status: 'EXCUSED' });
      await cardArrival(w.malika);
      const [conflict] = (await staffCall(t, phone, 'GET', '/conflicts')).json();
      const teacherPhone = await mobileSessionFor(t, w.teacher.staffId);
      expect((await staffCall(t, teacherPhone, 'GET', '/conflicts')).statusCode).toBe(403);
      expect((await staffCall(t, w.duty, 'POST', `/conflicts/${conflict.id}/resolve`, {})).statusCode).toBe(403);
      expect((await staffCall(t, phone, 'GET', `/conflicts?classId=${w.classB}`)).statusCode).toBe(403);
      expect((await staffCall(t, w.admin, 'GET', '/conflicts')).json()).toHaveLength(1);
      expect((await staffCall(t, w.director, 'GET', '/conflicts')).statusCode).toBe(403);
      const bad = await staffCall(t, phone, 'POST', `/conflicts/${conflict.id}/resolve`, { status: 'GONE' });
      expect(bad.json()).toMatchObject({ code: 'VALIDATION' });

      // Boshqa maktab ziddiyati — mavjudligi oshkor qilinmaydi.
      const other = await seedWorld(t, 'boshqa-maktab');
      const foreign = await t.prisma.schoolAttendanceConflict.create({
        data: { schoolId: other.schoolId, studentId: other.malika, classId: other.classA, date: DAY, kind: 'STEPPED_OUT', at: at(DAY, '10:00'), time: '10:00' },
      });
      expect((await staffCall(t, w.admin, 'POST', `/conflicts/${foreign.id}/resolve`, {})).statusCode).toBe(404);
      expect((await staffCall(t, w.admin, 'GET', '/conflicts')).json().map((c: { id: string }) => c.id)).toEqual([conflict.id]);
    });
  });

  describe('erta ketish pushi va eskalatsiya (U32, U42)', () => {
    const request = (time: string) =>
      consumerCall(t, w.parent.token, 'POST', '/parent/school/early-exits', { studentId: w.vali, time, reason: 'Shifokor', pickupBy: 'Onasi' });
    const escalate = (hhmm: string) => t.app.get(AttendanceEscalationCron).escalate(at(DAY, hhmm));

    it('olib ketishgacha > 45 daqiqa — NEXT_BREAK; 45 daqiqa qolganda cron bir marta NOW ga ko\'taradi', async () => {
      const id = (await request('11:30')).json().id;
      expect(await queue()).toEqual([expect.objectContaining({ kind: 'EARLY_EXIT', urgency: 'NEXT_BREAK', classId: w.classA, data: { earlyExitId: id } })]);
      expect(await escalate('10:44')).toBe(0);
      expect(await escalate('10:45')).toBe(1);
      expect(await t.prisma.schoolEarlyExit.findUniqueOrThrow({ where: { id } })).toMatchObject({ escalatedAt: at(DAY, '10:45') });
      expect(await queue()).toEqual([expect.objectContaining({ kind: 'EARLY_EXIT', urgency: 'NOW', status: 'PENDING' })]);
      expect(await escalate('10:50')).toBe(0);
    });

    it('push allaqachon yuborilgan bo\'lsa — eskalatsiya yangi NOW push beradi', async () => {
      await request('11:30');
      await t.prisma.schoolStaffPushQueue.updateMany({ data: { status: 'SENT', sentAt: at(DAY, '08:50') } });
      expect(await escalate('10:46')).toBe(1);
      expect((await queue()).map((q) => [q.urgency, q.status])).toEqual([['NEXT_BREAK', 'SENT'], ['NOW', 'PENDING']]);
    });

    it('≤ 45 daqiqa oldin yaratilgan so\'rov — darhol NOW va eskalatsiya qilingan deb belgilanadi', async () => {
      setNow(t, at(DAY, '11:00'));
      const id = (await request('11:30')).json().id;
      expect(await queue()).toEqual([expect.objectContaining({ kind: 'EARLY_EXIT', urgency: 'NOW' })]);
      expect((await t.prisma.schoolEarlyExit.findUniqueOrThrow({ where: { id } })).escalatedAt).toEqual(at(DAY, '11:00'));
      expect(await escalate('11:01')).toBe(0);
    });

    it('hal qilingan yoki boshqa kunning so\'rovi ko\'tarilmaydi; sinf rahbari o\'zi yaratgan so\'rov — o\'ziga push yo\'q', async () => {
      const id = (await request('11:30')).json().id;
      const decided = await signedReq(t, phone, device, 'POST', `/api/school/attendance/early-exits/${id}/decision`, { approve: true });
      expect(decided.statusCode).toBe(200);
      await t.prisma.schoolEarlyExit.create({
        data: { schoolId: w.schoolId, studentId: w.malika, classId: w.classA, date: '2026-10-19', time: '11:30', reason: 'Kecha', pickupBy: 'Otasi' },
      });
      expect(await escalate('11:00')).toBe(0);

      await t.prisma.schoolStaffPushQueue.deleteMany();
      await staffCall(t, phone, 'POST', '/early-exits', { studentId: w.malika, time: '12:00', reason: 'Oilaviy', pickupBy: 'Otasi' });
      expect(await queue()).toEqual([]);
      // O'z so'rovi 45 daqiqa qolganda ham o'ziga eskalatsiya bo'lmaydi.
      expect(await escalate('11:20')).toBe(0);
      expect(await queue()).toEqual([]);
      await staffCall(t, w.admin, 'POST', '/early-exits', { studentId: w.malika, time: '13:00', reason: 'Oilaviy', pickupBy: 'Otasi' });
      expect(await queue()).toEqual([expect.objectContaining({ kind: 'EARLY_EXIT' })]);
    });

    it('qaror qilinganda kutayotgan erta ketish pushi navbatdan olib tashlanadi', async () => {
      const id = (await request('11:30')).json().id;
      await staffCall(t, w.admin, 'POST', `/early-exits/${id}/decision`, { approve: false });
      expect(await queue()).toEqual([]);
    });
  });

  describe('StaffPushQueueService.cancel', () => {
    it('faqat kutayotgan (PENDING / HELD) elementni o\'chiradi, yuborilgani va boshqa kalit qoladi; sonini qaytaradi', async () => {
      const q = t.app.get(StaffPushQueueService);
      const base = { schoolId: w.schoolId, staffId: w.homeroom.staffId, kind: 'STEPPED_OUT' as const, urgency: 'NEXT_BREAK' as const };
      await q.enqueue({ ...base, dedupeKey: 'K:pending' });
      await q.enqueue({ ...base, dedupeKey: 'K:held' });
      await q.enqueue({ ...base, dedupeKey: 'K:sent' });
      await q.enqueue({ ...base, dedupeKey: 'K:other' });
      await t.prisma.schoolStaffPushQueue.updateMany({ where: { dedupeKey: 'K:held' }, data: { status: 'HELD', holdReason: 'QUIET' } });
      await t.prisma.schoolStaffPushQueue.updateMany({ where: { dedupeKey: 'K:sent' }, data: { status: 'SENT', sentAt: new Date() } });

      for (const key of ['K:pending', 'K:held']) expect(await q.cancel({ staffId: w.homeroom.staffId, dedupeKey: key })).toBe(1);
      expect(await q.cancel({ staffId: w.homeroom.staffId, dedupeKey: 'K:sent' })).toBe(0);
      expect(await q.cancel({ staffId: w.teacher.staffId, dedupeKey: 'K:other' })).toBe(0);
      expect((await queue()).map((r) => r.dedupeKey).sort()).toEqual(['K:other', 'K:sent']);
    });
  });
});
