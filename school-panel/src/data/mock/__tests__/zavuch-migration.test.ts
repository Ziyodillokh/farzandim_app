import { describe, expect, it } from 'vitest';

import { createFreshSnapshot, migrate } from '../db';

const ZAVUCH = 'stf-zavuch';

describe('zavuch: saqlangan demo bazaga migratsiya', () => {
  it('yangi bazada bor, demo hisobi bog\'langan', () => {
    const fresh = createFreshSnapshot(new Date(2026, 11, 13, 10));
    expect(fresh.tables.staff.find((s) => s.id === ZAVUCH)).toMatchObject({ role: 'ACADEMIC_DEPUTY', username: 'zavuch', active: true });
    expect(migrate(fresh)).toBe(fresh);
  });

  it('kartalari bor eski bazaga zavuch va uning kartasi (takrorlanmas raqam) qo\'shiladi; takroriy migratsiya o\'zgartirmaydi', () => {
    const fresh = createFreshSnapshot(new Date(2026, 11, 13, 10));
    const legacy = {
      ...fresh,
      tables: {
        ...fresh.tables,
        staff: fresh.tables.staff.filter((s) => s.id !== ZAVUCH),
        staffCards: (fresh.tables.staffCards ?? []).filter((c) => c.staffId !== ZAVUCH),
      },
    };
    const migrated = migrate(legacy);

    expect(migrated.tables.staff.filter((s) => s.id === ZAVUCH)).toHaveLength(1);
    expect(migrated.tables.staff.filter((s) => s.id !== ZAVUCH)).toEqual(legacy.tables.staff);
    const cards = migrated.tables.staffCards ?? [];
    expect(cards.filter((c) => c.staffId === ZAVUCH)).toHaveLength(1);
    expect(new Set(cards.map((c) => c.number)).size).toBe(cards.length);
    expect(new Set(cards.map((c) => c.uid)).size).toBe(cards.length);
    expect(migrate(migrated)).toBe(migrated);
  });
});
