// «Sababli» ariza sanalari (TZ U35): bugundan 3 o'quv kuni orqaga va 7 o'quv kuni oldinga; faol ariza qamragan kun.
// Bog'liqliksiz (servis va cron'lar import qiladi — DI aylanasi yo'q).

import { AbsenceNoticeStatus, Prisma } from '@prisma/client';
import { addDays } from '../../common/time/tashkent';
import { dateRange, isSchoolDay } from './attendance-time';

export const NOTICE_DAYS_BACK = 3;
export const NOTICE_DAYS_FORWARD = 7;
/** Uzoq ta'tilda o'quv kunini qidirish chegarasi (kalendar kuni). */
const SCAN_LIMIT_DAYS = 60;

/** Faol ariza — shu kunlarga «kelmadi» ketmaydi (P29 yo'qlamasi ham «Sababli» ni shundan oladi). */
export const ACTIVE_NOTICE_STATUSES: readonly AbsenceNoticeStatus[] = ['PENDING', 'CONFIRMED'];

type Shift = { weekdays: number[] } | null | undefined;

export interface NoticeWindow {
  earliest: string;
  latest: string;
}

/** `today` dan `step` tomonga `count`-o'quv kuni (bugun sanalmaydi); topilmasa — qidiruv chegarasidagi kun. */
function nthSchoolDay(today: string, step: 1 | -1, count: number, shift: Shift, holidays: ReadonlySet<string>): string {
  let day = today;
  let found = 0;
  for (let i = 0; i < SCAN_LIMIT_DAYS; i += 1) {
    day = addDays(day, step);
    if (isSchoolDay(day, shift, holidays)) {
      found += 1;
      if (found === count) return day;
    }
  }
  return day;
}

/** Ota-ona tanlay oladigan oraliq: 3-o'quv kuni orqada … 7-o'quv kuni oldinda (bugun — ichida). */
export function noticeWindow(today: string, shift: Shift, holidays: ReadonlySet<string>): NoticeWindow {
  return {
    earliest: nthSchoolDay(today, -1, NOTICE_DAYS_BACK, shift, holidays),
    latest: nthSchoolDay(today, 1, NOTICE_DAYS_FORWARD, shift, holidays),
  };
}

/** Sanalar xatosi (`maydon: kalit`) yoki `null`. Chegaralar — o'quv kuni (dam olish kunidan boshlanmaydi). */
export function noticeDatesError(
  fromDate: string,
  toDate: string,
  window: NoticeWindow,
  shift: Shift,
  holidays: ReadonlySet<string>,
): string | null {
  if (toDate < fromDate) return 'toDate: errors.form.endBeforeStart';
  if (fromDate < window.earliest || fromDate > window.latest) return 'fromDate: errors.absence.outOfRange';
  if (toDate > window.latest) return 'toDate: errors.absence.outOfRange';
  if (!isSchoolDay(fromDate, shift, holidays)) return 'fromDate: errors.absence.notSchoolDay';
  if (!isSchoolDay(toDate, shift, holidays)) return 'toDate: errors.absence.notSchoolDay';
  return null;
}

/** Oraliqdagi o'quv kunlari (`upTo` dan keyingilari kirmaydi). */
export function schoolDaysIn(fromDate: string, toDate: string, upTo: string, shift: Shift, holidays: ReadonlySet<string>): string[] {
  const last = toDate < upTo ? toDate : upTo;
  if (last < fromDate) return [];
  return dateRange(fromDate, last).filter((day) => isSchoolDay(day, shift, holidays));
}

/** Prisma `where`: `date` kunini qamragan faol (PENDING yoki CONFIRMED) ariza. */
export function coveringWhere(date: string): Prisma.SchoolAbsenceNoticeWhereInput {
  return { status: { in: [...ACTIVE_NOTICE_STATUSES] }, fromDate: { lte: date }, toDate: { gte: date } };
}
