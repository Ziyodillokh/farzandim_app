import { beforeEach, describe, expect, it } from 'vitest';

import type { StaffCardReservation } from '@/data/contracts';
import { getTables, transact } from '@/data/mock/db';
import { freshDb, loginAs } from '@/data/mock/__tests__/helpers';
import { staffCardBatchService } from '@/data/mock/services/staff-card-batches';
import { staffService } from '@/data/mock/services/staff';
import { staffTimeService } from '@/data/mock/services/staff-time';
import { buildXlsx, zipStore } from '@/lib/xlsx';
import { readXlsxRows } from '@/lib/xlsx-read';
import { STAFF_PRINT_HEADERS, staffPhotosZip, staffPrintSheet } from '../print';

const item = (over: Partial<StaffCardReservation>): StaffCardReservation => ({
  id: 'r1',
  number: '4821093753',
  staffId: 's1',
  staffName: 'Tosheva Malika Karimovna',
  position: "Matematika o'qituvchisi",
  role: 'HOMEROOM',
  hasPhoto: true,
  createdAt: '2026-12-03T08:00:00Z',
  ...over,
});

describe('xodim kartalari: bosmaxona fayllari', () => {
  it('jadval: № · XODIM ID · Ism · Familiya · Lavozim · Rasm fayli · Berilgan sana', () => {
    const sheet = staffPrintSheet([item({}), item({ id: 'r2', number: '1234567897', staffName: 'Xolmatov Bobur', position: 'Navbatchi', hasPhoto: false })], '2026-12-03');
    expect(sheet.header).toEqual([...STAFF_PRINT_HEADERS]);
    expect(sheet.rows).toEqual([
      [1, '4821093753', 'MALIKA', 'TOSHEVA', "Matematika o'qituvchisi", '4821093753.jpg', '03.12.2026'],
      [2, '1234567897', 'BOBUR', 'XOLMATOV', 'Navbatchi', '', '03.12.2026'],
    ]);
  });

  it('rasmlar arxivi: har bir rasm «<raqam>.jpg»; buzuq / o\'girilmagan rasm tashlanadi, qolganlari arxivda', async () => {
    const result = await staffPhotosZip(
      [
        { number: '4821093753', photo: 'data:image/jpeg;base64,/9j/AAEC' },
        { number: '1234567897', photo: 'not-a-data-url' },
        { number: '1111111111', photo: 'data:image/png;base64,iVBORw==' },
        { number: '2222222222', photo: 'data:image/webp;base64,UklG' },
      ],
      async (p) => {
        if (p.includes('webp')) throw new Error('decode failed');
        return p; // PNG o'girilmay qaytdi — .jpg deb yozilmasligi kerak
      },
    );
    const expected = zipStore([{ name: '4821093753.jpg', data: new Uint8Array([0xff, 0xd8, 0xff, 0x00, 0x01, 0x02]) }]);
    expect(Array.from(result.zip)).toEqual(Array.from(expected));
    expect(result.files).toBe(1);
    expect(result.skipped).toEqual(['1234567897', '1111111111', '2222222222']);
  });
});

describe('xodim kartalari partiyasi (demo servis)', () => {
  beforeEach(() => {
    freshDb();
    loginAs('DIRECTOR');
  });

  it('raqam berish → bosmaxona → ketma-ket / oddiy biriktirish raqamni oladi → ta\'minotchi fayli', async () => {
    const t = getTables();
    const withCard = new Set(t.staffCards.filter((c) => c.status === 'ACTIVE').map((c) => c.staffId));
    const free = t.staff.filter((s) => s.active && !withCard.has(s.id)).slice(0, 3);
    expect(free.length).toBe(3);
    transact((db) => {
      db.staff = db.staff.map((s) => (s.id === free[0]!.id ? { ...s, photo: 'data:image/jpeg;base64,/9j/AAEC' } : s));
    });

    const reserved = await staffCardBatchService.reserve(free.map((s) => s.id));
    expect(reserved.created).toBe(3);
    expect((await staffCardBatchService.reserve(free.map((s) => s.id))).created).toBe(0);
    const byStaff = new Map(reserved.items.map((r) => [r.staffId, r]));
    expect(byStaff.get(free[0]!.id)?.hasPhoto).toBe(true);
    expect(await staffCardBatchService.photos()).toEqual([{ number: byStaff.get(free[0]!.id)!.number, photo: 'data:image/jpeg;base64,/9j/AAEC' }]);

    const sheet = staffPrintSheet(reserved.items, '2026-12-03');
    const rows = await readXlsxRows(buildXlsx({ name: 'Bosmaxona', header: sheet.header, rows: sheet.rows, widths: sheet.widths }));
    expect(rows[0]).toEqual([...STAFF_PRINT_HEADERS]);

    const bound = await staffCardBatchService.bind(byStaff.get(free[0]!.id)!.id, { uid: '04:AA:00:00:00:00:01' });
    expect(bound).toMatchObject({ staffId: free[0]!.id, number: byStaff.get(free[0]!.id)!.number });
    const direct = await staffTimeService.assignCard({ staffId: free[1]!.id, uid: '04:AA:00:00:00:00:02' });
    expect(direct.number).toBe(byStaff.get(free[1]!.id)!.number);
    const third = byStaff.get(free[2]!.id)!.number;
    const imported = await staffCardBatchService.importBindings({
      rows: [
        { number: `${third.slice(0, 5)} ${third.slice(5)}`, uid: '04AA0000000003' },
        { number: '1111111111', uid: '04AA0000000004' },
        { number: third, uid: 'salom' },
      ],
    });
    expect(imported.results.map((r) => [r.ok, r.code])).toEqual([
      [true, null],
      [false, 'RESERVATION_NOT_FOUND'],
      [false, 'INVALID_UID'],
    ]);
    expect(await staffCardBatchService.list()).toEqual([]);

    loginAs('ACCOUNTANT');
    await expect(staffCardBatchService.list()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('faolsizlantirilgan xodim bosmaxona navbatidan chiqadi, raqami bo\'shaydi', async () => {
    const t = getTables();
    const withCard = new Set(t.staffCards.filter((c) => c.status === 'ACTIVE').map((c) => c.staffId));
    const [leaver, stayer] = t.staff.filter((s) => s.active && !s.username && !withCard.has(s.id));
    await staffCardBatchService.reserve([leaver!.id, stayer!.id]);

    await staffService.setActive(leaver!.id, false);

    expect((await staffCardBatchService.list()).map((r) => r.staffId)).toEqual([stayer!.id]);
  });
});
