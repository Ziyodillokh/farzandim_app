import { describe, expect, it } from 'vitest';

import { SUBJECT_KEYS } from '@/data/contracts';
import { enums as ruEnums } from '@/i18n/ru/enums';
import { enums as uzEnums } from '@/i18n/uz/enums';
import { builtinSubjectOf, subjectNameKey, subjectOfTimetableText, timetableTextOf } from '../school-subjects';

describe('subjectNameKey', () => {
  it('katta-kichik harf, tutuq belgilari va bo\'shliqlar farq qilmaydi', () => {
    expect(subjectNameKey("  O‘zbek   TILI ")).toBe("o'zbek tili");
    expect(subjectNameKey('Tasviriy sanʼat')).toBe(subjectNameKey("tasviriy san'at"));
  });
});

describe('builtinSubjectOf', () => {
  it("o'zbekcha va ruscha nomdan lug'at fanini topadi; boshqasi — null", () => {
    expect(builtinSubjectOf('matematika')).toBe('MATH');
    expect(builtinSubjectOf('Математика')).toBe('MATH');
    expect(builtinSubjectOf('Arab tili')).toBeNull();
  });

  it("har bir fanning o'zbek va rus nomi faqat o'ziga olib keladi (nomlar to'qnashmaydi)", () => {
    for (const key of SUBJECT_KEYS) {
      expect(builtinSubjectOf(uzEnums.schoolSubject[key]), `uz ${key}`).toBe(key);
      expect(builtinSubjectOf(ruEnums.schoolSubject[key]), `ru ${key}`).toBe(key);
    }
  });
});

describe('jadval katagi matni', () => {
  it("Learning kaliti bor fan — kalit, qolgani — o'zbekcha nomi", () => {
    expect(timetableTextOf('MATH')).toBe('math');
    expect(timetableTextOf('ALGEBRA')).toBe('Algebra');
    expect(timetableTextOf('PHYSICAL_EDUCATION')).toBe('Jismoniy tarbiya');
  });

  it("har bir fan matnga yozilib, o'qilganda o'ziga qaytadi", () => {
    for (const key of SUBJECT_KEYS) expect(subjectOfTimetableText(timetableTextOf(key)), key).toBe(key);
  });

  it("kalit, nom (registrsiz) va noma'lum matn", () => {
    expect(subjectOfTimetableText(' english ')).toBe('ENGLISH');
    expect(subjectOfTimetableText('MUSIQA')).toBe('MUSIC');
    expect(subjectOfTimetableText('Robototexnika')).toBeNull();
  });
});
