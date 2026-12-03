import { syncTeachingAssignments, TeachingSyncInput } from './teaching-sync';

const TODAY = '2026-12-04';
const YESTERDAY = '2026-12-03';

interface Row {
  id: string;
  staffId: string;
  classId: string;
  subject: string | null;
  startsOn: string;
  endsOn: string | null;
}

/** Ochiq yuklama filtri (tugamagan: `endsOn` yo'q yoki >= bugun) va yozuvlarni xotirada bajaradigan soxta baza. */
function fakeDb(rows: Row[]) {
  type OpenWhere = { staffId: string; OR: [{ endsOn: null }, { endsOn: { gte: string } }] };
  const isOpen = (r: Row, today: string) => r.endsOn === null || r.endsOn >= today;
  const findMany = jest.fn(async ({ where }: { where: OpenWhere }) =>
    rows
      .filter((r) => r.staffId === where.staffId && isOpen(r, where.OR[1].endsOn.gte))
      .map(({ id, classId, subject, startsOn, endsOn }) => ({ id, classId, subject, startsOn, endsOn })),
  );
  const updateMany = jest.fn(async () => ({ count: 0 }));
  const createMany = jest.fn(async () => ({ count: 0 }));
  return { db: { schoolTeachingAssignment: { findMany, updateMany, createMany } } as never, findMany, updateMany, createMany };
}

const input = (over: Partial<TeachingSyncInput>): TeachingSyncInput => ({
  schoolId: 's1',
  staffId: 't1',
  previousRole: 'TEACHER',
  role: 'TEACHER',
  classIds: [],
  actorStaffId: 'director',
  ...over,
});

const row = (id: string, classId: string, over: Partial<Row> = {}): Row => ({ id, staffId: 't1', classId, subject: null, startsOn: '2026-09-01', endsOn: null, ...over });

describe('syncTeachingAssignments', () => {
  it('creates an assignment (subject not set yet, starting today) for every class new to a teacher', async () => {
    const { db, createMany, updateMany } = fakeDb([row('a1', 'c-5a')]);

    await syncTeachingAssignments(db, input({ classIds: ['c-5a', 'c-6b'] }), TODAY);

    expect(createMany).toHaveBeenCalledWith({
      data: [{ schoolId: 's1', staffId: 't1', classId: 'c-6b', subject: null, startsOn: TODAY, createdById: 'director' }],
    });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('a class removed from the form ends only its subject-less (form-made) assignments; page-made subject rows stay', async () => {
    const { db, createMany, updateMany } = fakeDb([row('a1', 'c-5a'), row('a2', 'c-6b'), row('a3', 'c-6b', { subject: 'MATH' })]);

    await syncTeachingAssignments(db, input({ classIds: ['c-5a'] }), TODAY);

    expect(updateMany).toHaveBeenCalledWith({ where: { id: { in: ['a2'] } }, data: { endsOn: YESTERDAY } });
    expect(createMany).not.toHaveBeenCalled();
  });

  it('leaves the assignments alone when the list is unchanged', async () => {
    const { db, createMany, updateMany } = fakeDb([row('a1', 'c-5a')]);

    await syncTeachingAssignments(db, input({ classIds: ['c-5a'] }), TODAY);

    expect(updateMany).not.toHaveBeenCalled();
    expect(createMany).not.toHaveBeenCalled();
  });

  it('an ended or cancelled assignment does not cover the class (a fresh one is created); a future one does', async () => {
    const ended = fakeDb([row('old', 'c-5a', { endsOn: '2026-11-30' }), row('cancelled', 'c-5a', { startsOn: '2026-12-10', endsOn: '2026-12-05' })]);
    await syncTeachingAssignments(ended.db, input({ classIds: ['c-5a'] }), TODAY);
    expect(ended.createMany).toHaveBeenCalledWith({ data: [expect.objectContaining({ classId: 'c-5a', startsOn: TODAY })] });
    expect(ended.updateMany).not.toHaveBeenCalled();

    // «Dars yuklamasi»da kelgusi haftadan berilgan yuklama — sinf qamrab olingan: fansiz takror yaratilmaydi.
    const future = fakeDb([row('next', 'c-5a', { startsOn: '2026-12-10' })]);
    await syncTeachingAssignments(future.db, input({ classIds: ['c-5a'] }), TODAY);
    expect(future.createMany).not.toHaveBeenCalled();
    expect(future.updateMany).not.toHaveBeenCalled();
  });

  it('role change: to HOMEROOM keeps every assignment (homeroom staff may teach); to a non-teaching role ends them all', async () => {
    const homeroom = fakeDb([row('a1', 'c-5a'), row('a2', 'c-6b', { subject: 'MATH' })]);
    await syncTeachingAssignments(homeroom.db, input({ role: 'HOMEROOM', classIds: ['c-5a'] }), TODAY);
    expect(homeroom.updateMany).not.toHaveBeenCalled();
    expect(homeroom.createMany).not.toHaveBeenCalled();

    const duty = fakeDb([row('a1', 'c-5a'), row('a2', 'c-6b', { subject: 'MATH' })]);
    await syncTeachingAssignments(duty.db, input({ role: 'DUTY', classIds: [] }), TODAY);
    expect(duty.updateMany).toHaveBeenCalledWith({ where: { id: { in: ['a1', 'a2'] } }, data: { endsOn: YESTERDAY } });
    expect(duty.createMany).not.toHaveBeenCalled();
  });

  it('does nothing for a staff member who neither is nor was a TEACHER (homeroom binding is syncHomeroom)', async () => {
    const { db, findMany, createMany, updateMany } = fakeDb([row('a1', 'c-5a')]);

    await syncTeachingAssignments(db, input({ previousRole: 'HOMEROOM', role: 'HOMEROOM', classIds: ['c-6b'] }), TODAY);
    await syncTeachingAssignments(db, input({ previousRole: null, role: 'ADMIN' }), TODAY);

    expect(findMany).not.toHaveBeenCalled();
    expect(createMany).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('a new teacher gets an assignment for each listed class', async () => {
    const { db, createMany } = fakeDb([]);

    await syncTeachingAssignments(db, input({ previousRole: null, classIds: ['c-5a', 'c-6b'] }), TODAY);

    expect(createMany.mock.calls[0]).toEqual([
      {
        data: [
          expect.objectContaining({ classId: 'c-5a', startsOn: TODAY, subject: null }),
          expect.objectContaining({ classId: 'c-6b', startsOn: TODAY, subject: null }),
        ],
      },
    ]);
  });
});
