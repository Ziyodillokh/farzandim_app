import { SchoolSubjectKey } from '@prisma/client';
import { lessonSubjectTarget, planTeachingSync, SubjectTarget, SyncLesson, SyncRow } from './timetable-teaching-sync';

const K = SchoolSubjectKey;
const TODAY = '2026-12-12';
const ARAB = { id: 'cs-arab', nameKey: 'arab tili' };

const target = (subject: string): SubjectTarget | null => {
  const r = lessonSubjectTarget(subject, [ARAB]);
  return r.kind === 'target' ? r.target : null;
};
const lesson = (subject: string, teacherStaffId: string | null): SyncLesson => ({ teacherStaffId, target: target(subject) });

let seq = 0;
const row = (staffId: string, subject: SchoolSubjectKey | null, extra: Partial<SyncRow> = {}): SyncRow => ({
  id: `row-${++seq}`,
  staffId,
  subject,
  customSubjectId: null,
  groupName: null,
  startsOn: '2026-09-01',
  endsOn: null,
  ...extra,
});

describe('lessonSubjectTarget', () => {
  it('maps timetable keys, aliases and Uzbek names to the catalogue subject with its broad cover set', () => {
    expect(lessonSubjectTarget('math', [])).toEqual({ kind: 'target', target: { subject: K.MATH, customSubjectId: null, coverKeys: [K.MATH, K.ALGEBRA, K.GEOMETRY] } });
    expect(lessonSubjectTarget('Algebra', [])).toEqual({ kind: 'target', target: { subject: K.ALGEBRA, customSubjectId: null, coverKeys: [K.ALGEBRA, K.MATH] } });
    expect(lessonSubjectTarget("Chaqiruvgacha tayyorgarlik", [])).toEqual({ kind: 'target', target: { subject: K.DEFENSE, customSubjectId: null, coverKeys: [K.DEFENSE] } });
    expect(lessonSubjectTarget('Oʻzbek tili', [])).toMatchObject({ target: { subject: K.UZBEK } });
  });

  it('school subjects by normalized name; unknown names need a new school subject; plain «Boshqa» never syncs', () => {
    expect(lessonSubjectTarget('Arab  Tili', [ARAB])).toEqual({ kind: 'target', target: { subject: K.OTHER, customSubjectId: 'cs-arab', coverKeys: [] } });
    expect(lessonSubjectTarget('  Robototexnika ', [ARAB])).toEqual({ kind: 'newCustom', name: 'Robototexnika', nameKey: 'robototexnika' });
    expect(lessonSubjectTarget('Boshqa', [])).toEqual({ kind: 'none' });
    expect(lessonSubjectTarget('other', [])).toEqual({ kind: 'none' });
  });
});

describe('planTeachingSync', () => {
  it('creates a missing whole-class assignment once per teacher and subject', () => {
    const plan = planTeachingSync({ lessons: [lesson('math', 'a'), lesson('math', 'a'), lesson('english', 'b')], open: [], today: TODAY });
    expect(plan).toEqual({
      create: [
        { staffId: 'a', subject: K.MATH, customSubjectId: null },
        { staffId: 'b', subject: K.ENGLISH, customSubjectId: null },
      ],
      end: [],
    });
  });

  it('existing coverage: PRIMARY covers every subject, ALGEBRA covers a «math» lesson, a future row counts too', () => {
    const open = [row('p', K.PRIMARY), row('a', K.ALGEBRA), row('c', K.CHEMISTRY, { startsOn: '2027-01-10' })];
    const plan = planTeachingSync({ lessons: [lesson('math', 'p'), lesson('native', 'p'), lesson('math', 'a'), lesson('chemistry', 'c')], open, today: TODAY });
    expect(plan.create).toEqual([]);
  });

  it('a lesson without an explicit teacher or with an unsyncable subject creates nothing', () => {
    const plan = planTeachingSync({ lessons: [lesson('math', null), lesson('Boshqa', 'a')], open: [], today: TODAY });
    expect(plan).toEqual({ create: [], end: [] });
  });

  it('replaced teacher: the old whole-class row ends when every lesson of the subject names someone else', () => {
    const old = row('a', K.MATH);
    const plan = planTeachingSync({ lessons: [lesson('math', 'b'), lesson('Algebra', 'b')], open: [old], today: TODAY });
    expect(plan).toEqual({ create: [{ staffId: 'b', subject: K.MATH, customSubjectId: null }, { staffId: 'b', subject: K.ALGEBRA, customSubjectId: null }], end: [old.id] });
  });

  it('keeps a row while any relevant lesson has no explicit teacher, or the teacher still appears', () => {
    const a = row('a', K.MATH);
    expect(planTeachingSync({ lessons: [lesson('math', 'b'), lesson('math', null)], open: [a], today: TODAY }).end).toEqual([]);
    expect(planTeachingSync({ lessons: [lesson('math', 'b'), lesson('Geometriya', 'a')], open: [a], today: TODAY }).end).toEqual([]);
  });

  it('keeps rows the timetable does not define: other subjects, groups, future, PRIMARY, unset and plain OTHER', () => {
    const open = [
      row('a', K.PHYSICS),
      row('a', K.MATH, { groupName: '1-guruh' }),
      row('a', K.MATH, { startsOn: '2027-01-10' }),
      row('a', K.PRIMARY),
      row('a', null),
      row('a', K.OTHER),
    ];
    const plan = planTeachingSync({ lessons: [lesson('math', 'b')], open, today: TODAY });
    expect(plan.end).toEqual([]);
  });

  it('ended or cancelled rows are not open: they neither cover nor end', () => {
    const ended = row('b', K.MATH, { endsOn: '2026-12-01' });
    const cancelled = row('b', K.MATH, { startsOn: '2026-12-20', endsOn: '2026-12-19' });
    const plan = planTeachingSync({ lessons: [lesson('math', 'b')], open: [ended, cancelled], today: TODAY });
    expect(plan).toEqual({ create: [{ staffId: 'b', subject: K.MATH, customSubjectId: null }], end: [] });
  });

  it('school subjects: created, covered and ended by their own id only', () => {
    const arabA = row('a', K.OTHER, { customSubjectId: 'cs-arab' });
    const other = row('a', K.OTHER, { customSubjectId: 'cs-chess' });
    expect(planTeachingSync({ lessons: [lesson('Arab tili', 'a')], open: [arabA], today: TODAY })).toEqual({ create: [], end: [] });
    expect(planTeachingSync({ lessons: [lesson('Arab tili', 'b')], open: [arabA, other], today: TODAY })).toEqual({
      create: [{ staffId: 'b', subject: K.OTHER, customSubjectId: 'cs-arab' }],
      end: [arabA.id],
    });
  });
});
