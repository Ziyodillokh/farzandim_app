import { coveringWhere, noticeDatesError, noticeWindow, schoolDaysIn } from './absence-notice-dates';

/** Dushanba–shanba smenasi; 2026-10-20 — seshanba, 2026-10-25 — yakshanba. */
const SHIFT = { weekdays: [1, 2, 3, 4, 5, 6] };
const TODAY = '2026-10-20';
const NONE = new Set<string>();

describe('«Sababli» ariza sanalari (TZ U35)', () => {
  it('oraliq: 3-o\'quv kuni orqada … 7-o\'quv kuni oldinda (yakshanba va bayram sanalmaydi)', () => {
    expect(noticeWindow(TODAY, SHIFT, NONE)).toEqual({ earliest: '2026-10-16', latest: '2026-10-28' });
    expect(noticeWindow(TODAY, SHIFT, new Set(['2026-10-19', '2026-10-21']))).toEqual({ earliest: '2026-10-15', latest: '2026-10-29' });
  });

  it('smenasiz sinf — hech bir kun o\'quv kuni emas', () => {
    const window = noticeWindow(TODAY, null, NONE);
    expect(noticeDatesError(TODAY, TODAY, window, null, NONE)).toBe('fromDate: errors.absence.notSchoolDay');
  });

  it('sanalar xatosi: tartib, oraliq, o\'quv kuni', () => {
    const window = noticeWindow(TODAY, SHIFT, NONE);
    const check = (from: string, to: string) => noticeDatesError(from, to, window, SHIFT, NONE);
    expect(check(TODAY, TODAY)).toBeNull();
    expect(check('2026-10-16', '2026-10-28')).toBeNull();
    expect(check(TODAY, '2026-10-19')).toBe('toDate: errors.form.endBeforeStart');
    expect(check('2026-10-15', TODAY)).toBe('fromDate: errors.absence.outOfRange');
    expect(check('2026-10-29', '2026-10-29')).toBe('fromDate: errors.absence.outOfRange');
    expect(check(TODAY, '2026-10-29')).toBe('toDate: errors.absence.outOfRange');
    expect(check('2026-10-25', '2026-10-26')).toBe('fromDate: errors.absence.notSchoolDay');
    expect(check('2026-10-24', '2026-10-25')).toBe('toDate: errors.absence.notSchoolDay');
  });

  it('qamralgan o\'quv kunlari — `upTo` gacha, dam olish kunisiz', () => {
    expect(schoolDaysIn('2026-10-23', '2026-10-27', '2026-10-26', SHIFT, NONE)).toEqual(['2026-10-23', '2026-10-24', '2026-10-26']);
    expect(schoolDaysIn('2026-10-23', '2026-10-27', '2026-10-22', SHIFT, NONE)).toEqual([]);
    expect(schoolDaysIn('2026-10-23', '2026-10-24', '2026-10-30', SHIFT, new Set(['2026-10-24']))).toEqual(['2026-10-23']);
  });

  it('faol ariza filtri — PENDING va CONFIRMED, kun oraliq ichida', () => {
    expect(coveringWhere(TODAY)).toEqual({ status: { in: ['PENDING', 'CONFIRMED'] }, fromDate: { lte: TODAY }, toDate: { gte: TODAY } });
  });
});
