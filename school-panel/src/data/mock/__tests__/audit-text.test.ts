import { beforeEach, describe, expect, it } from 'vitest';

import type { AuditLog } from '@/data/contracts';
import { auditActionKey, auditText } from '@/features/audit/audit-text';
import { type TKey, translate } from '@/i18n/translate';
import { audit as ruAudit } from '@/i18n/ru/audit';
import { audit as uzAudit } from '@/i18n/uz/audit';
import type { Vars } from '@/i18n/types';
import { getTables } from '../db';
import { attendanceService } from '../services/attendance';
import { studentsService } from '../services/students';
import { teachingService } from '../services/teaching';
import { freshDb, loginAs } from './helpers';

const ru = (key: TKey, vars?: Vars) => translate('ru', key, vars);
const uz = (key: TKey, vars?: Vars) => translate('uz', key, vars);

const entry = (action: string, summary: string, params?: AuditLog['params']) => ({ action, summary, params });

describe('auditText: tarjima va zaxira', () => {
  it('kalit yo\'q (care/demo) — saqlangan tavsif', () => {
    expect(auditText(ru, entry('care.request.status', 'Murojaat holati o\'zgardi', { name: 'x' }))).toBe('Murojaat holati o\'zgardi');
    expect(auditText(ru, entry('demo.trigger', 'Demo hodisa: LATE'))).toBe('Demo hodisa: LATE');
  });

  it('parametr yetishmasa (eski yozuv) — tavsif, `{name}` ko\'rinmaydi', () => {
    expect(auditText(ru, entry('student.create', 'Aliyev Vali qo\'shildi'))).toBe('Aliyev Vali qo\'shildi');
    expect(auditText(ru, entry('student.create', 'Aliyev Vali qo\'shildi', { other: 1 }))).toBe('Aliyev Vali qo\'shildi');
  });

  it('ruscha UI: parametrlar bilan ruscha matn', () => {
    expect(auditText(ru, entry('student.create', 'Aliyev Vali qo\'shildi', { name: 'Aliyev Vali' }))).toBe('Добавлен ученик: Aliyev Vali');
    expect(auditText(uz, entry('student.create', 'x', { name: 'Aliyev Vali' }))).toBe('Aliyev Vali qo\'shildi');
  });

  it('holat kodlari tarjima qilinadi; variant alohida kalitni tanlaydi', () => {
    expect(auditText(ru, entry('attendance.mark', 'Aliyev Vali — LATE', { name: 'Aliyev Vali', status: 'LATE' }))).toBe('Aliyev Vali — Опоздал');
    expect(auditText(uz, entry('attendance.mark', 'x', { name: 'Aliyev Vali', status: 'LATE' }))).toBe('Aliyev Vali — Kechikdi');
    const bulk = entry('payment.bulkShift', 'x', { variant: 'months', count: 18, months: 1, note: 'oldindan' });
    expect(auditActionKey(bulk)).toBe('audit.actions.payment_bulkShift_months');
    expect(auditText(ru, bulk)).toBe('Дата напоминания перенесена на 1 мес., семей: 18 — oldindan');
  });

  it("xodim roli o'zgarishi (`variant: 'role'`) — alohida matn, rol nomi tarjima qilinadi", () => {
    const changed = entry('staff.update', 'x', { name: 'Tosheva Malika', variant: 'role', role: 'TEACHER' });
    expect(auditActionKey(changed)).toBe('audit.actions.staff_update_role');
    expect(auditText(uz, changed)).toBe("Xodim roli o'zgartirildi: Tosheva Malika — O'qituvchi");
    expect(auditText(ru, changed)).toBe('Изменена роль сотрудника: Tosheva Malika — Учитель');
    expect(auditText(uz, entry('staff.update', 'x', { name: 'Tosheva Malika' }))).toBe('Xodim yangilandi: Tosheva Malika');
  });

  it('parametrsiz shablon (kirish) — eski yozuvlar ham tarjima qilinadi', () => {
    expect(auditText(ru, entry('auth.login', 'Panelga kirdi'))).toBe('Вход в панель');
  });

  it('uz va ru shablonlarida bir xil parametrlar', () => {
    const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const [key, template] of Object.entries(uzAudit.actions)) {
      expect(placeholders(ruAudit.actions[key as keyof typeof ruAudit.actions]), key).toEqual(placeholders(template));
    }
  });
});

describe('auditText: kirish amallari (K1 §7, K2 §8) — har bir kalit ikkala tilda', () => {
  // Backend amallari: K1 (`student.credential.*`, `student.recovery.reject`) va K2 (`student.inviteCode`, `student.link*`) + mavjud kalitlar.
  const ACTIONS = [
    'student.credential.issue',
    'student.credential.reset',
    'student.recovery.reject',
    'student.inviteCode',
    'student.linkRequested',
    'student.linkRejected',
    'student.linkCorrection',
    'student.linkCorrectionKept',
    'student.childLinked',
    'student.childUnlinked',
    'guardian.linked',
  ] as const;

  it.each(ACTIONS)('%s: o\'zbekcha va ruscha matn, o\'quvchi nomi bilan (tavsifga qaytmaydi)', (action) => {
    const e = entry(action, 'SAQLANGAN TAVSIF', { name: 'Karimov Aziz' });
    expect(uzAudit.actions[action.replace(/\./g, '_') as keyof typeof uzAudit.actions]).toBeTruthy();
    for (const render of [uz, ru]) {
      const text = auditText(render, e);
      expect(text).not.toBe('SAQLANGAN TAVSIF');
      expect(text).toContain('Karimov Aziz');
    }
    expect(auditText(ru, e)).toMatch(/[А-Яа-я]/);
  });

  it('kontraktdan oldingi (taxminiy) kalitlar olib tashlangan: faqat backend nomlari qoladi', () => {
    const keys = Object.keys(uzAudit.actions);
    for (const stale of ['student_credentials_issue', 'student_credentials_reset', 'student_credentials_reset_signOut', 'student_inviteCode_create', 'student_link_confirm', 'student_link_reject']) {
      expect(keys).not.toContain(stale);
    }
  });
});

describe('auditText: servis yozuvlari va seed', () => {
  beforeEach(freshDb);

  it('seed yozuvlari ruscha ko\'rsatiladi (tavsifga qaytmaydi)', () => {
    const seeded = getTables().audit.filter((a) => a.id.startsWith('aud-seed-'));
    expect(seeded.length).toBeGreaterThan(5);
    for (const a of seeded) expect(auditText(ru, a), a.action).not.toBe(a.summary);
    expect(auditText(uz, seeded.find((a) => a.action === 'school.update') ?? seeded[0]!)).toBe('Kechikish chegarasi 10 daqiqa etib belgilandi');
  });

  it('servis parametr yozadi: o\'quvchi yaratish va davomat ruscha', async () => {
    loginAs('ADMIN');
    const student = await studentsService.create({ lastName: 'Karimov', firstName: 'Aziz', middleName: '', gender: 'MALE', birthDate: '2014-03-01', classId: 'cls-7a', device: 'NONE' });
    expect(auditText(ru, getTables().audit.at(-1)!)).toBe('Добавлен ученик: Karimov Aziz');
    await attendanceService.mark(student.id, 'ABSENT');
    expect(auditText(ru, getTables().audit.at(-1)!)).toBe('Karimov Aziz — Отсутствует');
  });
});

describe('auditText: dars yuklamasi (`teaching.assign` / `update` / `end`)', () => {
  beforeEach(freshDb);

  it('fan nomi tilga o\'giriladi; fan belgilanmagan — «Fan belgilanmagan»', async () => {
    loginAs('DIRECTOR');
    const row = await teachingService.create({ staffId: 'stf-t-1', classId: 'cls-8a', subject: 'PHYSICS' });
    const name = getTables().staff.find((s) => s.id === 'stf-t-1')!.fullName;
    expect(auditText(uz, getTables().audit.at(-1)!)).toBe(`Dars yuklamasi berildi: ${name} — 8-A, Fizika`);
    expect(auditText(ru, getTables().audit.at(-1)!)).toBe(`Назначена учебная нагрузка: ${name} — 8-A, Физика`);
    await teachingService.update(row.id, { subject: null });
    expect(auditText(uz, getTables().audit.at(-1)!)).toBe(`Dars yuklamasi tahrirlandi: ${name} — 8-A, Fan belgilanmagan`);
    await teachingService.update(row.id, { endsOn: '2026-10-11' });
    expect(auditText(ru, getTables().audit.at(-1)!)).toBe(`Завершена учебная нагрузка: ${name} — 8-A, Предмет не указан (последний день 2026-10-11)`);
  });
});
