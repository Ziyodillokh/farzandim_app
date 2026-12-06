import { assignmentIssues, bellLesson, lessonStates } from './me-today.rules';

const at = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const lesson = (start: string, end: string, periodNo: number) => ({ start, end, periodNo });

describe('lessonStates', () => {
  const day = [lesson('10:45', '11:30', 4), lesson('08:00', '08:45', 1), lesson('08:55', '09:40', 2)];

  it('sorts by start; DONE / NOW / NEXT (only one) / LATER', () => {
    expect(lessonStates(day, at('09:00')).map((l) => [l.periodNo, l.state])).toEqual([
      [1, 'DONE'],
      [2, 'NOW'],
      [4, 'NEXT'],
    ]);
    expect(lessonStates(day, at('07:30')).map((l) => l.state)).toEqual(['NEXT', 'LATER', 'LATER']);
    expect(lessonStates(day, at('08:50')).map((l) => l.state)).toEqual(['DONE', 'NEXT', 'LATER']);
    expect(lessonStates(day, at('12:00')).map((l) => l.state)).toEqual(['DONE', 'DONE', 'DONE']);
  });

  it('boundaries: start is NOW, end is DONE', () => {
    expect(lessonStates([lesson('08:00', '08:45', 1)], at('08:00'))[0].state).toBe('NOW');
    expect(lessonStates([lesson('08:00', '08:45', 1)], at('08:45'))[0].state).toBe('DONE');
  });
});

describe('bellLesson', () => {
  const states = (...list: Array<[string, 'DONE' | 'NOW' | 'NEXT' | 'LATER']>) => list.map(([classId, state]) => ({ classId, state }));

  it('the lesson now, else the next one, else the last finished; none — undefined', () => {
    expect(bellLesson(states(['a', 'DONE'], ['b', 'NOW'], ['c', 'NEXT']))?.classId).toBe('b');
    expect(bellLesson(states(['a', 'DONE'], ['b', 'NEXT'], ['c', 'LATER']))?.classId).toBe('b');
    expect(bellLesson(states(['a', 'DONE'], ['b', 'DONE']))?.classId).toBe('b');
    expect(bellLesson([])).toBeUndefined();
  });
});

describe('assignmentIssues', () => {
  const math = { classId: 'c8b', className: '8-B', subject: 'MATH' as const };
  const physics = { classId: 'c8b', className: '8-B', subject: 'PHYSICS' as const };
  const unset = { classId: 'c7a', className: '7-A', subject: null };

  it('an assignment with a matching lesson of mine is fine; one without — an issue', () => {
    const issues = assignmentIssues([math, physics], [{ classId: 'c8b', subject: 'math' }]);
    expect(issues).toEqual([{ kind: 'ASSIGNMENT_WITHOUT_LESSONS', classId: 'c8b', className: '8-B', subject: 'PHYSICS' }]);
  });

  it('a lesson in another class does not cover the assignment', () => {
    expect(assignmentIssues([math], [{ classId: 'c7a', subject: 'math' }])).toHaveLength(1);
  });

  it('an assignment without a subject is covered by any lesson of mine in that class', () => {
    expect(assignmentIssues([unset], [{ classId: 'c7a', subject: 'Robototexnika' }])).toEqual([]);
    expect(assignmentIssues([unset], [])).toEqual([{ kind: 'ASSIGNMENT_WITHOUT_LESSONS', classId: 'c7a', className: '7-A', subject: null }]);
  });

  it('a lesson of mine with an unrecognised subject covers any assignment of mine in that class', () => {
    expect(assignmentIssues([physics], [{ classId: 'c8b', subject: 'Chet tili (guruh)' }])).toEqual([]);
    expect(assignmentIssues([physics], [{ classId: 'c8b', subject: 'english' }])).toHaveLength(1);
  });

  it('a PRIMARY (class teacher) assignment is covered by any lesson of mine in that class', () => {
    const primary = { classId: 'c1a', className: '1-A', subject: 'PRIMARY' as const };
    expect(assignmentIssues([primary], [{ classId: 'c1a', subject: 'math' }])).toEqual([]);
    expect(assignmentIssues([primary], [{ classId: 'c8b', subject: 'math' }])).toHaveLength(1);
  });

  it('duplicate assignment rows give one issue', () => {
    expect(assignmentIssues([physics, physics], [])).toHaveLength(1);
  });
});
