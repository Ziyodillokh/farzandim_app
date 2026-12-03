import { describe, expect, it } from 'vitest';

import { buildTeachingAssignments, subjectFromPosition } from '../seed/teaching';
import { freshDb } from './helpers';
import { getTables } from '../db';

describe('dars yuklamasi seed\'i', () => {
  it('lavozimdan fan: ma\'lum fanlar, «Ona tili va adabiyot» — ona tili, noma\'lumi — null', () => {
    expect(subjectFromPosition('Matematika o\'qituvchisi')).toBe('MATH');
    expect(subjectFromPosition('Ingliz tili o\'qituvchisi')).toBe('ENGLISH');
    expect(subjectFromPosition('Ona tili va adabiyot o\'qituvchisi')).toBe('NATIVE');
    expect(subjectFromPosition('Adabiyot o\'qituvchisi')).toBe('LITERATURE');
    expect(subjectFromPosition('Rus tili o\'qituvchisi')).toBe('RUSSIAN');
    expect(subjectFromPosition('Jismoniy tarbiya o\'qituvchisi')).toBe('PHYSICAL_EDUCATION');
    expect(subjectFromPosition('Boshlangʻich sinf oʻqituvchisi')).toBe('PRIMARY');
    expect(subjectFromPosition('FIZIKA')).toBe('PHYSICS');
    expect(subjectFromPosition('Musiqa o\'qituvchisi')).toBeNull();
    expect(subjectFromPosition('')).toBeNull();
  });

  it('fan o\'qituvchisi sinflari va sinf rahbarining boshqa sinflari — yuklama; rahbarlik sinfi — yo\'q; demo 7-B qo\'shiladi', () => {
    const classes = [
      { id: 'cls-7a', homeroomStaffId: 'stf-homeroom-7a' },
      { id: 'cls-7b', homeroomStaffId: 'hr-b' },
      { id: 'cls-8a', homeroomStaffId: 'hr-8' },
    ];
    const staff = [
      { id: 'stf-homeroom-7a', role: 'HOMEROOM' as const, position: 'Matematika o\'qituvchisi', classIds: ['cls-7a'] },
      { id: 'hr-8', role: 'HOMEROOM' as const, position: 'Tarix o\'qituvchisi', classIds: ['cls-8a', 'cls-7a'] },
      { id: 't-1', role: 'TEACHER' as const, position: 'Kimyo o\'qituvchisi', classIds: ['cls-8a', 'cls-8a', 'cls-yoq'] },
      { id: 'duty', role: 'DUTY' as const, position: 'Navbatchi', classIds: ['cls-8a'] },
    ];
    const rows = buildTeachingAssignments(staff, classes, '2026-09-02');
    expect(rows.map((r) => [r.id, r.subject])).toEqual([
      ['ta-hr-8-cls-7a', 'HISTORY'],
      ['ta-t-1-cls-8a', 'CHEMISTRY'],
      ['ta-stf-homeroom-7a-cls-7b', 'MATH'],
    ]);
    expect(rows.every((r) => r.startsOn === '2026-09-02' && r.endsOn === null && r.groupName === null && r.createdById === null)).toBe(true);
  });

  it('demo baza: har fan o\'qituvchisining formadagi sinflari = yuklamasi, fan — lavozimdan; 7-A rahbari 7-B da matematika', () => {
    freshDb();
    const t = getTables();
    expect(t.teachingAssignments).toContainEqual(expect.objectContaining({ staffId: 'stf-homeroom-7a', classId: 'cls-7b', subject: 'MATH', endsOn: null }));
    const teachers = t.staff.filter((s) => s.role === 'TEACHER');
    expect(teachers.length).toBeGreaterThan(0);
    for (const teacher of teachers) {
      const rows = t.teachingAssignments.filter((a) => a.staffId === teacher.id);
      expect(teacher.classIds.length).toBeGreaterThan(0);
      expect(rows.map((a) => a.classId).sort()).toEqual([...teacher.classIds].sort());
      for (const row of rows) expect(row.subject).toBe(subjectFromPosition(teacher.position));
    }
    // Boshlang'ich sinf o'qituvchisi — 1–4-sinflarda, qolganlar — 5–11-sinflarda.
    const grade = new Map(t.classes.map((c) => [c.id, c.grade]));
    for (const row of t.teachingAssignments.filter((a) => a.subject === 'PRIMARY')) expect(grade.get(row.classId)).toBeLessThanOrEqual(4);
  });
});
