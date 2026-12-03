import { scopeOf, staffClassesOf } from './staff-scope';

const c7a = { id: 'c-7a', name: '7-A', grade: 7, letter: 'A' };
const c8b = { id: 'c-8b', name: '8-B', grade: 8, letter: 'B' };
const c10a = { id: 'c-10a', name: '10-A', grade: 10, letter: 'A' };

describe('staffClassesOf', () => {
  it('lists homeroom and teaching classes sorted by grade, with hats and distinct set subjects', () => {
    const row = {
      homeroomOf: [c7a],
      teachingAssignments: [
        { subject: 'PHYSICS' as const, class: c10a },
        { subject: 'MATH' as const, class: c8b },
        { subject: 'MATH' as const, class: c8b },
        { subject: null, class: c8b },
        { subject: 'ALGEBRA' as const, class: c7a },
      ],
    };
    expect(staffClassesOf(row)).toEqual([
      { id: 'c-7a', name: '7-A', hats: ['HOMEROOM', 'TEACHER'], subjects: ['ALGEBRA'] },
      { id: 'c-8b', name: '8-B', hats: ['TEACHER'], subjects: ['MATH'] },
      { id: 'c-10a', name: '10-A', hats: ['TEACHER'], subjects: ['PHYSICS'] },
    ]);
  });

  it('gives a homeroom-only class the HOMEROOM hat and no subjects', () => {
    expect(staffClassesOf({ homeroomOf: [c7a], teachingAssignments: [] })).toEqual([{ id: 'c-7a', name: '7-A', hats: ['HOMEROOM'], subjects: [] }]);
  });

  it('keeps a teaching class whose subject is not set yet (TEACHER hat, empty subjects)', () => {
    expect(staffClassesOf({ homeroomOf: [], teachingAssignments: [{ subject: null, class: c8b }] })).toEqual([
      { id: 'c-8b', name: '8-B', hats: ['TEACHER'], subjects: [] },
    ]);
  });

  it('orders subjects by the subject dictionary', () => {
    const row = { homeroomOf: [], teachingAssignments: [{ subject: 'PHYSICS' as const, class: c8b }, { subject: 'MATH' as const, class: c8b }] };
    expect(staffClassesOf(row)[0]!.subjects).toEqual(['MATH', 'PHYSICS']);
  });
});

describe('scopeOf', () => {
  it('works on the richer /me selection too (class ids only)', () => {
    const row = { homeroomOf: [c7a], teachingAssignments: [{ classId: 'c-8b', subject: null, class: c8b }, { classId: 'c-8b', subject: 'MATH' as const, class: c8b }] };
    expect(scopeOf(row)).toEqual({ teachingClassIds: ['c-8b'], homeroomClassIds: ['c-7a'] });
  });
});
