import { defaultDueDate } from './assignment-due';

// 2026-10-20 — seshanba. Smena: dushanba–shanba.
const TUESDAY = '2026-10-20';
const shift = { weekdays: [1, 2, 3, 4, 5, 6] };
const lesson = (weekday: number, subject: string) => ({ weekday, subject });

describe('defaultDueDate', () => {
  it("the subject's next lesson after today (not today itself)", () => {
    const lessons = [lesson(2, 'math'), lesson(4, 'math'), lesson(3, 'english')];
    expect(defaultDueDate({ today: TUESDAY, shift, holidays: [], lessons, subject: 'MATH' })).toBe('2026-10-22');
  });

  it('the subject key matches timetable names and keys (algebra counts for MATH; ENGLISH for «Ingliz tili»)', () => {
    expect(defaultDueDate({ today: TUESDAY, shift, holidays: [], lessons: [lesson(5, 'algebra')], subject: 'MATH' })).toBe('2026-10-23');
    expect(defaultDueDate({ today: TUESDAY, shift, holidays: [], lessons: [lesson(1, 'Ingliz tili')], subject: 'ENGLISH' })).toBe('2026-10-26');
  });

  it('skips holidays and days the shift does not work; no lesson in two weeks — the next school day', () => {
    const lessons = [lesson(4, 'math')];
    expect(defaultDueDate({ today: TUESDAY, shift, holidays: [{ date: '2026-10-22' }], lessons, subject: 'MATH' })).toBe('2026-10-29');
    expect(defaultDueDate({ today: TUESDAY, shift, holidays: [{ date: '2026-10-21' }], lessons: [], subject: 'PHYSICS' })).toBe('2026-10-22');
    expect(defaultDueDate({ today: '2026-10-24', shift: { weekdays: [1, 2, 3, 4, 5] }, holidays: [], lessons: [], subject: null })).toBe('2026-10-26');
  });
});
