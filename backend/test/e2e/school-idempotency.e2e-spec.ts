// TZ P10: xodim yozish so'rovlarining Idempotency-Key ombori — qayta yuborilgan amal bir marta bajariladi.

import { IDEMPOTENCY_TTL_MS, IN_PROGRESS_STALE_MS, SchoolIdempotencyService } from '../../src/school/common/idempotency/school-idempotency.service';
import { resetDb } from './db';
import { createSchool, createStaff, login, LoggedIn } from './school-fixtures';
import { createTestApp, TestApp } from './test-app';

describe('School Idempotency-Key (P10)', () => {
  let t: TestApp;
  let schoolId: string;
  let director: LoggedIn;

  const call = (s: LoggedIn, method: 'GET' | 'POST', url: string, key?: string, payload?: object) =>
    t.app.inject({
      method,
      url: `/api/school${url}`,
      headers: { authorization: `Bearer ${s.token}`, ...(key && { 'idempotency-key': key }) },
      ...(payload && { payload }),
    });
  const holidays = () => t.prisma.schoolHoliday.count({ where: { schoolId } });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    schoolId = (await createSchool(t.prisma)).school.id;
    director = await login(t.app, 'direktor');
  });

  afterAll(() => t.close());

  it('bir xil kalit va tana — amal bir marta, qayta so\'rovga o\'sha javob', async () => {
    const body = { date: '2026-12-31', name: 'Yangi yil' };
    const first = await call(director, 'POST', '/holidays', 'k-holiday-0001', body);
    const again = await call(director, 'POST', '/holidays', 'k-holiday-0001', { name: 'Yangi yil', date: '2026-12-31' });

    expect(first.statusCode).toBe(201);
    expect(again.statusCode).toBe(201);
    expect(again.json()).toEqual(first.json());
    expect(await holidays()).toBe(1);
    // Saqlangan javob shifrlangan, so'rov izi — kalitli HMAC (ochiq tana emas).
    const row = await t.prisma.schoolIdempotencyKey.findFirstOrThrow();
    expect(row.response).toEqual(expect.stringMatching(/^v1\./));
    expect(JSON.stringify(row)).not.toContain('Yangi yil');
  });

  it('jarayon uzilib «bajarilmoqda» qolgan kalit 2 daqiqadan keyin qayta egallanadi', async () => {
    const staff = await t.prisma.schoolStaff.findFirstOrThrow({ where: { username: 'direktor' } });
    await t.prisma.schoolIdempotencyKey.create({
      data: { staffId: staff.id, key: 'k-stale-000009', method: 'POST', path: '/api/school/holidays', requestHash: 'x', createdAt: new Date(Date.now() - IN_PROGRESS_STALE_MS - 1_000) },
    });

    expect((await call(director, 'POST', '/holidays', 'k-stale-000009', { date: '2026-12-31', name: 'Yangi yil' })).statusCode).toBe(201);
    expect(await holidays()).toBe(1);
  });

  it('kirish va 2FA yo\'llari ombordan tashqarida: sir qayta yuborilganda saqlangan javob emas', async () => {
    const setup = (k: string) =>
      t.app.inject({ method: 'POST', url: '/api/school/auth/2fa/setup', headers: { authorization: `Bearer ${director.token}`, 'idempotency-key': k } });
    const first = (await setup('k-2fa-0000010')).json();
    const second = (await setup('k-2fa-0000010')).json();

    expect(second.secret).not.toBe(first.secret);
    expect(await t.prisma.schoolIdempotencyKey.count()).toBe(0);
  });

  it('o\'sha kalit boshqa tana bilan — 422, amal bajarilmaydi', async () => {
    await call(director, 'POST', '/holidays', 'k-holiday-0002', { date: '2026-12-31', name: 'Yangi yil' });

    const reused = await call(director, 'POST', '/holidays', 'k-holiday-0002', { date: '2027-01-01', name: 'Boshqa' });

    expect(reused.statusCode).toBe(422);
    expect(reused.json()).toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
    expect(await holidays()).toBe(1);
  });

  it('qat\'iy xato (400) saqlanadi va qaytadi; vaqtinchalik (403) saqlanmaydi', async () => {
    const bad = await call(director, 'POST', '/holidays', 'k-invalid-0003', { date: 'ertaga', name: '' });
    const badAgain = await call(director, 'POST', '/holidays', 'k-invalid-0003', { date: 'ertaga', name: '' });
    expect(bad.statusCode).toBe(400);
    expect(badAgain.statusCode).toBe(400);
    expect(badAgain.json()).toEqual(bad.json());

    const duty = await login(t.app, (await createStaff(t.prisma, schoolId, 'DUTY', 'navbatchi')).username!);
    expect((await call(duty, 'POST', '/holidays', 'k-denied-0004', { date: '2026-12-31', name: 'X' })).statusCode).toBe(403);
    expect(await t.prisma.schoolIdempotencyKey.findMany({ select: { key: true, statusCode: true } })).toEqual([{ key: 'k-invalid-0003', statusCode: 400 }]);
  });

  it('kalit xodim bo\'yicha: boshqa xodimning shu kaliti — alohida so\'rov', async () => {
    const admin = await login(t.app, (await createStaff(t.prisma, schoolId, 'ADMIN', 'admin1')).username!);
    await call(director, 'POST', '/holidays', 'k-shared-00005', { date: '2026-12-31', name: 'Yangi yil' });

    const other = await call(admin, 'POST', '/holidays', 'k-shared-00005', { date: '2027-03-21', name: 'Navro\'z' });

    expect(other.statusCode).toBe(201);
    expect(await holidays()).toBe(2);
  });

  it('o\'qish so\'rovi va sarlavhasiz yozish o\'zgarishsiz; noto\'g\'ri kalit — 400', async () => {
    expect((await call(director, 'GET', '/info', 'k-read-000006')).statusCode).toBe(200);
    expect((await call(director, 'POST', '/holidays', undefined, { date: '2026-12-31', name: 'Yangi yil' })).statusCode).toBe(201);
    expect((await call(director, 'POST', '/holidays', 'yomon kalit!', { date: '2027-01-01', name: 'X' })).json()).toMatchObject({ code: 'VALIDATION' });
    expect(await t.prisma.schoolIdempotencyKey.count()).toBe(0);
  });

  it('48 soatdan eski kalit — qayta bajariladi; tungi tozalash eski kalitlarni o\'chiradi', async () => {
    const body = { date: '2026-12-31', name: 'Yangi yil' };
    await call(director, 'POST', '/holidays', 'k-expire-00007', body);
    const old = new Date(Date.now() - IDEMPOTENCY_TTL_MS - 60_000);
    await t.prisma.schoolIdempotencyKey.updateMany({ data: { createdAt: old } });

    // Eskirgan kalit — handler qayta ishlaydi: o'sha sana allaqachon bor — 409 (saqlangan 201 emas).
    expect((await call(director, 'POST', '/holidays', 'k-expire-00007', body)).statusCode).toBe(409);
    await t.prisma.schoolIdempotencyKey.updateMany({ data: { createdAt: old } });
    expect(await t.app.get(SchoolIdempotencyService).purgeExpired()).toBe(1);
    expect(await t.prisma.schoolIdempotencyKey.count()).toBe(0);
  });

  it('parallel ikki so\'rov — bittasi bajariladi, ikkinchisi kutadi (409) yoki o\'sha natijani oladi', async () => {
    const body = { date: '2026-12-31', name: 'Yangi yil' };
    const results = await Promise.all([1, 2].map(() => call(director, 'POST', '/holidays', 'k-race-000008', body)));

    expect(results.map((r) => r.statusCode).every((code) => code === 201 || code === 409)).toBe(true);
    expect(results.some((r) => r.statusCode === 201)).toBe(true);
    expect(await holidays()).toBe(1);
  });
});
