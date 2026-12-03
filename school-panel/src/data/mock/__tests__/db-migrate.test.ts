import { describe, expect, it } from 'vitest';

import { createFreshSnapshot, migrate } from '../db';
import { CLOSED_WEEKS } from '../seed/learning';

const weeksOf = (db: ReturnType<typeof createFreshSnapshot>) => new Set(db.tables.activity.map((a) => a.weekStart)).size;

describe('demo bazasi migratsiyasi', () => {
  it('Growth faolligi: avvalgi 6 haftalik baza 6 yakunlangan + joriy haftaga qayta quriladi', () => {
    const fresh = createFreshSnapshot(new Date(2026, 9, 14, 10));
    expect(weeksOf(fresh)).toBe(CLOSED_WEEKS + 1);
    const oldest = [...new Set(fresh.tables.activity.map((a) => a.weekStart))].sort()[0];
    const legacy = { ...fresh, tables: { ...fresh.tables, activity: fresh.tables.activity.filter((a) => a.weekStart !== oldest) } };
    const migrated = migrate(legacy);
    expect(weeksOf(migrated)).toBe(CLOSED_WEEKS + 1);
    expect(migrated.tables.activity).toEqual(fresh.tables.activity);
  });

  it('NFC kartalar: avvalgi bazaga har o\'quvchiga demo karta qo\'shiladi', () => {
    const fresh = createFreshSnapshot(new Date(2026, 9, 14, 10));
    const { cards: _cards, cardTaps: _taps, ...rest } = fresh.tables;
    const legacy = { ...fresh, tables: rest as typeof fresh.tables };
    const migrated = migrate(legacy);
    expect(migrated.tables.cards).toEqual(fresh.tables.cards);
    expect(migrated.tables.cardTaps).toEqual([]);
  });

  it('dars yuklamasi: avvalgi bazada xodim sinflaridan (rahbarlik sinfisiz) va demo 7-B matematikadan quriladi', () => {
    const fresh = createFreshSnapshot(new Date(2026, 9, 14, 10));
    const { teachingAssignments: _rows, ...rest } = fresh.tables;
    void _rows;
    // Foydalanuvchi demo'da fan o'qituvchisiga sinf bergan va sinf rahbariga qo'shimcha sinf qo'shgan.
    const staff = rest.staff.map((s) =>
      s.id === 'stf-t-1' ? { ...s, position: 'Kimyo o\'qituvchisi', classIds: ['cls-9a', 'cls-9b'] } : s.id === 'stf-hr-5a' ? { ...s, classIds: ['cls-5a', 'cls-6b'] } : s,
    );
    const migrated = migrate({ ...fresh, tables: { ...rest, staff } as typeof fresh.tables });
    const start = fresh.tables.school.quarters[0]?.start;
    expect(migrated.tables.teachingAssignments.map((a) => [a.staffId, a.classId, a.subject, a.startsOn, a.endsOn])).toEqual(
      expect.arrayContaining([
        ['stf-t-1', 'cls-9a', 'CHEMISTRY', start, null],
        ['stf-t-1', 'cls-9b', 'CHEMISTRY', start, null],
        ['stf-hr-5a', 'cls-6b', expect.anything(), start, null],
        ['stf-homeroom-7a', 'cls-7b', 'MATH', start, null],
      ]),
    );
    // Rahbarlik sinfi yuklamaga aylanmaydi.
    expect(migrated.tables.teachingAssignments.some((a) => a.staffId === 'stf-hr-5a' && a.classId === 'cls-5a')).toBe(false);
    expect(migrate(migrated)).toBe(migrated);
  });

  it('demo fan o\'qituvchisi (`ustoz`): avvalgi bazaga xodim va 7-A, 8-A, 9-A dagi fizika yuklamasi qo\'shiladi', () => {
    const fresh = createFreshSnapshot(new Date(2026, 9, 14, 10));
    const legacy = {
      ...fresh,
      tables: {
        ...fresh.tables,
        staff: fresh.tables.staff.filter((s) => s.id !== 'stf-teacher'),
        teachingAssignments: fresh.tables.teachingAssignments.filter((a) => a.staffId !== 'stf-teacher'),
      },
    };
    const migrated = migrate(legacy);
    expect(migrated.tables.staff.find((s) => s.id === 'stf-teacher')).toMatchObject({ role: 'TEACHER', username: 'ustoz', classIds: ['cls-7a', 'cls-8a', 'cls-9a'] });
    const rows = (db: typeof fresh) => db.tables.teachingAssignments.filter((a) => a.staffId === 'stf-teacher');
    expect(rows(migrated)).toEqual(rows(fresh));
    expect(rows(migrated).map((a) => [a.classId, a.subject])).toEqual([['cls-7a', 'PHYSICS'], ['cls-8a', 'PHYSICS'], ['cls-9a', 'PHYSICS']]);
    expect(migrate(migrated)).toBe(migrated);
  });

  it('yangi baza o\'zgarmaydi (idempotent)', () => {
    const fresh = createFreshSnapshot(new Date(2026, 9, 14, 10));
    expect(migrate(fresh)).toBe(fresh);
  });
});
