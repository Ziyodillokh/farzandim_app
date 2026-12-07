import { leaderPeriod } from './leader-period';

describe('leaderPeriod (TZ U61: hafta / oy / chorak)', () => {
  it('hafta — ISO dushanba–yakshanba', () => {
    expect(leaderPeriod('WEEK', '2026-12-09', [])).toEqual({ period: 'WEEK', first: '2026-12-07', last: '2026-12-13' });
    expect(leaderPeriod('WEEK', '2026-12-13', [])).toEqual({ period: 'WEEK', first: '2026-12-07', last: '2026-12-13' });
    expect(leaderPeriod('WEEK', '2027-01-01', [])).toEqual({ period: 'WEEK', first: '2026-12-28', last: '2027-01-03' });
  });

  it('oy — kalendar oyi (kabisa yili fevrali ham)', () => {
    expect(leaderPeriod('MONTH', '2026-12-09', [])).toEqual({ period: 'MONTH', first: '2026-12-01', last: '2026-12-31' });
    expect(leaderPeriod('MONTH', '2028-02-10', [])).toEqual({ period: 'MONTH', first: '2028-02-01', last: '2028-02-29' });
  });

  it("chorak — maktabning o'quv choragi; topilmasa yoki buzuq bo'lsa — kalendar chorak", () => {
    const quarters = [
      { no: 1, start: '2026-09-02', end: '2026-10-31' },
      { no: 2, start: '2026-11-09', end: '2026-12-28' },
    ];
    expect(leaderPeriod('QUARTER', '2026-12-09', quarters)).toEqual({ period: 'QUARTER', first: '2026-11-09', last: '2026-12-28', quarterNo: 2 });
    // Ta'til kuni (choraklar orasida) — kalendar chorak.
    expect(leaderPeriod('QUARTER', '2026-11-03', quarters)).toEqual({ period: 'QUARTER', first: '2026-10-01', last: '2026-12-31' });
    expect(leaderPeriod('QUARTER', '2027-02-15', 'buzuq')).toEqual({ period: 'QUARTER', first: '2027-01-01', last: '2027-03-31' });
  });
});
