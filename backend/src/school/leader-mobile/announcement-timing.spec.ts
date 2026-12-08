import { breakMinute } from './announcement-timing';

const periods = (spec: Array<[string, string, 'LESSON' | 'BREAK']>) => spec.map(([start, end, kind], i) => ({ no: Math.floor(i / 2) + 1, start, end, kind }));
const morning = {
  id: 's1', start: '08:00', end: '10:30', weekdays: [1, 2, 3, 4, 5, 6],
  periods: periods([['08:00', '08:45', 'LESSON'], ['08:45', '08:55', 'BREAK'], ['08:55', '09:40', 'LESSON'], ['09:40', '10:00', 'BREAK'], ['10:00', '10:30', 'LESSON']]),
};
const afternoon = {
  id: 's2', start: '09:30', end: '11:00', weekdays: [1, 2, 3, 4, 5, 6],
  periods: periods([['09:30', '09:50', 'LESSON'], ['09:50', '10:05', 'BREAK'], ['10:05', '11:00', 'LESSON']]),
};
const TUE = '2026-10-20';
const SUN = '2026-10-25';
const min = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

describe("breakMinute (TZ U56: sukut bo'yicha tanaffusda)", () => {
  it("dars paytida — joriy dars tugashi; tanaffus yoki darsdan tashqari — hozir (null)", () => {
    expect(breakMinute([morning], TUE, min('08:10'), [])).toBe(min('08:45'));
    expect(breakMinute([morning], TUE, min('08:50'), [])).toBeNull();
    expect(breakMinute([morning], TUE, min('07:30'), [])).toBeNull();
    expect(breakMinute([morning], TUE, min('12:00'), [])).toBeNull();
  });

  it("bir nechta smena: birorta auditoriya sinfi ham darsda bo'lmagan birinchi daqiqa", () => {
    // 09:35: 1-smena 09:40 gacha darsda, 2-smena 09:50 gacha — 09:50 da ikkalasi ham tanaffusda.
    expect(breakMinute([morning, afternoon], TUE, min('09:35'), [])).toBe(min('09:50'));
    // 09:55: 1-smena tanaffusda, 2-smena ham tanaffusda (09:50–10:05).
    expect(breakMinute([morning, afternoon], TUE, min('09:55'), [])).toBeNull();
  });

  it("dam olish kuni va bayram — hozir", () => {
    expect(breakMinute([morning], SUN, min('08:10'), [])).toBeNull();
    expect(breakMinute([morning], TUE, min('08:10'), [{ date: TUE }])).toBeNull();
    expect(breakMinute([], TUE, min('08:10'), [])).toBeNull();
  });
});
