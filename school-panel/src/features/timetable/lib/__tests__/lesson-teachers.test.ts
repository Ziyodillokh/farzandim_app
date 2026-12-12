import { describe, expect, it } from 'vitest';

import type { BellPeriod, TimetableLessonView } from '@/data/contracts';
import { cellKey, setCell, toGrid } from '../grid';
import { teacherCells, unresolvedCount } from '../lesson-teachers';

const malika = { staffId: 'malika', fullName: 'Tosheva Malika', source: 'AUTO' as const };
const view = (weekday: 1 | 2, periodNo: number, subject: string, over: Partial<TimetableLessonView> = {}): TimetableLessonView => ({
  id: `l-${weekday}-${periodNo}`,
  weekday,
  periodNo,
  subject,
  room: null,
  teacherName: null,
  teacher: null,
  teacherPinned: false,
  ...over,
});
const periods: BellPeriod[] = [
  { no: 1, kind: 'LESSON', start: '08:00', end: '08:45' },
  { no: 1, kind: 'BREAK', start: '08:45', end: '08:55' },
  { no: 2, kind: 'LESSON', start: '08:55', end: '09:40' },
] as BellPeriod[];

describe('teacherCells', () => {
  const lessons = [view(1, 1, 'math', { teacher: malika }), view(1, 2, 'english', { teacherPinned: true }), view(2, 1, 'history')];

  it("saqlangan, qoralamada o'zgarmagan kataklar: dars id'si, o'qituvchi va qo'lda bog'langanmi", () => {
    const cells = teacherCells(lessons, toGrid(lessons));
    expect(cells[cellKey(1, 1)]).toEqual({ lessonId: 'l-1-1', teacher: malika, pinned: false });
    expect(cells[cellKey(1, 2)]).toEqual({ lessonId: 'l-1-2', teacher: null, pinned: true });
  });

  it("tahrirlangan yoki o'chirilgan katakda — yo'q (o'qituvchi saqlangandan keyin aniqlanadi)", () => {
    const edited = setCell(toGrid(lessons), 1, 1, { subject: 'algebra', room: '', teacherName: '', teacherStaffId: '' });
    const cleared = setCell(edited, 2, 1, null);
    const cells = teacherCells(lessons, cleared);
    expect(cells[cellKey(1, 1)]).toBeUndefined();
    expect(cells[cellKey(2, 1)]).toBeUndefined();
    expect(cells[cellKey(1, 2)]).toBeDefined();
  });
});

describe('unresolvedCount', () => {
  it("o'qituvchisi aniqlanmagan ko'rinadigan darslar; qo'lda «o'qituvchisiz» va smenada yo'q davr hisoblanmaydi", () => {
    const lessons = [view(1, 1, 'math', { teacher: malika }), view(1, 2, 'english'), view(2, 1, 'history', { teacherPinned: true }), view(2, 9, 'art')];
    expect(unresolvedCount(lessons, periods)).toBe(1);
  });
});
