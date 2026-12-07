import { MOBILE_CORRECTION_SCHOOL_DAYS, mobileCorrectionFloor } from './attendance-mobile';

// 2026-10-20 — seshanba.
const MON_SAT = { weekdays: [1, 2, 3, 4, 5, 6] };
const MON_FRI = { weekdays: [1, 2, 3, 4, 5] };
const none = new Set<string>();

describe('mobileCorrectionFloor (TZ U30: bugun va oldingi 3 o\'quv kuni)', () => {
  it('chegara — 3 ta o\'quv kuni orqada', () => {
    expect(MOBILE_CORRECTION_SCHOOL_DAYS).toBe(3);
    expect(mobileCorrectionFloor('2026-10-20', MON_SAT, none)).toBe('2026-10-16');
  });

  it('dam olish kunlari va bayramlar sanalmaydi', () => {
    expect(mobileCorrectionFloor('2026-10-20', MON_FRI, none)).toBe('2026-10-15');
    expect(mobileCorrectionFloor('2026-10-20', MON_SAT, new Set(['2026-10-19', '2026-10-17']))).toBe('2026-10-14');
  });

  it('bugun dam olish kuni bo\'lsa ham oldingi o\'quv kunlari sanaladi', () => {
    expect(mobileCorrectionFloor('2026-10-18', MON_SAT, none)).toBe('2026-10-15');
  });

  it('o\'quv kuni topilmasa (smena yo\'q / bo\'sh) — faqat bugun', () => {
    expect(mobileCorrectionFloor('2026-10-20', null, none)).toBe('2026-10-20');
    expect(mobileCorrectionFloor('2026-10-20', { weekdays: [] }, none)).toBe('2026-10-20');
  });
});
