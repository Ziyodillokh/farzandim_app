import { describe, expect, it } from 'vitest';

import { ServiceError, type TimetableLessonView } from '@/data/contracts';
import { dayParts, lessonsOnDate, substitutionFieldError, takenPeriods } from '../substitutions';

const view = (weekday: TimetableLessonView['weekday'], periodNo: number, subject = 'math'): TimetableLessonView => ({
  id: `l-${weekday}-${periodNo}`,
  weekday,
  periodNo,
  subject,
  room: null,
  teacherName: null,
  teacher: null,
  teacherPinned: false,
});

describe('lessonsOnDate', () => {
  const lessons = [view(1, 3), view(1, 1, 'english'), view(2, 1)];

  it('sananing hafta kunidagi darslar, raqam bo\'yicha (2026-10-12 — dushanba)', () => {
    expect(lessonsOnDate(lessons, '2026-10-12').map((l) => l.periodNo)).toEqual([1, 3]);
    expect(lessonsOnDate(lessons, '2026-10-13').map((l) => l.id)).toEqual(['l-2-1']);
  });

  it('bo\'sh yoki noto\'g\'ri sana, darssiz kun — bo\'sh ro\'yxat', () => {
    expect(lessonsOnDate(lessons, '')).toEqual([]);
    expect(lessonsOnDate(lessons, '2026-02-31')).toEqual([]);
    expect(lessonsOnDate(lessons, '2026-10-18')).toEqual([]);
  });
});

describe('takenPeriods / dayParts', () => {
  it('faqat shu sanadagi o\'rinbosari bor darslar', () => {
    const items = [
      { date: '2026-10-13', periodNo: 1 },
      { date: '2026-10-13', periodNo: 4 },
      { date: '2026-10-14', periodNo: 2 },
    ];
    expect([...takenPeriods(items, '2026-10-13')]).toEqual([1, 4]);
    expect(takenPeriods(items, '2026-10-15').size).toBe(0);
  });

  it('kun.oy va ISO hafta kuni', () => {
    expect(dayParts('2026-10-12')).toEqual({ dayMonth: '12.10', weekday: 1 });
    expect(dayParts('2026-11-01')).toEqual({ dayMonth: '01.11', weekday: 7 });
  });
});

describe('substitutionFieldError', () => {
  it('backend kalitlari maydonga tushadi', () => {
    expect(substitutionFieldError(new ServiceError('VALIDATION', 'date: errors.substitution.outOfRange'))).toEqual({ field: 'date', key: 'errors.substitution.outOfRange' });
    expect(substitutionFieldError(new ServiceError('VALIDATION', 'date: errors.substitution.notSchoolDay'))).toEqual({ field: 'date', key: 'errors.substitution.notSchoolDay' });
    expect(substitutionFieldError(new ServiceError('VALIDATION', 'periodNo: errors.substitution.noLesson'))).toEqual({ field: 'periodNo', key: 'errors.substitution.noLesson' });
    expect(substitutionFieldError(new ServiceError('VALIDATION', 'staffId: errors.substitution.staff'))).toEqual({ field: 'staffId', key: 'errors.substitution.staff' });
    expect(substitutionFieldError(new ServiceError('VALIDATION', 'date: errors.form.invalidDate'))).toEqual({ field: 'date', key: 'errors.form.invalidDate' });
  });

  it('noma\'lum maydon/kalit, boshqa kod yoki oddiy xato — null', () => {
    expect(substitutionFieldError(new ServiceError('VALIDATION', 'classId: errors.form.required'))).toBeNull();
    expect(substitutionFieldError(new ServiceError('VALIDATION', 'periodNo: errors.form.invalidPeriod'))).toBeNull();
    expect(substitutionFieldError(new ServiceError('VALIDATION', 'HTTP 400'))).toBeNull();
    expect(substitutionFieldError(new ServiceError('CONFLICT', 'date: errors.substitution.outOfRange'))).toBeNull();
    expect(substitutionFieldError(new Error('date: errors.substitution.outOfRange'))).toBeNull();
  });
});
