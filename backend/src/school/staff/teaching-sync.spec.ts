import { syncTeachingAssignments, TeachingSyncInput } from './teaching-sync';

const TODAY = '2026-12-04';
const YESTERDAY = '2026-12-03';

interface Row {
  id: string;
  staffId: string;
  classId: string;
  startsOn: string;
  endsOn: string | null;
}

/** Faol yuklama filtri (`activeTeachingWhere`) va yozuvlarni xotirada bajaradigan soxta baza. */
function fakeDb(rows: Row[]) {
  const isActive = (r: Row, today: string) => r.startsOn <= today && (r.endsOn === null || r.endsOn >= today);
  const findMany = jest.fn(async ({ where }: { where: { staffId: string; startsOn: { lte: string } } }) =>
    rows.filter((r) => r.staffId === where.staffId && isActive(r, where.startsOn.lte)).map(({ id, classId }) => ({ id, classId })),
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

const row = (id: string, classId: string, over: Partial<Row> = {}): Row => ({ id, staffId: 't1', classId, startsOn: '2026-09-01', endsOn: null, ...over });

describe('syncTeachingAssignments', () => {
  it('creates an assignment (subject not set yet, starting today) for every class new to a teacher', async () => {
    const { db, createMany, updateMany } = fakeDb([row('a1', 'c-5a')]);

    await syncTeachingAssignments(db, input({ classIds: ['c-5a', 'c-6b'] }), TODAY);

    expect(createMany).toHaveBeenCalledWith({
      data: [{ schoolId: 's1', staffId: 't1', classId: 'c-6b', subject: null, startsOn: TODAY, createdById: 'director' }],
    });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('ends every active assignment of a class removed from the list (yesterday, Tashkent)', async () => {
    const { db, createMany, updateMany } = fakeDb([row('a1', 'c-5a'), row('a2', 'c-6b'), row('a3', 'c-6b')]);

    await syncTeachingAssignments(db, input({ classIds: ['c-5a'] }), TODAY);

    expect(updateMany).toHaveBeenCalledWith({ where: { id: { in: ['a2', 'a3'] } }, data: { endsOn: YESTERDAY } });
    expect(createMany).not.toHaveBeenCalled();
  });

  it('leaves the assignments alone when the list is unchanged', async () => {
    const { db, createMany, updateMany } = fakeDb([row('a1', 'c-5a')]);

    await syncTeachingAssignments(db, input({ classIds: ['c-5a'] }), TODAY);

    expect(updateMany).not.toHaveBeenCalled();
    expect(createMany).not.toHaveBeenCalled();
  });

  it('does not count an ended or a future assignment as active: the class gets a fresh one', async () => {
    const { db, createMany, updateMany } = fakeDb([row('old', 'c-5a', { endsOn: '2026-11-30' }), row('next', 'c-5a', { startsOn: '2026-12-10' })]);

    await syncTeachingAssignments(db, input({ classIds: ['c-5a'] }), TODAY);

    expect(createMany).toHaveBeenCalledWith({ data: [expect.objectContaining({ classId: 'c-5a', startsOn: TODAY })] });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('ends all active assignments when the role changes away from TEACHER', async () => {
    const { db, createMany, updateMany } = fakeDb([row('a1', 'c-5a'), row('a2', 'c-6b')]);

    await syncTeachingAssignments(db, input({ role: 'HOMEROOM', classIds: ['c-5a'] }), TODAY);

    expect(updateMany).toHaveBeenCalledWith({ where: { id: { in: ['a1', 'a2'] } }, data: { endsOn: YESTERDAY } });
    expect(createMany).not.toHaveBeenCalled();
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
