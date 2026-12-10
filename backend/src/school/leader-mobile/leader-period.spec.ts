import { leaderPeriod, previousLeaderPeriod } from './leader-period';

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

describe('previousLeaderPeriod — solishtirish uchun oldingi teng davr', () => {
  const quarters = [
    { no: 2, start: '2026-11-09', end: '2026-12-28' },
    { no: 1, start: '2026-09-02', end: '2026-10-31' },
    { no: 9, start: 'buzuq', end: '2026-08-01' },
  ];

  it("hafta — o'tgan ISO hafta (yil chegarasida ham)", () => {
    expect(previousLeaderPeriod(leaderPeriod('WEEK', '2026-12-09', []), [])).toEqual({ period: 'WEEK', first: '2026-11-30', last: '2026-12-06' });
    expect(previousLeaderPeriod(leaderPeriod('WEEK', '2027-01-06', []), [])).toEqual({ period: 'WEEK', first: '2026-12-28', last: '2027-01-03' });
  });

  it("oy — o'tgan kalendar oyi (yanvar → dekabr, mart → kabisa fevrali)", () => {
    expect(previousLeaderPeriod(leaderPeriod('MONTH', '2027-01-15', []), [])).toEqual({ period: 'MONTH', first: '2026-12-01', last: '2026-12-31' });
    expect(previousLeaderPeriod(leaderPeriod('MONTH', '2028-03-02', []), [])).toEqual({ period: 'MONTH', first: '2028-02-01', last: '2028-02-29' });
  });

  it("o'quv choragi — undan oldingi o'quv choragi (ta'til orasidan sakraydi); birinchisidan oldin — null", () => {
    const second = leaderPeriod('QUARTER', '2026-12-09', quarters);
    expect(previousLeaderPeriod(second, quarters)).toEqual({ period: 'QUARTER', first: '2026-09-02', last: '2026-10-31', quarterNo: 1 });
    expect(previousLeaderPeriod(leaderPeriod('QUARTER', '2026-10-01', quarters), quarters)).toBeNull();
  });

  it('kalendar chorak — oldingi kalendar chorak, maktab choraklari aralashmaydi', () => {
    const vacation = leaderPeriod('QUARTER', '2026-11-03', quarters);
    expect(previousLeaderPeriod(vacation, quarters)).toEqual({ period: 'QUARTER', first: '2026-07-01', last: '2026-09-30' });
    expect(previousLeaderPeriod(leaderPeriod('QUARTER', '2027-02-15', null), null)).toEqual({ period: 'QUARTER', first: '2026-10-01', last: '2026-12-31' });
  });
});
