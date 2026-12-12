import { describe, expect, it } from 'vitest';

import type { CustomSubject } from '@/data/contracts';
import {
  ADD_SUBJECT_TOKEN,
  choiceFromToken,
  choiceOfAssignment,
  choiceOfTimetableText,
  choiceToken,
  sameChoice,
  type SubjectChoice,
  teachingFieldsOf,
  timetableTextOfChoice,
} from '../subject-choice';

const ARAB: CustomSubject = { id: 'subj-1', name: 'Arab tili', inUse: false };
const ROBOT: CustomSubject = { id: 'subj-2', name: 'Robototexnika', inUse: true };
const CUSTOMS = [ARAB, ROBOT];

describe('token', () => {
  it('lug\'at fani, maktab fani va eski matn tokendan qayta tiklanadi', () => {
    const choices: SubjectChoice[] = [
      { kind: 'builtin', key: 'MATH' },
      { kind: 'custom', id: ARAB.id, name: ARAB.name },
      { kind: 'legacy', text: 'Shaxmat' },
    ];
    for (const choice of choices) expect(choiceFromToken(choiceToken(choice), CUSTOMS, null)).toEqual(choice);
    expect(choiceToken(null)).toBe('');
  });

  it("«Yangi fan qo'shish» va noma'lum qiymat joriy tanlovni o'zgartirmaydi", () => {
    const current: SubjectChoice = { kind: 'builtin', key: 'MUSIC' };
    expect(choiceFromToken(ADD_SUBJECT_TOKEN, CUSTOMS, current)).toBe(current);
    expect(choiceFromToken('custom:yoq', CUSTOMS, current)).toBe(current);
    expect(choiceFromToken('NOT_A_KEY', CUSTOMS, current)).toBe(current);
  });

  it('ro\'yxat hali yuklanmagan bo\'lsa — joriy maktab fani nomi saqlanadi', () => {
    const current: SubjectChoice = { kind: 'custom', id: 'subj-9', name: 'Shaxmat' };
    expect(choiceFromToken('custom:subj-9', [], current)).toEqual(current);
  });
});

describe('dars yuklamasi', () => {
  it('qator → tanlov', () => {
    expect(choiceOfAssignment({ subject: null, customSubjectId: null, subjectName: null })).toBeNull();
    expect(choiceOfAssignment({ subject: 'OTHER', customSubjectId: ARAB.id, subjectName: ARAB.name })).toEqual({ kind: 'custom', id: ARAB.id, name: ARAB.name });
    expect(choiceOfAssignment({ subject: 'OTHER', customSubjectId: null, subjectName: null })).toEqual({ kind: 'builtin', key: 'OTHER' });
    expect(choiceOfAssignment({ subject: 'ALGEBRA', customSubjectId: null, subjectName: null })).toEqual({ kind: 'builtin', key: 'ALGEBRA' });
  });

  it("tanlov → maydonlar: maktab fani — OTHER + id, lug'at fani — id'siz", () => {
    expect(teachingFieldsOf({ kind: 'custom', id: ARAB.id, name: ARAB.name })).toEqual({ subject: 'OTHER', customSubjectId: ARAB.id });
    expect(teachingFieldsOf({ kind: 'builtin', key: 'MATH' })).toEqual({ subject: 'MATH', customSubjectId: null });
  });

  it("bir xil fanni o'zgarmagan deb biladi", () => {
    expect(sameChoice({ kind: 'custom', id: ARAB.id, name: 'eski nom' }, { kind: 'custom', id: ARAB.id, name: ARAB.name })).toBe(true);
    expect(sameChoice({ kind: 'custom', id: ARAB.id, name: ARAB.name }, { kind: 'custom', id: ROBOT.id, name: ROBOT.name })).toBe(false);
    expect(sameChoice(null, null)).toBe(true);
  });
});

describe('dars jadvali', () => {
  it("katak matni → tanlov: kalit, lug'at nomi, maktab fani (registrsiz), eski matn", () => {
    expect(choiceOfTimetableText('math', CUSTOMS)).toEqual({ kind: 'builtin', key: 'MATH' });
    expect(choiceOfTimetableText('Algebra', CUSTOMS)).toEqual({ kind: 'builtin', key: 'ALGEBRA' });
    expect(choiceOfTimetableText(' arab  TILI ', CUSTOMS)).toEqual({ kind: 'custom', id: ARAB.id, name: ARAB.name });
    expect(choiceOfTimetableText('Shaxmat', CUSTOMS)).toEqual({ kind: 'legacy', text: 'Shaxmat' });
    expect(choiceOfTimetableText('  ', CUSTOMS)).toBeNull();
  });

  it('tanlov → katak matni', () => {
    expect(timetableTextOfChoice({ kind: 'builtin', key: 'MATH' })).toBe('math');
    expect(timetableTextOfChoice({ kind: 'builtin', key: 'MUSIC' })).toBe('Musiqa');
    expect(timetableTextOfChoice({ kind: 'custom', id: ARAB.id, name: ARAB.name })).toBe('Arab tili');
    expect(timetableTextOfChoice({ kind: 'legacy', text: 'Shaxmat' })).toBe('Shaxmat');
    expect(timetableTextOfChoice(null)).toBe('');
  });
});
