import { parseOrThrow } from '../common/school-zod';
import { teachingCreateSchema, teachingListQuerySchema, teachingPatchSchema } from './teaching.schemas';

describe('teachingCreateSchema', () => {
  const base = { staffId: 's1', classId: 'c1', subject: 'MATH' };

  it('trims the group name, turns blank into null and leaves startsOn unset by default', () => {
    expect(parseOrThrow(teachingCreateSchema, { ...base, groupName: '  1-guruh ' })).toEqual({ ...base, groupName: '1-guruh' });
    expect(parseOrThrow(teachingCreateSchema, { ...base, groupName: '   ' }).groupName).toBeNull();
    expect(parseOrThrow(teachingCreateSchema, base)).toEqual({ ...base, groupName: null });
  });

  it('requires a known subject', () => {
    expect(() => parseOrThrow(teachingCreateSchema, { staffId: 's1', classId: 'c1' })).toThrow('subject: errors.form.required');
    expect(() => parseOrThrow(teachingCreateSchema, { ...base, subject: 'ASTROLOGY' })).toThrow('subject: errors.form.required');
  });

  it("accepts a school subject only together with OTHER", () => {
    expect(parseOrThrow(teachingCreateSchema, { ...base, subject: 'OTHER', customSubjectId: ' cs-1 ' })).toMatchObject({ subject: 'OTHER', customSubjectId: 'cs-1' });
    expect(() => parseOrThrow(teachingCreateSchema, { ...base, customSubjectId: 'cs-1' })).toThrow('customSubjectId: errors.form.required');
    expect(() => parseOrThrow(teachingCreateSchema, { ...base, subject: 'OTHER', customSubjectId: '' })).toThrow('customSubjectId: errors.form.required');
  });

  it('rejects an impossible start date and a too long group name', () => {
    expect(() => parseOrThrow(teachingCreateSchema, { ...base, startsOn: '2026-02-31' })).toThrow('startsOn: errors.form.invalidDate');
    expect(() => parseOrThrow(teachingCreateSchema, { ...base, startsOn: '04.12.2026' })).toThrow('startsOn: errors.form.invalidDate');
    expect(() => parseOrThrow(teachingCreateSchema, { ...base, groupName: 'x'.repeat(41) })).toThrow('groupName: errors.form.tooLong');
  });
});

describe('teachingPatchSchema', () => {
  it('keeps unsent fields undefined and accepts endsOn null (clear the end date)', () => {
    expect(parseOrThrow(teachingPatchSchema, {})).toEqual({});
    expect(parseOrThrow(teachingPatchSchema, { endsOn: null })).toEqual({ endsOn: null });
    expect(parseOrThrow(teachingPatchSchema, { groupName: '' })).toEqual({ groupName: null });
  });

  it('accepts a subject or null (back to "not set"), rejects an unknown subject', () => {
    expect(parseOrThrow(teachingPatchSchema, { subject: 'MATH' })).toEqual({ subject: 'MATH' });
    expect(parseOrThrow(teachingPatchSchema, { subject: null })).toEqual({ subject: null });
    expect(() => parseOrThrow(teachingPatchSchema, { subject: 'ASTROLOGY' })).toThrow('subject: errors.form.required');
  });

  it('accepts a school subject id alone, with OTHER or null; not with a catalogue subject', () => {
    expect(parseOrThrow(teachingPatchSchema, { customSubjectId: 'cs-1' })).toEqual({ customSubjectId: 'cs-1' });
    expect(parseOrThrow(teachingPatchSchema, { subject: 'OTHER', customSubjectId: 'cs-1' })).toEqual({ subject: 'OTHER', customSubjectId: 'cs-1' });
    expect(parseOrThrow(teachingPatchSchema, { subject: 'MATH', customSubjectId: null })).toEqual({ subject: 'MATH', customSubjectId: null });
    expect(() => parseOrThrow(teachingPatchSchema, { subject: 'MATH', customSubjectId: 'cs-1' })).toThrow('customSubjectId: errors.form.required');
  });

  it('accepts end: true (server-computed end date) and nothing else for it', () => {
    expect(parseOrThrow(teachingPatchSchema, { end: true })).toEqual({ end: true });
    expect(() => parseOrThrow(teachingPatchSchema, { end: false })).toThrow();
    expect(() => parseOrThrow(teachingPatchSchema, { end: 'yes' })).toThrow();
  });

  it('accepts an end before the start (cancelled) but only a real date', () => {
    expect(parseOrThrow(teachingPatchSchema, { endsOn: '2000-01-01' })).toEqual({ endsOn: '2000-01-01' });
    expect(() => parseOrThrow(teachingPatchSchema, { endsOn: '2026-13-01' })).toThrow('endsOn: errors.form.invalidDate');
  });
});

describe('teachingListQuerySchema', () => {
  it('defaults to active and rejects an unknown status', () => {
    expect(parseOrThrow(teachingListQuerySchema, {})).toEqual({ status: 'active' });
    expect(parseOrThrow(teachingListQuerySchema, { status: 'all', classId: 'c1' })).toEqual({ status: 'all', classId: 'c1' });
    expect(() => parseOrThrow(teachingListQuerySchema, { status: 'ended' })).toThrow('status: errors.form.required');
  });
});
