import { EMPTY_COUNTS, addCount } from '../attendance/attendance-view';
import { countsAt, previousSchoolDay, rateDelta, sameClockOn, statusAt } from './leader-trend';

const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+05:00`);

describe('leader-trend (TZ U53, D03 «+1,2%»)', () => {
  it('holat o\'sha paytda: yozuv hali yo\'q — null; keyingi tuzatish — uning `from`i; tuzatish yo\'q — hozirgi holat', () => {
    const record = {
      createdAt: at('2026-10-19', '08:05'),
      status: 'PRESENT' as const,
      corrections: [
        { at: at('2026-10-19', '11:00'), from: 'LATE' as const },
        { at: at('2026-10-19', '09:30'), from: 'ABSENT' as const },
      ],
    };
    expect(statusAt(record, at('2026-10-19', '08:00'))).toBeNull();
    // Tuzatishlar tartibsiz kelsa ham — eng yaqin keyingisi.
    expect(statusAt(record, at('2026-10-19', '09:00'))).toBe('ABSENT');
    expect(statusAt(record, at('2026-10-19', '10:00'))).toBe('LATE');
    expect(statusAt(record, at('2026-10-19', '11:00'))).toBe('PRESENT');
    expect(statusAt({ ...record, corrections: [] }, at('2026-10-19', '08:05'))).toBe('PRESENT');
  });

  it('oldingi o\'quv kuni: dam olish va bayram o\'tkazib yuboriladi; 7 kundan uzoq — null', () => {
    const weekdays = [{ weekdays: [1, 2, 3, 4, 5] }];
    // 2026-10-19 — dushanba: oldingisi juma (16-oktabr).
    expect(previousSchoolDay('2026-10-19', weekdays, new Set())).toBe('2026-10-16');
    expect(previousSchoolDay('2026-10-20', weekdays, new Set())).toBe('2026-10-19');
    expect(previousSchoolDay('2026-10-20', weekdays, new Set(['2026-10-19']))).toBe('2026-10-16');
    // Ikki smena: biri shanba ham ishlaydi — shanba ham o'quv kuni.
    expect(previousSchoolDay('2026-10-19', [...weekdays, { weekdays: [1, 2, 3, 4, 5, 6] }], new Set())).toBe('2026-10-17');
    const vacation = new Set(['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16']);
    expect(previousSchoolDay('2026-10-19', weekdays, vacation)).toBeNull();
    expect(previousSchoolDay('2026-10-19', [], new Set())).toBeNull();
  });

  it('o\'sha soat boshqa kunda: Toshkent kuni boshidan bir xil masofa', () => {
    expect(sameClockOn('2026-10-16', '2026-10-19', at('2026-10-19', '09:17'))).toEqual(at('2026-10-16', '09:17'));
  });

  it('o\'sha paytdagi hisoblagichlar: yozuvsiz o\'quvchi — belgilanmagan', () => {
    const instant = at('2026-10-19', '09:00');
    const records = new Map([
      ['a', { createdAt: at('2026-10-19', '07:55'), status: 'PRESENT' as const, corrections: [] }],
      ['b', { createdAt: at('2026-10-19', '09:40'), status: 'LATE' as const, corrections: [] }],
      ['c', { createdAt: at('2026-10-19', '08:50'), status: 'PRESENT' as const, corrections: [{ at: at('2026-10-19', '10:00'), from: 'ABSENT' as const }] }],
    ]);
    expect(countsAt(['a', 'b', 'c', 'd'], records, instant)).toEqual({ ...EMPTY_COUNTS, present: 1, absent: 1, pending: 2, total: 4 });
  });

  it('farq — foiz punkti, bir xona; biror kunda hech kim belgilanmagan — null; -0 bo\'lmaydi', () => {
    const counts = (present: number, absent: number, pending = 0) => {
      let c = EMPTY_COUNTS;
      for (let i = 0; i < present; i += 1) c = addCount(c, 'PRESENT');
      for (let i = 0; i < absent; i += 1) c = addCount(c, 'ABSENT');
      for (let i = 0; i < pending; i += 1) c = addCount(c, null);
      return c;
    };
    // 618 / 648 (95,37%) va 594 / 630 (94,29%) → +1,1.
    expect(rateDelta(counts(618, 30), counts(594, 36))).toBe(1.1);
    expect(rateDelta(counts(594, 36), counts(618, 30))).toBe(-1.1);
    expect(rateDelta(counts(9, 1), counts(9, 1, 5))).toBe(0);
    expect(Object.is(rateDelta(counts(1, 2), counts(1, 2)), -0)).toBe(false);
    expect(rateDelta(counts(0, 0, 3), counts(5, 0))).toBeNull();
    expect(rateDelta(counts(5, 0), counts(0, 0, 3))).toBeNull();
  });
});
