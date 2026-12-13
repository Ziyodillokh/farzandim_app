import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { STAFF_ROLES } from '../common/school-schemas';
import { CLASS_SCOPED_ROLES, isProtectedRole, roleHas, SCHOOL_PERMISSIONS, SCHOOL_ROLES } from './permissions';

const PANEL_FILE = path.resolve(__dirname, '../../../../school-panel/src/auth/permissions.ts');

/** `care.settings` — Bola ovozi sozlamalarini yozish (mas'ul psixolog, o'rinbosar, ish vaqti, muddatlar). */
describe('care.settings permission', () => {
  it.each(['DIRECTOR', 'ADMIN', 'PSYCHOLOGIST'] as const)('is granted to %s', (role) => {
    expect(roleHas(role, 'care.settings')).toBe(true);
    expect(SCHOOL_ROLES[role].scope).toBe('SCHOOL');
  });

  it.each(['HOMEROOM', 'TEACHER', 'DUTY'] as const)('is NOT granted to %s', (role) => {
    expect(roleHas(role, 'care.settings')).toBe(false);
  });

  it('is part of the permission catalogue', () => {
    expect(SCHOOL_PERMISSIONS).toContain('care.settings');
  });

  it('does not make DIRECTOR / ADMIN protected roles (no access to children\'s content)', () => {
    expect(roleHas('DIRECTOR', 'care.individual')).toBe(false);
    expect(roleHas('ADMIN', 'care.individual')).toBe(false);
  });
});

/** `teaching.manage` — «Dars yuklamasi»: kim qaysi sinfda qaysi fanni o'qitadi (TZ P14). */
describe('teaching.manage permission', () => {
  it.each(['DIRECTOR', 'ADMIN', 'ACADEMIC_DEPUTY'] as const)('is granted to %s (school-wide)', (role) => {
    expect(roleHas(role, 'teaching.manage')).toBe(true);
    expect(SCHOOL_ROLES[role].scope).toBe('SCHOOL');
  });

  it.each(['HOMEROOM', 'TEACHER', 'DUTY', 'PSYCHOLOGIST', 'ACCOUNTANT'] as const)('is NOT granted to %s', (role) => {
    expect(roleHas(role, 'teaching.manage')).toBe(false);
  });

  it('sits right after classes.manage in the catalogue', () => {
    expect(SCHOOL_PERMISSIONS.indexOf('teaching.manage')).toBe(SCHOOL_PERMISSIONS.indexOf('classes.manage') + 1);
  });
});

/** Panel nusxasi (`school-panel/src/auth/permissions.ts`) bilan bir xil matritsa. */
(existsSync(PANEL_FILE) ? describe : describe.skip)('backend and panel permission matrices', () => {
  const source = existsSync(PANEL_FILE) ? readFileSync(PANEL_FILE, 'utf8') : '';
  const listAfter = (marker: string): string[] => {
    const from = source.indexOf(marker);
    const open = source.indexOf('[', from);
    const close = source.indexOf(']', open);
    return [...source.slice(open, close).matchAll(/'([^']+)'/g)].map((m) => m[1]!);
  };

  it('lists the same permission catalogue', () => {
    expect(listAfter('export const PERMISSIONS = ')).toEqual([...SCHOOL_PERMISSIONS]);
  });

  it.each(Object.keys(SCHOOL_ROLES))('grants %s the same permissions', (role) => {
    const roleBlock = source.slice(source.indexOf(`  ${role}: {`));
    const open = roleBlock.indexOf('permissions: [');
    const close = roleBlock.indexOf(']', open);
    const panel = [...roleBlock.slice(open, close).matchAll(/'([^']+)'/g)].map((m) => m[1]!);
    expect(panel).toEqual([...SCHOOL_ROLES[role as keyof typeof SCHOOL_ROLES].permissions]);
  });
});

/** Buxgalter: faqat to'lov eslatmalari va tekshiruv so'rovlari (TZ 4.5 — pul qabul qilinmaydi). */
describe('ACCOUNTANT role', () => {
  it('works school-wide with the payment permissions and read-only staff time (monthly timesheet)', () => {
    expect(SCHOOL_ROLES.ACCOUNTANT.scope).toBe('SCHOOL');
    expect([...SCHOOL_ROLES.ACCOUNTANT.permissions].sort()).toEqual(['dashboard.view', 'payments.manage', 'payments.view', 'staffTime.view']);
    expect(roleHas('ACCOUNTANT', 'staffTime.manage')).toBe(false);
  });

  it.each([
    'students.view',
    'students.manage',
    'guardians.link',
    'attendance.view',
    'messages.view',
    'reminders.manage',
    'care.aggregate',
    'care.individual',
    'development.view',
    'staff.view',
    'settings.manage',
    'audit.view',
    'inbox.parents',
  ] as const)('has no %s', (permission) => {
    expect(roleHas('ACCOUNTANT', permission)).toBe(false);
  });

  it('is not a protected role, so the director creates accountants in the panel', () => {
    expect(isProtectedRole('ACCOUNTANT')).toBe(false);
    expect(CLASS_SCOPED_ROLES).not.toContain('ACCOUNTANT');
  });

  it('is accepted by the staff form schema', () => {
    expect(STAFF_ROLES).toContain('ACCOUNTANT');
  });
});

/** Zavuch (o'quv ishlari bo'yicha direktor o'rinbosari): dars jadvali, dars yuklamasi, o'rinbosarlar — butun maktab. */
describe('ACADEMIC_DEPUTY role', () => {
  it('works school-wide with exactly the academic set (oracle — owner spec 2026-12-13)', () => {
    expect(SCHOOL_ROLES.ACADEMIC_DEPUTY.scope).toBe('SCHOOL');
    expect([...SCHOOL_ROLES.ACADEMIC_DEPUTY.permissions].sort()).toEqual(
      [
        'attendance.history',
        'attendance.view',
        'classes.view',
        'dashboard.view',
        'learning.view',
        'messages.view',
        'reports.view',
        'schoolMode.view',
        'staff.view',
        'staffTime.view',
        'students.view',
        'teaching.manage',
        'timetable.manage',
      ].sort(),
    );
  });

  it.each([
    'settings.manage',
    'staff.manage',
    'staff.appAccess',
    'staffTime.manage',
    'payments.view',
    'payments.manage',
    'attendance.mark',
    'attendance.correct',
    'students.manage',
    'classes.manage',
    'messages.sendSchool',
    'care.aggregate',
    'care.individual',
    'assessments.manage',
    'development.view',
    'audit.view',
    'demo.reset',
  ] as const)('has no %s', (permission) => {
    expect(roleHas('ACADEMIC_DEPUTY', permission)).toBe(false);
  });

  it('is not protected nor class-scoped, and is accepted by the staff form schema', () => {
    expect(isProtectedRole('ACADEMIC_DEPUTY')).toBe(false);
    expect(CLASS_SCOPED_ROLES).not.toContain('ACADEMIC_DEPUTY');
    expect(STAFF_ROLES).toContain('ACADEMIC_DEPUTY');
  });
});
