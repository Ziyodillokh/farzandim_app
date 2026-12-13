import { assignmentIssues, bellLesson, byLessonStart, DayLessonsInput, LessonSlot, lessonsOfDay, lessonStates, weekDates } from './me-today.rules';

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

describe('lessonsOfDay («Bugun» va «Hafta» bir xil qoidasi)', () => {
  // 2026-10-19 — dushanba, 2026-10-25 — yakshanba.
  const MONDAY = '2026-10-19';
  const periods = [
    { no: 1, start: '08:00', end: '08:45', kind: 'LESSON' },
    { no: 2, start: '08:55', end: '09:40', kind: 'LESSON' },
  ];
  const classes = new Map([
    ['7a', { name: '7-A', shift: { weekdays: [1, 2, 3, 4, 5, 6], periods } }],
    ['8b', { name: '8-B', shift: { weekdays: [1, 2, 3, 4, 5], periods } }],
  ]);
  const slot = (id: string, classId: string, weekday: number, periodNo: number, teacher: string): LessonSlot & { teacher: string } => ({
    id,
    classId,
    weekday,
    periodNo,
    subject: 'Matematika',
    room: '201',
    teacher,
  });
  const lessons = [slot('l1', '7a', 1, 2, 'me'), slot('l2', '7a', 1, 1, 'me'), slot('l3', '8b', 1, 1, 'other'), slot('l4', '8b', 6, 1, 'me')];
  const input = (over: Partial<DayLessonsInput<(typeof lessons)[number]>> = {}): DayLessonsInput<(typeof lessons)[number]> => ({
    day: MONDAY,
    staffId: 'me',
    lessons,
    teacherOf: (l) => l.teacher,
    substitutes: new Map(),
    classes,
    holidays: new Map(),
    ...over,
  });

  it('own lessons of that weekday with period times from the class shift', () => {
    expect([...lessonsOfDay(input())].sort(byLessonStart)).toEqual([
      { lessonId: 'l2', classId: '7a', className: '7-A', subject: 'Matematika', room: '201', periodNo: 1, start: '08:00', end: '08:45' },
      { lessonId: 'l1', classId: '7a', className: '7-A', subject: 'Matematika', room: '201', periodNo: 2, start: '08:55', end: '09:40' },
    ]);
  });

  it('a substitute takes my lesson away; I get the one I cover, marked substitute', () => {
    const substitutes = new Map([
      ['7a:1', 'colleague'],
      ['8b:1', 'me'],
    ]);
    const result = lessonsOfDay(input({ substitutes })).sort(byLessonStart);
    expect(result.map((l) => [l.lessonId, l.substitute ?? false])).toEqual([
      ['l3', true],
      ['l1', false],
    ]);
  });

  it('covering my own lesson is not a substitution', () => {
    expect(lessonsOfDay(input({ substitutes: new Map([['7a:1', 'me']]) })).every((l) => l.substitute === undefined)).toBe(true);
  });

  it('holiday and the class day-off (shift weekday) give nothing; unknown period is skipped', () => {
    expect(lessonsOfDay(input({ holidays: new Map([[MONDAY, 'Bayram']]) }))).toEqual([]);
    // Shanba: 8-B smenasida yo'q.
    expect(lessonsOfDay(input({ day: '2026-10-24' }))).toEqual([]);
    const noPeriod = new Map([...classes, ['7a', { name: '7-A', shift: { weekdays: [1], periods: periods.slice(0, 1) } }]]);
    expect(lessonsOfDay(input({ classes: noPeriod })).map((l) => l.lessonId)).toEqual(['l2']);
  });
});

describe('weekDates', () => {
  it('Monday..Saturday; Sunday only when asked; crosses month boundaries', () => {
    expect(weekDates('2026-10-26', false)).toEqual(['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31']);
    expect(weekDates('2026-10-26', true).at(-1)).toBe('2026-11-01');
  });
});
