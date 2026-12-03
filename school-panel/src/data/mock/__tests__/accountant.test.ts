import { beforeEach, describe, expect, it } from 'vitest';

import { forbiddenHints } from '@/auth/forbidden-hints';
import { roleHas, ROLES } from '@/auth/permissions';
import { findRoute } from '@/auth/route-manifest';
import { buildNav } from '@/components/layout/nav-items';
import { duePaymentsOf } from '@/features/dashboard/components/payments-due-card';
import { addDays } from '../calendar';
import { clockToday } from '../clock';
import { createFreshSnapshot, getTables, migrate, transact } from '../db';
import { attendanceService } from '../services/attendance';
import { commsService } from '../services/comms';
import { dashboardService } from '../services/dashboard';
import { staffService } from '../services/staff';
import { guardiansService, studentsService } from '../services/students';
import { freshDb, loginAs } from './helpers';

const can = (p: Parameters<typeof roleHas>[1]) => roleHas('ACCOUNTANT', p);

describe('buxgalter: rol va menyu', () => {
  it('butun maktab doirasida: bosh sahifa, to\'lovlar va xodimlar tabeli (faqat ko\'rish)', () => {
    expect(ROLES.ACCOUNTANT.scope).toBe('SCHOOL');
    expect([...ROLES.ACCOUNTANT.permissions].sort()).toEqual(['dashboard.view', 'payments.manage', 'payments.view', 'staffTime.view']);
    expect(roleHas('ACCOUNTANT', 'staffTime.manage')).toBe(false);
  });

  it('menyuda: Bosh sahifa, To\'lovlar, Tekshiruv so\'rovlari (Smart Reminder bo\'limisiz) va Xodimlar davomati', () => {
    const paths = buildNav(can).flatMap((s) => s.items.map((i) => i.path));
    expect(paths).toEqual(['/dashboard', '/reminders/payments', '/reminders/verifications', '/staff-attendance']);
  });

  it('direktor menyusi o\'zgarmaydi: to\'lovlar va tekshiruvlar Smart Reminder ichida', () => {
    const director = buildNav((p) => roleHas('DIRECTOR', p)).flatMap((s) => s.items);
    expect(director.filter((i) => i.path.startsWith('/reminders')).map((i) => [i.path, i.children.map((c) => c.path)])).toEqual([
      ['/reminders', ['/reminders', '/reminders/payments', '/reminders/verifications']],
    ]);
  });

  it('o\'quvchilar, davomat, xabarlar, sozlamalar sahifalari yopiq; ochiq muqobil — to\'lovlar', () => {
    for (const path of ['/students', '/attendance', '/messages', '/reminders', '/staff', '/settings', '/care', '/parents']) {
      expect(can(findRoute(path)?.perm ?? 'settings.manage')).toBe(false);
    }
    const hint = forbiddenHints('ACCOUNTANT', '/students');
    expect(hint.adviceKey).toBe('auth.forbiddenAdvice.STAFF');
    expect(hint.links.map((l) => l.path)).toEqual(['/staff-attendance', '/reminders/payments', '/reminders/verifications']);
  });
});

describe('buxgalter: servislar (backend bilan bir xil 403 matritsasi)', () => {
  beforeEach(() => {
    freshDb();
    loginAs('ACCOUNTANT');
  });

  it('to\'lovlar va tekshiruvlarni ko\'radi va o\'zgartiradi', async () => {
    const page = await commsService.payments.list({ page: 1, limit: 5 });
    expect(page.items.length).toBeGreaterThan(0);
    await expect(commsService.payments.stats()).resolves.toMatchObject({ families: expect.any(Number) });
    await expect(commsService.verifications.list({ page: 1, limit: 5 })).resolves.toBeTruthy();
    const target = page.items.find((r) => !r.paused) ?? page.items[0]!;
    const shifted = await commsService.payments.shift(target.id, { nextDate: addDays(clockToday(), 30), note: 'Kassaga to\'landi' });
    expect(shifted.nextDate).toBe(addDays(clockToday(), 30));
  });

  it('o\'quvchilar, davomat, xabarlar va xodimlarga kira olmaydi', async () => {
    await expect(studentsService.list({})).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(attendanceService.board()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(commsService.announcements.list({})).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(commsService.reminders.list()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(staffService.list({})).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(guardiansService.stats()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('eslatma oynasi uchun sinflar va vasiylar — taklif kodisiz', async () => {
    const classes = await studentsService.classOptions();
    expect(classes.length).toBe(getTables().classes.length);
    expect(Object.keys(classes[0]!).sort()).toEqual(['id', 'name']);
    const invited = getTables().guardians.find((g) => g.inviteCode);
    expect(invited).toBeTruthy();
    const page = await guardiansService.list({ page: 1, limit: 100, search: invited!.fullName });
    const row = page.items.find((g) => g.id === invited!.id);
    expect(row).toMatchObject({ inviteCode: null, inviteExpiresAt: null });
    await expect(guardiansService.invite(invited!.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });

    loginAs('ADMIN');
    const asAdmin = await guardiansService.list({ page: 1, limit: 100, search: invited!.fullName });
    expect(asAdmin.items.find((g) => g.id === invited!.id)?.inviteCode).toBe(invited!.inviteCode);
  });
});

describe('to\'lovlar: sanasi o\'tgan (OVERDUE)', () => {
  beforeEach(() => {
    freshDb();
    loginAs('ACCOUNTANT');
  });

  it('filtr va ko\'rsatkich bir xil: to\'xtatilmagan va sanasi bugundan oldin', async () => {
    const today = clockToday();
    const ids = getTables().payments.slice(0, 3).map((p) => p.id);
    transact((t) => {
      t.payments.forEach((p) => {
        if (p.id === ids[0]) Object.assign(p, { nextDate: addDays(today, -4), paused: false });
        if (p.id === ids[1]) Object.assign(p, { nextDate: addDays(today, -1), paused: true });
        if (p.id === ids[2]) Object.assign(p, { nextDate: today, paused: false });
      });
    });
    const expected = getTables().payments.filter((p) => !p.paused && p.nextDate < today).map((p) => p.id);
    expect(expected).toContain(ids[0]);
    expect(expected).not.toContain(ids[1]);
    expect(expected).not.toContain(ids[2]);

    const page = await commsService.payments.list({ page: 1, limit: 500, filter: 'OVERDUE' });
    expect(page.items.map((r) => r.id).sort()).toEqual([...expected].sort());
    expect(page.items.every((r) => r.overdue && !r.dueSoon)).toBe(true);
    expect((await commsService.payments.stats()).overdue).toBe(expected.length);
  });
});

describe('buxgalter: bosh sahifa', () => {
  beforeEach(freshDb);

  it('to\'lovlar xulosasi bor, davomat / sinflar / ota-onalar bo\'limlari yo\'q', async () => {
    loginAs('ACCOUNTANT');
    const o = await dashboardService.overview();
    expect(o).toMatchObject({ role: 'ACCOUNTANT', attendance: null, classes: null, parents: null, openRequests: null, schoolMode: null });
    const open = getTables().verifications.filter((v) => v.status === 'OPEN').length;
    expect(o.payments).toMatchObject({ families: getTables().payments.length, openVerifications: open });
    expect(o.alerts.every((a) => a.kind === 'VERIFICATION' || a.kind === 'PAYMENT_OVERDUE')).toBe(true);
  });

  it('sanasi o\'tgan oilalar ogohlantirishi /reminders/payments ga olib boradi', async () => {
    const id = getTables().payments[0]!.id;
    transact((t) => {
      const p = t.payments.find((x) => x.id === id)!;
      Object.assign(p, { nextDate: addDays(clockToday(), -2), paused: false });
    });
    loginAs('ACCOUNTANT');
    const o = await dashboardService.overview();
    expect(o.alerts).toContainEqual(expect.objectContaining({ kind: 'PAYMENT_OVERDUE', href: '/reminders/payments', tone: 'warning' }));
  });

  it('direktor va admin bosh sahifasi o\'zgarmaydi (to\'lovlar bo\'limi yo\'q)', async () => {
    for (const role of ['DIRECTOR', 'ADMIN'] as const) {
      loginAs(role);
      expect((await dashboardService.overview()).payments).toBeNull();
    }
  });

  it('navbatdagi to\'lovlar kartasi: avval sanasi o\'tganlar, keyin yaqinlar (to\'xtatilgansiz), ko\'pi bilan 6 ta', () => {
    type Row = Parameters<typeof duePaymentsOf>[0][number];
    const row = (id: string, extra: Partial<Row> = {}) => ({ id, paused: false, overdue: false, ...extra }) as Row;
    const overdue = [row('o1', { overdue: true }), row('o2', { overdue: true })];
    const upcoming = [row('o1', { overdue: true }), row('p1', { paused: true }), row('s1')];
    expect(duePaymentsOf(overdue, upcoming).map((r) => r.id)).toEqual(['o1', 'o2', 's1']);
    expect(duePaymentsOf([], Array.from({ length: 9 }, (_, i) => row(`s${i}`)))).toHaveLength(6);
  });
});

describe('demo bazasi: buxgalter', () => {
  it('yangi bazada bor va demo hisobi bog\'langan', () => {
    const fresh = createFreshSnapshot(new Date(2026, 9, 14, 10));
    const accountant = fresh.tables.staff.find((s) => s.id === 'stf-accountant');
    expect(accountant).toMatchObject({ role: 'ACCOUNTANT', username: 'buxgalter', active: true });
    expect(accountant?.portrait).toBeTruthy();
  });

  it('avval saqlangan bazaga qo\'shiladi, boshqa xodimlar o\'zgarmaydi; takroriy migratsiya o\'zgartirmaydi', () => {
    const fresh = createFreshSnapshot(new Date(2026, 9, 14, 10));
    const legacy = { ...fresh, tables: { ...fresh.tables, staff: fresh.tables.staff.filter((s) => s.id !== 'stf-accountant') } };
    const migrated = migrate(legacy);
    expect(migrated.tables.staff.filter((s) => s.id === 'stf-accountant')).toHaveLength(1);
    expect(migrated.tables.staff.filter((s) => s.id !== 'stf-accountant')).toEqual(legacy.tables.staff);
    expect(migrate(migrated)).toBe(migrated);
  });
});
