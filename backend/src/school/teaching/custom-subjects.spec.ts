import { SchoolSubjectKey } from '@prisma/client';
import { builtinSubjectOf, cleanSubjectName, SCHOOL_SUBJECT_NAMES_UZ, subjectNameKey } from '../common/school-subjects';
import { parseOrThrow } from '../common/school-zod';
import { customSubjectCreateSchema, MAX_CUSTOM_SUBJECT } from './custom-subjects.schemas';

describe('custom subject names', () => {
  it('cleans spaces but keeps the spelling and case the school typed', () => {
    expect(cleanSubjectName('  Arab   tili ')).toBe('Arab tili');
    expect(cleanSubjectName('Robototexnika')).toBe('Robototexnika');
  });

  it('builds one duplicate key for case, spacing and apostrophe variants', () => {
    expect(subjectNameKey('  ARAB   Tili ')).toBe('arab tili');
    expect(subjectNameKey('Xorijiy tilda oʻqish')).toBe(subjectNameKey("xorijiy tilda o'qish"));
    expect(subjectNameKey('Xorijiy tilda o‘qish')).toBe(subjectNameKey('xorijiy tilda o`qish'));
  });

  it('recognises every catalogue subject by its Uzbek name (any case / apostrophe), nothing else', () => {
    for (const [key, name] of Object.entries(SCHOOL_SUBJECT_NAMES_UZ)) {
      expect(builtinSubjectOf(name.toUpperCase())).toBe(key);
    }
    expect(Object.keys(SCHOOL_SUBJECT_NAMES_UZ)).toEqual(Object.values(SchoolSubjectKey));
    expect(builtinSubjectOf('Oʻzbek  tili')).toBe('UZBEK');
    expect(builtinSubjectOf("tasviriy san‘at")).toBe('ART');
    expect(builtinSubjectOf('Arab tili')).toBeNull();
    expect(builtinSubjectOf('Matematika 2')).toBeNull();
  });
});

describe('customSubjectCreateSchema', () => {
  it('trims and collapses spaces', () => {
    expect(parseOrThrow(customSubjectCreateSchema, { name: '  Arab   tili ' })).toEqual({ name: 'Arab tili' });
  });

  it('requires 2–40 characters', () => {
    expect(() => parseOrThrow(customSubjectCreateSchema, {})).toThrow('name: errors.form.required');
    expect(() => parseOrThrow(customSubjectCreateSchema, { name: '   ' })).toThrow('name: errors.form.required');
    expect(() => parseOrThrow(customSubjectCreateSchema, { name: ' A ' })).toThrow('name: errors.form.tooShort');
    expect(parseOrThrow(customSubjectCreateSchema, { name: 'x'.repeat(MAX_CUSTOM_SUBJECT) }).name).toHaveLength(MAX_CUSTOM_SUBJECT);
    expect(() => parseOrThrow(customSubjectCreateSchema, { name: 'x'.repeat(MAX_CUSTOM_SUBJECT + 1) })).toThrow('name: errors.form.tooLong');
  });
});
