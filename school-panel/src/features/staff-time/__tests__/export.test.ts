import { describe, expect, it } from 'vitest';

import type { StaffDayView, StaffMonth } from '@/data/contracts';
import { tabelSheets, type TabelText } from '../export';

const day = (date: string, over: Partial<StaffDayView> = {}): StaffDayView => ({
  date,
  status: 'PRESENT',
  inAt: '07:40',
  outAt: '16:10',
  inside: false,
  lateMinutes: 0,
  workedMinutes: 510,
  source: 'CARD',
  excuse: null,
  note: null,
  ...over,
});

const MONTH: StaffMonth = {
  month: '2026-10',
  today: '2026-10-04',
  dates: ['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04', '2026-10-05'].map((date, i) => ({ date, weekday: i + 4, holiday: false })),
  rows: [
    {
      staffId: 's2',
      fullName: 'Tosheva Malika',
      position: "Matematika o'qituvchisi",
      role: 'HOMEROOM',
      workdays: ['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-05'],
      days: {
        '2026-10-01': day('2026-10-01'),
        '2026-10-02': day('2026-10-02', { status: 'LATE', inAt: '08:05', lateMinutes: 20, workedMinutes: 485 }),
        '2026-10-04': day('2026-10-04', { outAt: null, inside: true, workedMinutes: null }),
      },
      totals: { present: 3, late: 1, lateMinutes: 20, excused: 0, absent: 1, workedMinutes: 995 },
    },
    {
      staffId: 's1',
      fullName: 'Aliyev Bobur',
      position: 'Navbatchi',
      role: 'DUTY',
      workdays: ['2026-10-01'],
      days: { '2026-10-01': day('2026-10-01', { status: 'EXCUSED', inAt: null, outAt: null, workedMinutes: null, excuse: 'SICK', note: 'Kasallik varaqasi' }) },
      totals: { present: 0, late: 0, lateMinutes: 0, excused: 1, absent: 0, workedMinutes: 0 },
    },
  ],
};

const TEXT: TabelText = {
  fileName: 'tabel',
  sheet: 'Tabel',
  daySheet: 'Kunlik',
  no: '№',
  name: 'F.I.Sh.',
  position: 'Lavozim',
  present: 'Keldi',
  late: 'Kechikdi',
  lateMinutes: 'Kechikish',
  excused: 'Sababli',
  absent: 'Kelmadi',
  hours: 'Soat',
  date: 'Sana',
  in: 'Keldi',
  out: 'Ketdi',
  status: 'Holat',
  note: 'Izoh',
  codes: { absent: 'Y', open: '+', SICK: 'K', VACATION: 'T', TRIP: 'X', OTHER: 'S' },
  legend: 'Belgilar',
  statusLabel: (d) => d.status,
};

describe('tabel (Excel)', () => {
  it('kun kataklari: soat, chiqishsiz «+», sababli belgisi, o\'tgan ish kuni yozuvsiz — «Y», kelajak va dam olish — bo\'sh', () => {
    const [tabel] = tabelSheets(MONTH, TEXT);
    expect(tabel!.header).toEqual(['№', 'F.I.Sh.', 'Lavozim', '1', '2', '3', '4', '5', 'Keldi', 'Kechikdi', 'Kechikish', 'Sababli', 'Kelmadi', 'Soat']);
    expect(tabel!.rows[0]).toEqual([1, 'Tosheva Malika', "Matematika o'qituvchisi", '8:30', '8:05', 'Y', '+', '', 3, 1, 20, 0, 1, 16.6]);
    expect(tabel!.rows[1]).toEqual([2, 'Aliyev Bobur', 'Navbatchi', 'K', '', '', '', '', 0, 0, 0, 1, 0, 0]);
    expect(tabel!.rows.at(-1)).toEqual(['', 'Belgilar']);
  });

  it('kunlik varaq: sana bo\'yicha, keyin ism bo\'yicha; izoh va kechikish bilan', () => {
    const [, daily] = tabelSheets(MONTH, TEXT);
    expect(daily!.rows).toEqual([
      ['01.10.2026', 'Aliyev Bobur', '', '', '', '', 'EXCUSED', 'Kasallik varaqasi'],
      ['01.10.2026', 'Tosheva Malika', '07:40', '16:10', '', '8:30', 'PRESENT', ''],
      ['02.10.2026', 'Tosheva Malika', '08:05', '16:10', 20, '8:05', 'LATE', ''],
      ['04.10.2026', 'Tosheva Malika', '07:40', '', '', '', 'PRESENT', ''],
    ]);
  });
});
