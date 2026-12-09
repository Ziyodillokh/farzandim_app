// 1-dars yo'qlamasi qoidalari (TZ U37–U39, Q02) — sof funksiyalar. Yo'qlama eshik ma'lumotidan oldindan to'ldiriladi,
// o'qituvchi faqat istisnolarni belgilaydi (U38); natija U39 jadvali bo'yicha yoziladi. «Sababli» va mavjud yozuvlar
// (sinf rahbari tuzatishlari ham) hech qachon ustidan yozilmaydi.

import { AttendanceSource, AttendanceStatus, SchoolRollCallOutcome } from '@prisma/client';

/** Yo'qlama oynasi (Q02): 1-dars boshidan, daqiqa. */
export const ROLL_CALL_WINDOW = { min: 15, max: 30, default: 20 } as const;

/** O'qituvchi qo'yadigan belgi (U38): «Darsda», «Kechikdi», «Kelmadi», «Darsda yo'q». */
export const ROLL_CALL_MARKS = ['IN_CLASS', 'LATE', 'ABSENT', 'NOT_IN_CLASS'] as const;
export type RollCallMark = (typeof ROLL_CALL_MARKS)[number];

export interface RollCallStudent {
  /** Bugun eshikdan kirgan (kirish hodisasi bor). */
  entered: boolean;
  /** Bugungi yozuv holati (yo'q — null). */
  recordStatus: AttendanceStatus | null;
  /** Bugungi yozuv manbai (yo'q — null): `SYSTEM` — «kelmadi» cron'i yozgan. */
  recordSource?: AttendanceSource | null;
}

/** «Sababli» — bugungi yozuv `EXCUSED` (P30 «Sababli» arizasi ham shu yerga qo'shiladi). */
export const isExcused = (s: RollCallStudent) => s.recordStatus === 'EXCUSED';

/**
 * Standart natija (U38): «Sababli» — EXCUSED; eshikdan kirgan — darsda; kirmagan — kelmadi. Sinfda bugun hech kim
 * eshikdan kirmagan bo'lsa (eshik ma'lumoti yo'q) — hamma standart «Darsda».
 */
export function defaultOutcome(student: RollCallStudent, doorData: boolean): SchoolRollCallOutcome {
  if (isExcused(student)) return 'EXCUSED';
  if (!doorData || student.entered) return 'IN_CLASS';
  return 'ABSENT';
}

/**
 * O'qituvchi belgisi bilan yakuniy natija; noto'g'ri belgi — `null` (xato). «Sababli» o'zgarmaydi (belgi e'tiborsiz).
 * Kirgan o'quvchiga faqat «Darsda» / «Darsda yo'q»; kirmaganga — «Darsda» / «Kechikdi» / «Kelmadi».
 */
export function finalOutcome(student: RollCallStudent, doorData: boolean, mark: RollCallMark | undefined): SchoolRollCallOutcome | null {
  if (isExcused(student)) return 'EXCUSED';
  if (!mark) return defaultOutcome(student, doorData);
  if (student.entered) return mark === 'IN_CLASS' || mark === 'NOT_IN_CLASS' ? mark : null;
  return mark === 'NOT_IN_CLASS' ? null : mark;
}

/**
 * Natijaning davomatga ta'siri (ROLLCALL rejimi, U39). Bugun yozuvi bor o'quvchiga yangi yozuv yo'q; yagona istisno —
 * cron yozgan «kelmadi» (ABSENT / SYSTEM): o'qituvchi «Darsda» yoki «Kechikdi» desa, u tuzatiladi (`UPGRADE`).
 * «Sababli», sinf rahbari tuzatishlari va boshqa qo'lda / eshikdan yozilgan yozuvlar o'zgarmaydi.
 */
export type RollCallEffect =
  | { kind: 'CREATE'; status: AttendanceStatus }
  | { kind: 'UPGRADE'; status: AttendanceStatus }
  | { kind: 'CONFLICT' }
  | { kind: 'NONE' };

const CREATES: Partial<Record<SchoolRollCallOutcome, AttendanceStatus>> = { IN_CLASS: 'PRESENT', LATE: 'LATE', ABSENT: 'ABSENT' };

export const isSystemAbsent = (s: RollCallStudent) => s.recordStatus === 'ABSENT' && s.recordSource === 'SYSTEM';

export function effectOf(student: RollCallStudent, outcome: SchoolRollCallOutcome): RollCallEffect {
  if (outcome === 'NOT_IN_CLASS') return student.entered ? { kind: 'CONFLICT' } : { kind: 'NONE' };
  const status = CREATES[outcome];
  if (!status) return { kind: 'NONE' };
  if (student.recordStatus === null) return { kind: 'CREATE', status };
  return isSystemAbsent(student) && status !== 'ABSENT' ? { kind: 'UPGRADE', status } : { kind: 'NONE' };
}

export type RollCallWindow = 'BEFORE' | 'OPEN' | 'CLOSED';

/** Oyna 1-dars boshida ochiladi va `windowMinutes` dan keyin yopiladi (U37). */
export function windowState(lessonStart: number, windowMinutes: number, minute: number): RollCallWindow {
  if (minute < lessonStart) return 'BEFORE';
  return minute < lessonStart + windowMinutes ? 'OPEN' : 'CLOSED';
}
