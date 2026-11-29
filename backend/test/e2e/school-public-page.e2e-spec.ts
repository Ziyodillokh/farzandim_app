// Karta QR'i: maktabning ochiq sahifasi — ID bir marta yaratiladi, sahifa saqlanadi,
// sessiyasiz ko'rinishda faqat ochiq maydonlar; navbatchi tahrirlay olmaydi.

import { resetDb } from './db';
import { createSchool, createStaff, login, LoggedIn } from './school-fixtures';
import { createTestApp, TestApp } from './test-app';

describe('School public page (card QR)', () => {
  let t: TestApp;
  let schoolId: string;
  let director: LoggedIn;

  const call = (s: LoggedIn, method: 'GET' | 'PUT', url: string, payload?: object) =>
    t.app.inject({
      method,
      url: `/api/school${url}`,
      headers: { authorization: `Bearer ${s.token}` },
      ...(payload && { payload }),
    });
  const anon = (publicId: string) => t.app.inject({ method: 'GET', url: `/api/school/public/page/${publicId}` });

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
    const created = await createSchool(t.prisma);
    schoolId = created.school.id;
    await t.prisma.school.update({
      where: { id: schoolId },
      data: { city: 'Toshkent', address: 'Chilonzor 5', phone: '+998 71 200 00 14', latitude: 41.3, longitude: 69.2 },
    });
    director = await login(t.app, 'direktor');
  });

  afterAll(async () => {
    await t.close();
  });

  it('assigns a stable id on first open and serves the public view', async () => {
    const first = await call(director, 'GET', '/public-page');
    expect(first.statusCode).toBe(200);
    const { publicId, url, page } = first.json();
    expect(publicId).toMatch(/^[2-9A-HJKMNP-Z]{8}$/);
    expect(url).toBe(`https://farzandimedu.uz/k/?s=${publicId}`);
    expect(page.about).toBe('');

    const again = await call(director, 'GET', '/public-page');
    expect(again.json().publicId).toBe(publicId);

    const pub = await anon(publicId.toLowerCase());
    expect(pub.statusCode).toBe(200);
    expect(pub.json()).toMatchObject({ name: 'Test maktab', city: 'Toshkent', phone: '+998 71 200 00 14', map: null });
    for (const secret of ['code', 'kioskSecret', 'cardKey', 'id', 'publicPage', 'zoneRadiusM']) {
      expect(pub.json()).not.toHaveProperty(secret);
    }
  });

  it('saves the page, normalizes links and audits the change', async () => {
    const saved = await call(director, 'PUT', '/public-page', {
      about: 'Zamonaviy maktab',
      founded: 1998,
      highlights: ['IT sinf', ''],
      website: 'maktab14.uz',
      telegram: '@maktab14',
      showMap: true,
    });
    expect(saved.statusCode).toBe(200);
    const { publicId, page } = saved.json();
    expect(page).toMatchObject({ website: 'https://maktab14.uz', telegram: 'maktab14', highlights: ['IT sinf'] });

    const pub = (await anon(publicId)).json();
    expect(pub).toMatchObject({ about: 'Zamonaviy maktab', founded: 1998, map: { lat: 41.3, lng: 69.2 } });
    expect(pub).not.toHaveProperty('showMap');
    expect(await t.prisma.schoolAuditLog.count({ where: { action: 'school.publicPage' } })).toBe(1);
  });

  it('rejects invalid input', async () => {
    const res = await call(director, 'PUT', '/public-page', { website: 'javascript:alert(1)' });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe('VALIDATION');
  });

  it('only settings managers can read or edit; unknown and inactive schools are 404', async () => {
    await createStaff(t.prisma, schoolId, 'DUTY', 'navbatchi');
    const duty = await login(t.app, 'navbatchi');
    expect((await call(duty, 'GET', '/public-page')).statusCode).toBe(403);
    expect((await call(duty, 'PUT', '/public-page', { about: 'x' })).statusCode).toBe(403);

    const { publicId } = (await call(director, 'GET', '/public-page')).json();
    expect((await anon('ZZZZZZZZ')).statusCode).toBe(404);
    expect((await anon('DEMO')).statusCode).toBe(404);
    await t.prisma.school.update({ where: { id: schoolId }, data: { status: 'SUSPENDED' } });
    expect((await anon(publicId)).statusCode).toBe(404);
  });
});
