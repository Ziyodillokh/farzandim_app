// Rahbar telefonidagi o'quvchi kartasi — «bugungi kirish» qatori (TZ U59, D15): «Kirish · 08:41 · karta»,
// «Kartasiz · 08:41, navbatchi» yoki «Bugun kirmagan». Manba — bugungi (Toshkent kuni) birinchi IN hodisasi: karta
// tegizish (`CARD`), darvozadagi navbatchi kod bilan (`KIOSK`), bola ilovasi QR (`QR`) yoki qo'lda belgi (`MANUAL`).
// Hodisasiz tuzatish (vaqt faqat yozuvda) — qo'lda. Keyin «yo'q» / «sababli» deb tuzatilgan kun — kirish yo'q.

import { AttendanceSource, AttendanceStatus } from '@prisma/client';
import { tashkentHhmm } from '../attendance/attendance-time';

export type LeaderEntryMethod = 'CARD' | 'KIOSK' | 'QR' | 'MANUAL';

export interface LeaderEntryToday {
  /** Toshkent vaqti "HH:MM". */
  time: string;
  method: LeaderEntryMethod;
}

const NOT_IN_SCHOOL: ReadonlySet<AttendanceStatus> = new Set<AttendanceStatus>(['ABSENT', 'EXCUSED']);

export function entryMethod(source: AttendanceSource): LeaderEntryMethod {
  return source === 'CARD' || source === 'KIOSK' || source === 'QR' ? source : 'MANUAL';
}

export function entryToday(
  firstIn: { at: Date; source: AttendanceSource } | null,
  record: { status: AttendanceStatus; inAt: string | null } | null,
): LeaderEntryToday | null {
  if (record && NOT_IN_SCHOOL.has(record.status)) return null;
  if (firstIn) return { time: tashkentHhmm(firstIn.at), method: entryMethod(firstIn.source) };
  if (record?.inAt) return { time: record.inAt, method: 'MANUAL' };
  return null;
}
