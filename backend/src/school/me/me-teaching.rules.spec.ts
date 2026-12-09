import { SchoolSubjectKey } from '@prisma/client';
import { teachingItems } from './me-teaching.rules';

const cls = (id: string, grade: number, letter: string) => ({ id, name: `${grade}-${letter}`, grade, letter });

describe('teachingItems (TZ U20: uy ishi formasi uchun sinf × fan)', () => {
  it('orders classes by grade and letter and lists distinct subjects in catalogue order', () => {
    const items = teachingItems(
      [cls('b', 8, 'B'), cls('a', 7, 'A')],
      [
        { classId: 'b', subject: SchoolSubjectKey.PHYSICS },
        { classId: 'b', subject: SchoolSubjectKey.MATH },
        { classId: 'b', subject: SchoolSubjectKey.MATH },
        { classId: 'a', subject: SchoolSubjectKey.ENGLISH },
      ],
      [],
    );

    expect(items).toEqual([
      { classId: 'a', className: '7-A', grade: 7, subjects: ['ENGLISH'], homeroom: false, anySubject: false },
      { classId: 'b', className: '8-B', grade: 8, subjects: ['MATH', 'PHYSICS'], homeroom: false, anySubject: false },
    ]);
  });

  it('a homeroom class allows any subject even without a teaching row', () => {
    expect(teachingItems([cls('a', 7, 'A')], [], ['a'])).toEqual([
      { classId: 'a', className: '7-A', grade: 7, subjects: [], homeroom: true, anySubject: true },
    ]);
  });

  it('a row without a subject or a PRIMARY row allows any subject (same rule as the server check)', () => {
    const items = teachingItems(
      [cls('p', 2, 'A'), cls('n', 9, 'C')],
      [
        { classId: 'p', subject: SchoolSubjectKey.PRIMARY },
        { classId: 'n', subject: null },
      ],
      [],
    );

    expect(items.map((i) => [i.className, i.subjects, i.anySubject])).toEqual([
      ['2-A', ['PRIMARY'], true],
      ['9-C', [], true],
    ]);
  });
});
