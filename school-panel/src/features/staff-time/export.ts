/**
 * Oylik tabel (Excel): 1-varaq — xodim × kun belgilari va jami (buxgalteriya uchun), 2-varaq — kunlik
 * batafsil ro'yxat (kelgan / ketgan vaqt, kechikish, ish vaqti, izoh).
 */
import type { StaffDayView, StaffMonth } from '@/data/contracts';
import { downloadXlsx, type XlsxCell, type XlsxSheet } from '@/lib/xlsx';
import { dayCode, type DayCodes, decimalHours, hoursLabel } from './format';

export type TabelText = {
  fileName: string;
  sheet: string;
  daySheet: string;
  no: string;
  name: string;
  position: string;
  present: string;
  late: string;
  lateMinutes: string;
  excused: string;
  absent: string;
  hours: string;
  date: string;
  in: string;
  out: string;
  status: string;
  note: string;
  codes: DayCodes;
  legend: string;
  statusLabel: (day: StaffDayView) => string;
};

/** «2026-10-20» → «20.10.2026». */
const dmy = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

export function tabelSheets(month: StaffMonth, text: TabelText): XlsxSheet[] {
  const dayNumbers = month.dates.map((d) => String(Number(d.date.slice(8))));
  const header = [text.no, text.name, text.position, ...dayNumbers, text.present, text.late, text.lateMinutes, text.excused, text.absent, text.hours];
  const rows: XlsxCell[][] = month.rows.map((r, i) => {
    const workdays = new Set(r.workdays);
    const cells = month.dates.map((d) => dayCode(r.days[d.date], workdays.has(d.date) && d.date < month.today, text.codes));
    const t = r.totals;
    return [i + 1, r.fullName, r.position, ...cells, t.present, t.late, t.lateMinutes, t.excused, t.absent, decimalHours(t.workedMinutes)];
  });
  const tabel: XlsxSheet = {
    name: text.sheet,
    header,
    rows: [...rows, [], ['', text.legend]],
    widths: [5, 32, 24, ...dayNumbers.map(() => 6), 10, 11, 13, 11, 11, 13],
  };
  const daily: XlsxCell[][] = month.rows
    .flatMap((r) => Object.values(r.days).map((day) => ({ r, day })))
    .sort((a, b) => a.day.date.localeCompare(b.day.date) || a.r.fullName.localeCompare(b.r.fullName, 'uz'))
    .map(({ r, day }) => [
      dmy(day.date),
      r.fullName,
      day.inAt ?? '',
      day.outAt ?? '',
      day.lateMinutes || '',
      day.workedMinutes === null ? '' : hoursLabel(day.workedMinutes),
      text.statusLabel(day),
      day.note ?? '',
    ]);
  const days: XlsxSheet = {
    name: text.daySheet,
    header: [text.date, text.name, text.in, text.out, text.lateMinutes, text.hours, text.status, text.note],
    rows: daily,
    widths: [12, 32, 9, 9, 13, 13, 18, 30],
  };
  return [tabel, days];
}

export function downloadTabel(month: StaffMonth, text: TabelText): void {
  downloadXlsx(text.fileName, tabelSheets(month, text));
}
