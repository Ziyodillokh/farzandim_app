// «Rahbar» bosh sahifasi va davomati qoidalari (TZ U53, U54) — sof funksiyalar:
// - «Diqqat»: eng muhim 3 ta ish ustuvorlik tartibida, matnsiz (ilova tarjima qiladi), ochiladigan joy uchun id'lar;
// - yo'qlama kechikdi: sinfning 1-darsi tugagan, lekin bugun bitta ham yozuv yo'q;
// - sinflar tartibi: kechikkan yo'qlama tepada, keyin eng past foiz.

import { hhmmToMinutes } from '../attendance/attendance-time';
import { DayCounts } from '../attendance/attendance-view';
import { parsePeriods } from '../timetable/timetable-rules';

/** «Diqqat»da ko'rsatiladigan ishlar soni (TZ U53). */
export const ATTENTION_LIMIT = 3;
/** Bitta bandda id'lar chegarasi — katta maktabda javob shishmasin (`count` — haqiqiy son). */
export const ATTENTION_IDS_LIMIT = 20;
/** Smenada qo'ng'iroq jadvali bo'lmasa — 1-dars davomiyligi. */
export const DEFAULT_FIRST_LESSON_MINUTES = 45;

/** Ustuvorlik tartibida: favqulodda rejim → javobsiz erta ketish → ochiq ziddiyat → kechikkan yo'qlama. */
export const ATTENTION_KINDS = ['EMERGENCY', 'EARLY_EXIT_PENDING', 'ATTENDANCE_CONFLICT', 'ROLLCALL_LATE'] as const;
export type AttentionKind = (typeof ATTENTION_KINDS)[number];

export interface AttentionItem {
  kind: AttentionKind;
  count: number;
  /** Ochiladigan narsalar (so'rov, ziddiyat, sinf) — ko'pi bilan `ATTENTION_IDS_LIMIT`. */
  ids: string[];
  /** Tegishli sinflar (takrorsiz) — ko'pi bilan `ATTENTION_IDS_LIMIT`. */
  classIds: string[];
}

export function toAttention(kind: AttentionKind, entries: ReadonlyArray<{ id: string; classId: string | null }>): AttentionItem | null {
  if (entries.length === 0) return null;
  const classIds = [...new Set(entries.flatMap((e) => (e.classId ? [e.classId] : [])))];
  return {
    kind,
    count: entries.length,
    ids: entries.slice(0, ATTENTION_IDS_LIMIT).map((e) => e.id),
    classIds: classIds.slice(0, ATTENTION_IDS_LIMIT),
  };
}

export function topAttention(items: ReadonlyArray<AttentionItem | null>): AttentionItem[] {
  return items
    .filter((i): i is AttentionItem => i !== null)
    .sort((a, b) => ATTENTION_KINDS.indexOf(a.kind) - ATTENTION_KINDS.indexOf(b.kind))
    .slice(0, ATTENTION_LIMIT);
}

/** Sinf smenasining 1-darsi tugaydigan daqiqa (00:00 dan): qo'ng'iroq jadvalidagi birinchi dars, yo'q bo'lsa — standart. */
export function firstLessonEndMinute(shift: { start: string; periods: unknown }): number {
  const ends = parsePeriods(shift.periods)
    .filter((p) => p.kind === 'LESSON')
    .map((p) => hhmmToMinutes(p.end))
    .filter(Number.isFinite);
  if (ends.length === 0) return hhmmToMinutes(shift.start) + DEFAULT_FIRST_LESSON_MINUTES;
  return Math.min(...ends);
}

/**
 * Yo'qlama kechikdi: sinfda o'quvchi bor, 1-dars tugagan, smena hali tugamagan va bugun hech kim belgilanmagan (karta
 * ham, qo'lda ham). Smena tugagach — kechqurungacha «Diqqat»ni eskirgan band egallab turmasin.
 */
export function isRollcallLate(counts: DayCounts, minute: number, firstLessonEnd: number, shiftEnd: number): boolean {
  return counts.total > 0 && counts.total === counts.pending && minute >= firstLessonEnd && minute < shiftEnd;
}

type SortableClass = { grade: number; letter: string; className: string; rate: number | null; rollcallLate: boolean };

export function compareLeaderClasses(a: SortableClass, b: SortableClass): number {
  if (a.rollcallLate !== b.rollcallLate) return a.rollcallLate ? -1 : 1;
  const rate = (r: number | null) => (r === null ? Number.POSITIVE_INFINITY : r);
  return rate(a.rate) - rate(b.rate) || a.grade - b.grade || a.letter.localeCompare(b.letter) || a.className.localeCompare(b.className);
}
