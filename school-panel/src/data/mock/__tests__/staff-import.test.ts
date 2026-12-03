import { beforeEach, describe, expect, it } from 'vitest';

import { mapStaffSheet } from '@/features/staff/import-file';
import { getTables, transact } from '../db';
import { staffService } from '../services/staff';
import { freshDb, loginAs } from './helpers';

/** [F.I.Sh., Telefon, Rol, Fan, Sinflar, Lavozim, Email] */
const row = (name: string, phone: string, role: string, classes = '', subject = '') => [name, phone, role, subject, classes, '', ''];

describe('xodimlar importi (demo servis)', () => {
  let freeClass: { id: string; name: string };
  let takenClass: { id: string; name: string };

  beforeEach(() => {
    freshDb();
    loginAs('DIRECTOR');
    const [a, b] = getTables().classes;
    freeClass = { id: a!.id, name: a!.name };
    takenClass = { id: b!.id, name: b!.name };
    transact((t) => {
      t.classes = t.classes.map((c) => (c.id === freeClass.id ? { ...c, homeroomStaffId: null } : c));
    });
  });

  it('dryRun hech narsa yozmaydi; import xodim, sinf rahbarligi va audit yozadi', async () => {
    const rows = [
      row('Yangi Rahbar', '911230001', 'Sinf rahbari', freeClass.name, 'Fizika'),
      row('Yangi Ustoz', '911230002', "O'qituvchi", `${freeClass.name}, ${takenClass.name}`),
      row('Band Sinf', '911230003', 'Sinf rahbari', takenClass.name),
      row('Namuna', '+998 90 000 00 01', 'Navbatchi'),
    ];
    const staffBefore = getTables().staff.length;

    const check = await staffService.importRows(rows, { dryRun: true });
    expect(check).toMatchObject({ dryRun: true, created: 0 });
    expect(check.ready.map((r) => r.fullName)).toEqual(['Yangi Rahbar', 'Yangi Ustoz']);
    expect(check.skipped).toEqual([
      { row: 3, reason: 'homeroomTaken', value: takenClass.name },
      { row: 4, reason: 'example' },
    ]);
    expect(getTables().staff.length).toBe(staffBefore);

    const done = await staffService.importRows(rows);
    expect(done.created).toBe(2);
    const t = getTables();
    const rahbar = t.staff.find((s) => s.fullName === 'Yangi Rahbar')!;
    expect(rahbar).toMatchObject({ role: 'HOMEROOM', phone: '+998 91 123 00 01', position: "Fizika o'qituvchisi", classIds: [freeClass.id] });
    expect(t.classes.find((c) => c.id === freeClass.id)!.homeroomStaffId).toBe(rahbar.id);
    expect(t.classes.find((c) => c.id === takenClass.id)!.homeroomStaffId).not.toBe(rahbar.id);
    expect(t.audit.some((a) => a.action === 'staff.import' && a.params?.created === 2)).toBe(true);

    const again = await staffService.importRows(rows.slice(0, 2));
    expect(again.created).toBe(0);
    expect(again.skipped.map((s) => s.reason)).toEqual(['exists', 'exists']);
  });

  it('faqat staff.manage; bo\'sh fayl — VALIDATION', async () => {
    await expect(staffService.importRows([])).rejects.toMatchObject({ code: 'VALIDATION' });
    loginAs('DUTY');
    await expect(staffService.importRows([row('A B', '911230009', '')])).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('mapStaffSheet: ustunlar sarlavha bo\'yicha', () => {
  it('tartib, «№» va ortiqcha ustunlar ahamiyatsiz; bo\'sh qatorlar tashlanadi; fayl qator raqami saqlanadi', () => {
    const sheet = mapStaffSheet([
      ['Xodimlar ro\'yxati — 2026'],
      ['№', 'Telefon', 'F.I.Sh.', 'Izoh', 'Sinflar', 'Rol'],
      ['1', '911230001', 'Tosheva Malika', 'x', '6-B', 'Sinf rahbari'],
      [],
      ['2', '911230002', 'Nazarova Saida', '', '', ''],
    ]);
    expect(sheet).toEqual({
      rows: [
        ['Tosheva Malika', '911230001', 'Sinf rahbari', '', '6-B', '', ''],
        ['Nazarova Saida', '911230002', '', '', '', '', ''],
      ],
      sourceRows: [3, 5],
    });
  });

  it('rus sarlavhalari; sarlavhasiz fayl — namuna tartibi', () => {
    expect(mapStaffSheet([['ФИО', 'Телефон', 'Роль', 'Предмет', 'Классы', 'Должность', 'Email'], ['Иванова А.', '911230003', 'Учитель', 'Математика', '7-A', '', '']]).rows).toEqual([
      ['Иванова А.', '911230003', 'Учитель', 'Математика', '7-A', '', ''],
    ]);
    expect(mapStaffSheet([['Karimov Aziz', '911230004', 'Navbatchi']])).toEqual({
      rows: [['Karimov Aziz', '911230004', 'Navbatchi', '', '', '', '']],
      sourceRows: [1],
    });
  });
});
