import { expectedArrival, isInside, nextTap, summarizeMonth, workedMinutes } from './staff-time';

// 2026-12-03 — payshanba (ISO 4), 2026-12-05 — shanba (6), 2026-12-06 — yakshanba (7).
const MORNING = { start: '08:00', weekdays: [1, 2, 3, 4, 5, 6] };
const AFTERNOON = { start: '13:30', weekdays: [1, 2, 3, 4, 5] };
const NO_HOLIDAYS = new Set<string>();

describe('staff time', () => {
  it('kutilgan kelish: o\'sha kuni ishlaydigan eng erta smena − lead; dam olish va bayram — null', () => {
    expect(expectedArrival('2026-12-03', [AFTERNOON, MORNING], NO_HOLIDAYS, 15)).toBe(7 * 60 + 45);
    expect(expectedArrival('2026-12-03', [AFTERNOON], NO_HOLIDAYS, 15)).toBe(13 * 60 + 15);
    expect(expectedArrival('2026-12-05', [AFTERNOON, MORNING], NO_HOLIDAYS, 0)).toBe(8 * 60);
    expect(expectedArrival('2026-12-06', [AFTERNOON, MORNING], NO_HOLIDAYS, 15)).toBeNull();
    expect(expectedArrival('2026-12-03', [MORNING], new Set(['2026-12-03']), 15)).toBeNull();
    expect(expectedArrival('2026-12-03', [], NO_HOLIDAYS, 15)).toBeNull();
  });

  it('birinchi tegish — keldi: vaqtida yoki kechikish daqiqalari bilan; dam olish kuni — kechikish yo\'q', () => {
    expect(nextTap(null, '07:44', 465)).toEqual({ result: 'IN', patch: { status: 'PRESENT', inAt: '07:44', lastInAt: '07:44', outAt: null, lateMinutes: 0 } });
    expect(nextTap(null, '07:45', 465).patch).toMatchObject({ status: 'PRESENT', lateMinutes: 0 });
    expect(nextTap(null, '08:02', 465).patch).toMatchObject({ status: 'LATE', lateMinutes: 17 });
    expect(nextTap(null, '11:00', null).patch).toMatchObject({ status: 'PRESENT', lateMinutes: 0 });
  });

  it('keyingi tegishlar: ichkarida — ketdi, tashqarida — qaytdi (birinchi kirish va kechikish o\'zgarmaydi)', () => {
    const arrived = { status: 'LATE' as const, inAt: '08:02', outAt: null, lastInAt: '08:02', lateMinutes: 17 };
    const out = nextTap(arrived, '12:30', 465);
    expect(out).toEqual({ result: 'OUT', patch: { outAt: '12:30' } });
    const back = nextTap({ ...arrived, outAt: '12:30' }, '13:05', 465);
    expect(back).toEqual({ result: 'IN', patch: { lastInAt: '13:05' } });
    expect(nextTap({ ...arrived, outAt: '12:30', lastInAt: '13:05' }, '16:40', 465)).toEqual({ result: 'OUT', patch: { outAt: '16:40' } });
  });

  it('sababli kun, keyin keldi — kelgan deb yoziladi, sabab tozalanadi', () => {
    const excused = { status: 'EXCUSED' as const, inAt: null, outAt: null, lastInAt: null, lateMinutes: 0 };
    expect(nextTap(excused, '09:10', 465)).toEqual({
      result: 'IN',
      patch: { status: 'LATE', inAt: '09:10', lastInAt: '09:10', outAt: null, lateMinutes: 85, excuse: null },
    });
  });

  it('ichkaridami va ishlangan vaqt', () => {
    expect(isInside({ lastInAt: '08:00', outAt: null })).toBe(true);
    expect(isInside({ lastInAt: '08:00', outAt: '12:00' })).toBe(false);
    expect(isInside({ lastInAt: '13:00', outAt: '12:00' })).toBe(true);
    expect(isInside({ lastInAt: null, outAt: null })).toBe(false);
    expect(workedMinutes({ inAt: '07:50', outAt: '16:20', lastInAt: '13:00' })).toBe(510);
    expect(workedMinutes({ inAt: '07:50', outAt: '12:00', lastInAt: '13:00' })).toBeNull();
    expect(workedMinutes({ inAt: '07:50', outAt: null, lastInAt: '07:50' })).toBeNull();
  });

  it('oy yakuni: kelgan, kechikkan, sababli, kelmagan (faqat o\'tgan ish kunlari), jami daqiqalar', () => {
    const days = new Map([
      ['2026-12-01', { status: 'PRESENT' as const, inAt: '07:40', outAt: '16:00', lastInAt: '07:40', lateMinutes: 0 }],
      ['2026-12-02', { status: 'LATE' as const, inAt: '08:05', outAt: '16:05', lastInAt: '08:05', lateMinutes: 20 }],
      ['2026-12-03', { status: 'EXCUSED' as const, inAt: null, outAt: null, lastInAt: null, lateMinutes: 0 }],
    ]);
    const workdays = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-07'];
    expect(summarizeMonth(days, workdays, '2026-12-05')).toEqual({
      present: 2,
      late: 1,
      lateMinutes: 20,
      excused: 1,
      absent: 1,
      workedMinutes: 500 + 480,
    });
  });
});
