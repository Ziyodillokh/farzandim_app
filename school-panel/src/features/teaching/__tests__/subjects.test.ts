import { describe, expect, it } from 'vitest';

import { SUBJECT_KEYS } from '@/data/contracts';
import { hasKey } from '@/i18n/translate';
import { isTeachingClosed, SUBJECT_GROUPS, teachingRowState } from '../subjects';

describe('fanlar lug\'ati', () => {
  it('26 ta fan; har biri aynan bitta guruhda', () => {
    expect(SUBJECT_KEYS).toHaveLength(26);
    const grouped = SUBJECT_GROUPS.flatMap((g) => g.subjects);
    expect([...grouped].sort()).toEqual([...SUBJECT_KEYS].sort());
    expect(new Set(grouped).size).toBe(grouped.length);
  });

  it('har fan va guruh nomi o\'zbek va rus tillarida bor (`enums.schoolSubject`, eski `enums.subject` emas)', () => {
    for (const locale of ['uz', 'ru'] as const) {
      for (const key of SUBJECT_KEYS) expect(hasKey(locale, `enums.schoolSubject.${key}`), `${locale} ${key}`).toBe(true);
      for (const g of SUBJECT_GROUPS) expect(hasKey(locale, `teaching.subjectGroups.${g.key}`), `${locale} ${g.key}`).toBe(true);
      expect(hasKey(locale, 'teaching.subjectGroups.custom'), `${locale} custom`).toBe(true);
      for (const key of ['add', 'title', 'builtin', 'inUse']) expect(hasKey(locale, `teaching.customSubjects.${key}`), `${locale} ${key}`).toBe(true);
      for (const code of ['SUBJECT_BUILTIN', 'SUBJECT_IN_USE']) expect(hasKey(locale, `errors.detail.${code}`), `${locale} ${code}`).toBe(true);
    }
    expect(hasKey('uz', 'enums.subject.IT')).toBe(true);
  });
});

describe('qator holati', () => {
  const today = '2026-10-12';
  it('faol, keyin boshlanadi, tugagan, bekor qilingan', () => {
    expect(teachingRowState({ active: true, startsOn: '2026-09-02', endsOn: null }, today)).toBe('active');
    expect(teachingRowState({ active: false, startsOn: '2026-10-20', endsOn: null }, today)).toBe('future');
    expect(teachingRowState({ active: false, startsOn: '2026-09-02', endsOn: '2026-10-11' }, today)).toBe('ended');
    expect(teachingRowState({ active: false, startsOn: '2026-10-20', endsOn: '2026-10-11' }, today)).toBe('cancelled');
    expect(isTeachingClosed('ended')).toBe(true);
    expect(isTeachingClosed('cancelled')).toBe(true);
    expect(isTeachingClosed('future')).toBe(false);
  });
});
