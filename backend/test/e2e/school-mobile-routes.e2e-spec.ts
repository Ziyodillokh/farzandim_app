// TZ P06: «Parvoz Ustoz» (MOBILE sessiya) faqat `@MobileAllowed()` yo'llarga kiradi; mobil yo'llar ro'yxati qotirilgan.

import { RequestMethod } from '@nestjs/common';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { MetadataScanner, ModulesContainer } from '@nestjs/core';
import { MOBILE_FORBIDDEN_PREFIXES, MOBILE_ROUTES } from '../../src/school/auth/mobile-routes';
import { MobileRouteKind, SCHOOL_MOBILE_ALLOWED_KEY, SCHOOL_PERMISSIONS_KEY } from '../../src/school/auth/permissions';
import { SCHOOL_STEP_UP_KEY } from '../../src/school/auth/step-up.interceptor';
import { SchoolAuthGuard } from '../../src/school/auth/school-auth.guard';
import { SchoolTokensService } from '../../src/school/auth/school-tokens.service';
import { resetDb } from './db';
import { createSchool } from './school-fixtures';
import { createTestApp, TestApp } from './test-app';

type RouteInfo = { route: string; mobile: MobileRouteKind | undefined; stepUp: boolean; permissions: string[]; schoolAuth: boolean };

const join = (...parts: string[]) => `/${parts.flatMap((p) => p.split('/')).filter(Boolean).join('/')}`;
/** `@Controller(['a', 'b'])` / `@Get(['x', 'y'])` — massiv ham bo'lishi mumkin. */
const pathsOf = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : [typeof value === 'string' ? value : '']);

/** Ilovadagi barcha controller yo'llari va ularning mobil / ruxsat / himoya belgilari. */
function discoverRoutes(t: TestApp): RouteInfo[] {
  const routes: RouteInfo[] = [];
  const scanner = new MetadataScanner();
  for (const module of t.app.get(ModulesContainer).values()) {
    for (const wrapper of module.controllers.values()) {
      const controller = wrapper.metatype as (new (...args: never[]) => unknown) | null;
      if (!controller) continue;
      const bases = pathsOf(Reflect.getMetadata(PATH_METADATA, controller));
      const proto = controller.prototype as Record<string, unknown>;
      // Nest'ning o'z skaneri — meros qilingan (bazaviy controller) metodlar ham.
      for (const name of scanner.getAllMethodNames(proto)) {
        const handler = proto[name];
        if (typeof handler !== 'function') continue;
        const method = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
        if (method === undefined) continue;
        const paths = pathsOf(Reflect.getMetadata(PATH_METADATA, handler));
        const meta = <T>(key: string): T | undefined =>
          (Reflect.getMetadata(key, handler) as T | undefined) ?? (Reflect.getMetadata(key, controller) as T | undefined);
        const guards = [...((Reflect.getMetadata(GUARDS_METADATA, controller) as unknown[]) ?? []), ...((Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[]) ?? [])];
        for (const base of bases) {
          for (const path of paths) {
            routes.push({
              route: `${RequestMethod[method]} ${join('api', base, path)}`,
              mobile: meta<MobileRouteKind>(SCHOOL_MOBILE_ALLOWED_KEY),
              stepUp: meta<boolean>(SCHOOL_STEP_UP_KEY) === true,
              permissions: meta<string[]>(SCHOOL_PERMISSIONS_KEY) ?? [],
              schoolAuth: guards.includes(SchoolAuthGuard),
            });
          }
        }
      }
    }
  }
  return routes;
}

describe('School mobil yo\'llar (P06)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(t.prisma);
  });

  afterAll(() => t.close());

  async function sessionToken(channel: 'WEB' | 'MOBILE') {
    const { school, director } = await createSchool(t.prisma, `mob-${channel.toLowerCase()}`);
    const session = await t.prisma.schoolStaffSession.create({
      data: { schoolId: school.id, staffId: director.id, tokenHash: `e2e-${channel}-${director.id}`, expiresAt: new Date(Date.now() + 3_600_000), channel },
    });
    return t.app.get(SchoolTokensService).signAccess({ sub: director.id, sch: school.id, sid: session.id, tv: director.tokenVersion });
  }
  const get = (token: string, url: string) => t.app.inject({ method: 'GET', url: `/api/school${url}`, headers: { authorization: `Bearer ${token}` } });

  it('MOBILE sessiya: /auth/me ochiq, panel yo\'llari — 403 MOBILE_NOT_ALLOWED; WEB sessiya o\'zgarmagan', async () => {
    const mobile = await sessionToken('MOBILE');
    const web = await sessionToken('WEB');

    expect((await get(mobile, '/auth/me')).statusCode).toBe(200);
    for (const url of ['/info', '/staff', '/teaching-assignments']) {
      const res = await get(mobile, url);
      expect(res.statusCode).toBe(403);
      expect(res.json()).toMatchObject({ code: 'MOBILE_NOT_ALLOWED' });
    }
    expect((await t.app.inject({ method: 'POST', url: '/api/school/holidays', headers: { authorization: `Bearer ${mobile}` }, payload: { date: '2026-12-31', name: 'X' } })).statusCode).toBe(403);
    expect(await t.prisma.schoolHoliday.count()).toBe(0);
    for (const url of ['/auth/me', '/info']) expect((await get(web, url)).statusCode).toBe(200);
  });

  it('mobil yo\'llar ro\'yxati qotirilgan: aynan MOBILE_ROUTES, himoyalangan, ruxsatli, taqiqlangan bo\'limlardan tashqarida', () => {
    const routes = discoverRoutes(t);
    expect(routes.length).toBeGreaterThan(100);
    const mobile = routes.filter((r) => r.mobile !== undefined);

    expect(mobile.map((r) => r.route).sort()).toEqual(MOBILE_ROUTES.map((r) => r.route).sort());
    // `@StepUp()` faqat telefon yo'lida ma'noli — panel yo'lida unutilgan belgi yo'q.
    expect(routes.filter((r) => r.stepUp && r.mobile === undefined).map((r) => r.route)).toEqual([]);
    for (const entry of MOBILE_ROUTES) {
      const route = mobile.find((r) => r.route === entry.route)!;
      expect(route.schoolAuth).toBe(true);
      // Rahbar yo'li (TZ U52) aynan `@MobileAllowed('leader')` bilan — aks holda o'qituvchi telefoni ham kirardi.
      expect(`${entry.route} ${route.mobile}`).toBe(`${entry.route} ${entry.access === 'leader' ? 'leader' : 'any'}`);
      if (entry.access !== 'self') expect(route.permissions.length).toBeGreaterThan(0);
      // Qayta tasdiq (TZ U62) — manifest va `@StepUp()` bir xil.
      expect(`${entry.route} stepUp=${route.stepUp}`).toBe(`${entry.route} stepUp=${entry.stepUp === true}`);
      for (const prefix of MOBILE_FORBIDDEN_PREFIXES) expect(route.route.split(' ')[1]!.startsWith(prefix)).toBe(false);
    }
  });
});
