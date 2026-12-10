import { leaderPeriod } from './leader-period';
import { attendanceTrend, rateTenths } from './leader-report-trend';

describe("attendanceTrend — o'rtacha davomat oldingi teng davrga nisbatan (TZ U61)", () => {
  const previousWeek = leaderPeriod('WEEK', '2026-11-30', []);

  it('foiz 0,1 aniqlikda; yozuv yo\'q — null', () => {
    expect(rateTenths({ attended: 943, decided: 1000 })).toBe(94.3);
    expect(rateTenths({ attended: 2, decided: 3 })).toBe(66.7);
    expect(rateTenths({ attended: 0, decided: 0 })).toBeNull();
  });

  it("farq — ekrandagi ikki foizning ayirmasi (o'sish musbat, pasayish manfiy)", () => {
    expect(attendanceTrend({ attended: 943, decided: 1000 }, { period: previousWeek, counts: { attended: 931, decided: 1000 } })).toEqual({
      rate: 94.3,
      previous: { period: 'WEEK', first: '2026-11-30', last: '2026-12-06', rate: 93.1 },
      delta: 1.2,
    });
    expect(attendanceTrend({ attended: 2, decided: 3 }, { period: previousWeek, counts: { attended: 3, decided: 4 } })?.delta).toBe(-8.3);
  });

  it("teng — 0 (manfiy nol emas)", () => {
    const trend = attendanceTrend({ attended: 9, decided: 10 }, { period: previousWeek, counts: { attended: 90, decided: 100 } });
    expect(Object.is(trend?.delta, 0)).toBe(true);
  });

  it("oldingi davrda yozuv yo'q yoki davr yo'q — farq null, joriy foiz qoladi", () => {
    expect(attendanceTrend({ attended: 9, decided: 10 }, { period: previousWeek, counts: { attended: 0, decided: 0 } })).toEqual({
      rate: 90,
      previous: { ...previousWeek, rate: null },
      delta: null,
    });
    expect(attendanceTrend({ attended: 9, decided: 10 }, null)).toEqual({ rate: 90, previous: null, delta: null });
  });

  it("joriy davrda yozuv yo'q — solishtirish yo'q", () => {
    expect(attendanceTrend({ attended: 0, decided: 0 }, { period: previousWeek, counts: { attended: 9, decided: 10 } })).toBeNull();
  });
});
