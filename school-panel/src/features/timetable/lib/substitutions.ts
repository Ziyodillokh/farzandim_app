import { type IsoWeekday, ServiceError, type SubstitutionView, type TimetableLessonView } from '@/data/contracts';
import { isoWeekday } from '@/data/mock/calendar';
import { isCalendarDate } from '@/data/schemas/common';
import type { TKey } from '@/i18n';
import { hasKey } from '@/i18n/translate';

/** «O'rinbosar tayinlash» formasining maydonlari (backend VALIDATION xabaridagi `maydon: kalit`). */
export type SubstitutionField = 'date' | 'periodNo' | 'staffId';
const FIELDS: readonly string[] = ['date', 'periodNo', 'staffId'] satisfies readonly SubstitutionField[];

/** Saqlangan jadvalda shu sananing hafta kunidagi darslar (raqam bo'yicha). Sana bo'sh yoki noto'g'ri — bo'sh ro'yxat. */
export function lessonsOnDate(lessons: readonly TimetableLessonView[], date: string): TimetableLessonView[] {
  if (!isCalendarDate(date)) return [];
  const weekday = isoWeekday(date);
  return lessons.filter((l) => l.weekday === weekday).sort((a, b) => a.periodNo - b.periodNo);
}

/** Shu sanada o'rinbosari bor dars raqamlari (bitta sinf ro'yxatidan). */
export function takenPeriods(items: readonly Pick<SubstitutionView, 'date' | 'periodNo'>[], date: string): ReadonlySet<number> {
  return new Set(items.filter((i) => i.date === date).map((i) => i.periodNo));
}

/** `2026-10-12` → `{ dayMonth: '12.10', weekday: 1 }` (qisqa hafta kuni tarjimasi chaqiruvchida). */
export function dayParts(date: string): { dayMonth: string; weekday: IsoWeekday } {
  const [, month = '', day = ''] = date.split('-');
  return { dayMonth: `${day}.${month}`, weekday: isoWeekday(date) };
}

/**
 * Servisning VALIDATION xatosi `maydon: errors.…` bo'lsa va kalitning tarjimasi bor bo'lsa — forma maydoni va kalit
 * (`date: errors.substitution.outOfRange` → `date`). Boshqa xato yoki noma'lum maydon/kalit — `null` (chaqiruvchi toast ko'rsatadi).
 */
export function substitutionFieldError(error: unknown): { field: SubstitutionField; key: TKey } | null {
  if (!(error instanceof ServiceError) || error.code !== 'VALIDATION') return null;
  const [rawField = '', key = ''] = error.message.split(': ');
  const field = rawField.split('.')[0] ?? '';
  if (!FIELDS.includes(field) || !key.startsWith('errors.') || !hasKey('uz', key)) return null;
  return { field: field as SubstitutionField, key: key as TKey };
}
