import {
  compareTeachingRows,
  endingDate,
  findDuplicate,
  isCancelled,
  isTeachingActive,
  isTeachingOpen,
  needsDuplicateCheck,
  sameTeachingKey,
  spansOverlap,
  teachingChanges,
  TeachingRowLike,
  toTeachingView,
} from './teaching-rules';

const TODAY = '2026-12-04';

const row = (id: string, over: Partial<TeachingRowLike> = {}): TeachingRowLike => ({
  id,
  staffId: 't1',
  classId: 'c-7a',
  subject: 'MATH',
  customSubjectId: null,
  groupName: null,
  startsOn: '2026-09-01',
  endsOn: null,
  createdAt: new Date('2026-09-01T03:00:00Z'),
  staff: { fullName: 'Rasulov Botir', role: 'TEACHER' },
  class: { name: '7-A', grade: 7, letter: 'A' },
  customSubject: null,
  ...over,
});

describe('isTeachingActive', () => {
  it('is active from startsOn through endsOn inclusive, open-ended when endsOn is null', () => {
    expect(isTeachingActive({ startsOn: TODAY, endsOn: null }, TODAY)).toBe(true);
    expect(isTeachingActive({ startsOn: '2026-09-01', endsOn: TODAY }, TODAY)).toBe(true);
  });

  it('is not active before it starts or after it ended', () => {
    expect(isTeachingActive({ startsOn: '2026-12-05', endsOn: null }, TODAY)).toBe(false);
    expect(isTeachingActive({ startsOn: '2026-09-01', endsOn: '2026-12-03' }, TODAY)).toBe(false);
  });
});

describe('isTeachingOpen (list filter status=active)', () => {
  it('keeps current and future assignments', () => {
    expect(isTeachingOpen({ startsOn: '2026-09-01', endsOn: null }, TODAY)).toBe(true);
    expect(isTeachingOpen({ startsOn: '2026-09-01', endsOn: TODAY }, TODAY)).toBe(true);
    expect(isTeachingOpen({ startsOn: '2027-01-10', endsOn: null }, TODAY)).toBe(true);
  });

  it('drops ended and cancelled assignments', () => {
    expect(isTeachingOpen({ startsOn: '2026-09-01', endsOn: '2026-12-03' }, TODAY)).toBe(false);
    expect(isTeachingOpen({ startsOn: '2027-01-10', endsOn: TODAY }, TODAY)).toBe(false);
  });
});

describe('endingDate («Yakunlash»)', () => {
  it('ends an open assignment yesterday — current and future alike', () => {
    expect(endingDate({ startsOn: '2026-09-01', endsOn: null }, TODAY)).toBe('2026-12-03');
    expect(endingDate({ startsOn: '2026-09-01', endsOn: '2027-05-25' }, TODAY)).toBe('2026-12-03');
    expect(endingDate({ startsOn: '2026-12-10', endsOn: null }, TODAY)).toBe('2026-12-03');
  });

  it('keeps an already ended or cancelled assignment unchanged', () => {
    expect(endingDate({ startsOn: '2026-09-01', endsOn: '2026-11-30' }, TODAY)).toBe('2026-11-30');
    expect(endingDate({ startsOn: '2026-12-10', endsOn: '2026-12-05' }, TODAY)).toBe('2026-12-05');
  });
});

describe('isCancelled / spansOverlap', () => {
  it('treats an end before the start as cancelled (never active)', () => {
    expect(isCancelled({ startsOn: '2026-12-10', endsOn: '2026-12-09' })).toBe(true);
    expect(isCancelled({ startsOn: '2026-12-10', endsOn: '2026-12-10' })).toBe(false);
    expect(isCancelled({ startsOn: '2026-12-10', endsOn: null })).toBe(false);
  });

  it('overlaps when the spans share at least one day', () => {
    expect(spansOverlap({ startsOn: '2026-09-01', endsOn: null }, { startsOn: TODAY, endsOn: null })).toBe(true);
    expect(spansOverlap({ startsOn: '2026-09-01', endsOn: TODAY }, { startsOn: TODAY, endsOn: null })).toBe(true);
    expect(spansOverlap({ startsOn: '2027-01-10', endsOn: null }, { startsOn: TODAY, endsOn: null })).toBe(true);
  });

  it('does not overlap a span that ended before the other starts, nor a cancelled span', () => {
    expect(spansOverlap({ startsOn: '2026-09-01', endsOn: '2026-12-03' }, { startsOn: TODAY, endsOn: null })).toBe(false);
    expect(spansOverlap({ startsOn: '2027-01-10', endsOn: '2027-01-09' }, { startsOn: TODAY, endsOn: null })).toBe(false);
    expect(spansOverlap({ startsOn: TODAY, endsOn: null }, { startsOn: '2026-09-01', endsOn: '2026-12-03' })).toBe(false);
  });
});

describe('sameTeachingKey', () => {
  it('compares staff, class, subject and group (group null-safe and case-insensitive)', () => {
    expect(sameTeachingKey(row('a'), row('b'))).toBe(true);
    expect(sameTeachingKey(row('a', { groupName: '1-guruh' }), row('b', { groupName: '1-Guruh' }))).toBe(true);
    expect(sameTeachingKey(row('a', { groupName: null }), row('b', { groupName: '1-guruh' }))).toBe(false);
    expect(sameTeachingKey(row('a'), row('b', { subject: 'ALGEBRA' }))).toBe(false);
    expect(sameTeachingKey(row('a', { subject: null }), row('b', { subject: null }))).toBe(true);
    expect(sameTeachingKey(row('a'), row('b', { classId: 'c-8b' }))).toBe(false);
    expect(sameTeachingKey(row('a'), row('b', { staffId: 't2' }))).toBe(false);
  });

  it("tells the school's own subjects apart (same custom subject — same key)", () => {
    const arabic = { subject: 'OTHER' as const, customSubjectId: 'cs-arabic' };
    expect(sameTeachingKey(row('a', arabic), row('b', arabic))).toBe(true);
    expect(sameTeachingKey(row('a', arabic), row('b', { ...arabic, customSubjectId: 'cs-robotics' }))).toBe(false);
    expect(sameTeachingKey(row('a', arabic), row('b', { ...arabic, customSubjectId: null }))).toBe(false);
  });
});

describe('findDuplicate', () => {
  const candidate = { staffId: 't1', classId: 'c-7a', subject: 'MATH' as const, customSubjectId: null, groupName: null, startsOn: TODAY, endsOn: null };

  it('finds an active or future assignment with the same key', () => {
    expect(findDuplicate(candidate, [row('active')])?.id).toBe('active');
    expect(findDuplicate(candidate, [row('future', { startsOn: '2027-01-10' })])?.id).toBe('future');
    expect(findDuplicate(candidate, [row('endsToday', { endsOn: TODAY })])?.id).toBe('endsToday');
  });

  it('ignores ended, cancelled, differently keyed rows and the row itself', () => {
    const rows = [
      row('ended', { endsOn: '2026-12-03' }),
      row('cancelled', { startsOn: '2027-01-10', endsOn: '2027-01-09' }),
      row('group', { groupName: '1-guruh' }),
      row('subject', { subject: 'PHYSICS' }),
    ];
    expect(findDuplicate(candidate, rows)).toBeUndefined();
    expect(findDuplicate({ ...candidate, id: 'self' }, [row('self')])).toBeUndefined();
  });

  it("a different school subject is not a duplicate, the same one is", () => {
    const arabic = { ...candidate, subject: 'OTHER' as const, customSubjectId: 'cs-arabic' };
    expect(findDuplicate(arabic, [row('robotics', { subject: 'OTHER', customSubjectId: 'cs-robotics' })])).toBeUndefined();
    expect(findDuplicate(arabic, [row('arabic', { subject: 'OTHER', customSubjectId: 'cs-arabic' })])?.id).toBe('arabic');
  });
});

describe('teachingChanges', () => {
  const before = row('a', { subject: null });

  it('keeps only the fields that were sent and differ', () => {
    expect(teachingChanges(before, {})).toEqual({});
    expect(teachingChanges(before, { subject: 'MATH', groupName: null, endsOn: null })).toEqual({ subject: 'MATH' });
    expect(teachingChanges(before, { groupName: '2-guruh', endsOn: '2026-12-03' })).toEqual({ groupName: '2-guruh', endsOn: '2026-12-03' });
  });

  it('can clear an end date and unset a subject', () => {
    expect(teachingChanges(row('a', { endsOn: '2026-12-03' }), { endsOn: null })).toEqual({ endsOn: null });
    expect(teachingChanges(row('a'), { subject: null })).toEqual({ subject: null });
  });

  it("a school subject id makes the subject OTHER (also when subject is not sent)", () => {
    expect(teachingChanges(row('a'), { customSubjectId: 'cs-arabic' })).toEqual({ subject: 'OTHER', customSubjectId: 'cs-arabic' });
    expect(teachingChanges(before, { subject: 'OTHER', customSubjectId: 'cs-arabic' })).toEqual({ subject: 'OTHER', customSubjectId: 'cs-arabic' });
    const arabic = row('a', { subject: 'OTHER', customSubjectId: 'cs-arabic' });
    expect(teachingChanges(arabic, { customSubjectId: 'cs-robotics' })).toEqual({ customSubjectId: 'cs-robotics' });
    expect(teachingChanges(arabic, { customSubjectId: 'cs-arabic' })).toEqual({});
  });

  it('a catalogue subject or "not set" drops the school subject; plain OTHER keeps it unless null is sent', () => {
    const arabic = row('a', { subject: 'OTHER', customSubjectId: 'cs-arabic' });
    expect(teachingChanges(arabic, { subject: 'MATH' })).toEqual({ subject: 'MATH', customSubjectId: null });
    expect(teachingChanges(arabic, { subject: null })).toEqual({ subject: null, customSubjectId: null });
    expect(teachingChanges(arabic, { subject: 'OTHER' })).toEqual({});
    expect(teachingChanges(arabic, { subject: 'OTHER', customSubjectId: null })).toEqual({ customSubjectId: null });
    expect(teachingChanges(arabic, { groupName: '1-guruh' })).toEqual({ groupName: '1-guruh' });
  });
});

describe('needsDuplicateCheck', () => {
  it('checks when the subject (school subject too) or group changes', () => {
    expect(needsDuplicateCheck(row('a', { subject: null }), row('a'))).toBe(true);
    expect(needsDuplicateCheck(row('a'), row('a', { groupName: '1-guruh' }))).toBe(true);
    expect(needsDuplicateCheck(row('a', { subject: 'OTHER', customSubjectId: 'x' }), row('a', { subject: 'OTHER', customSubjectId: 'y' }))).toBe(true);
  });

  it('checks when the span grows (end removed or moved later), not when it shrinks', () => {
    const ended = row('a', { endsOn: '2026-12-03' });
    expect(needsDuplicateCheck(ended, row('a', { endsOn: null }))).toBe(true);
    expect(needsDuplicateCheck(ended, row('a', { endsOn: '2026-12-31' }))).toBe(true);
    expect(needsDuplicateCheck(row('a'), row('a', { endsOn: '2026-12-03' }))).toBe(false);
    expect(needsDuplicateCheck(ended, row('a', { endsOn: '2026-11-30' }))).toBe(false);
  });
});

describe('compareTeachingRows', () => {
  it('sorts by class (grade, letter), then subject with unset first, then staff name', () => {
    const rows = [
      row('8b-math', { class: { name: '8-B', grade: 8, letter: 'B' } }),
      row('7a-physics', { subject: 'PHYSICS' }),
      row('7a-math-zokirov', { staff: { fullName: 'Zokirov Anvar', role: 'TEACHER' } }),
      row('7a-math-aliyeva', { staff: { fullName: 'Aliyeva Nodira', role: 'HOMEROOM' } }),
      row('7a-unset', { subject: null }),
      row('10a-math', { class: { name: '10-A', grade: 10, letter: 'A' } }),
      row('7b-math', { class: { name: '7-B', grade: 7, letter: 'B' } }),
    ];
    expect([...rows].sort(compareTeachingRows).map((r) => r.id)).toEqual([
      '7a-unset',
      '7a-math-aliyeva',
      '7a-math-zokirov',
      '7a-physics',
      '7b-math',
      '8b-math',
      '10a-math',
    ]);
  });

  it("orders the school's own subjects (OTHER) by name", () => {
    const other = (id: string, name: string) => row(id, { subject: 'OTHER', customSubjectId: id, customSubject: { name } });
    const rows = [other('robotics', 'Robototexnika'), other('arabic', 'Arab tili'), row('math')];
    expect([...rows].sort(compareTeachingRows).map((r) => r.id)).toEqual(['math', 'arabic', 'robotics']);
  });
});

describe('toTeachingView', () => {
  it('flattens staff and class names, marks activity for today and serialises createdAt', () => {
    expect(toTeachingView(row('a', { groupName: '1-guruh' }), TODAY)).toEqual({
      id: 'a',
      staffId: 't1',
      staffName: 'Rasulov Botir',
      staffRole: 'TEACHER',
      classId: 'c-7a',
      className: '7-A',
      subject: 'MATH',
      customSubjectId: null,
      subjectName: null,
      groupName: '1-guruh',
      startsOn: '2026-09-01',
      endsOn: null,
      active: true,
      createdAt: '2026-09-01T03:00:00.000Z',
    });
    expect(toTeachingView(row('b', { endsOn: '2026-12-03' }), TODAY).active).toBe(false);
  });

  it("exposes the school subject's id and name", () => {
    const view = toTeachingView(row('a', { subject: 'OTHER', customSubjectId: 'cs-arabic', customSubject: { name: 'Arab tili' } }), TODAY);
    expect(view).toMatchObject({ subject: 'OTHER', customSubjectId: 'cs-arabic', subjectName: 'Arab tili' });
  });
});
