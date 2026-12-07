import { demoPurgeOrder, PurgeModel } from './demo-purge';

const model = (name: string, fields: PurgeModel['fields']): PurgeModel => ({ name, fields });
const scalar = (name: string) => ({ name, kind: 'scalar' });
const relation = (type: string, onDelete?: string) => ({ name: type.toLowerCase(), kind: 'object', type, relationFromFields: ['x'], relationOnDelete: onDelete });

describe('demoPurgeOrder', () => {
  it('schoolId li modellar, saqlanadiganlarsiz; Restrict bog\'lanishda bola ota-onadan oldin', () => {
    const models = [
      model('School', [scalar('id')]),
      model('SchoolShift', [scalar('schoolId')]),
      model('SchoolClass', [scalar('schoolId'), relation('SchoolShift')]),
      model('SchoolLesson', [scalar('schoolId'), relation('SchoolClass', 'Cascade')]),
      model('SchoolMark', [scalar('schoolId'), relation('SchoolLesson')]),
      model('SchoolStaff', [scalar('schoolId')]),
      model('Other', [scalar('id')]),
    ];
    const order = demoPurgeOrder(models, ['SchoolShift', 'SchoolStaff']);
    expect([...order].sort()).toEqual(['SchoolClass', 'SchoolLesson', 'SchoolMark']);
    expect(order.indexOf('SchoolMark')).toBeLessThan(order.indexOf('SchoolLesson'));
  });

  it('Restrict halqasi — xato (jim o\'tkazilmaydi)', () => {
    const models = [model('A', [scalar('schoolId'), relation('B')]), model('B', [scalar('schoolId'), relation('A')])];
    expect(() => demoPurgeOrder(models, [])).toThrow(/cycle/);
  });

  it('haqiqiy sxema: SchoolClass va SchoolStudent tozalanadi, xodim, sessiya va smena saqlanadi', () => {
    const order = demoPurgeOrder();
    expect(order).toEqual(expect.arrayContaining(['SchoolClass', 'SchoolStudent', 'SchoolGuardian', 'SchoolLearningAssignment', 'SchoolAuditLog']));
    expect(order).not.toEqual(expect.arrayContaining(['SchoolStaff']));
    expect(order).not.toContain('SchoolStaffSession');
    expect(order).not.toContain('SchoolShift');
  });
});
