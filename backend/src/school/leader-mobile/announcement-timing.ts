// Rahbar e'loni vaqti (TZ U56): sukut bo'yicha tanaffusda — auditoriya sinflaridan birortasi ham darsda bo'lmagan birinchi
// daqiqa (bolaga ham push ketadi, dars paytida telefon jiringlamasin). Dars yo'q, tanaffus, dam olish yoki bayram — darhol.

import { bellPhase, hhmmToMinutes, ShiftLike } from '../school-mode/school-mode-time';

/** Ketma-ket darslarni chetlab o'tish chegarasi (buzuq jadvalda cheksiz aylanmasin). */
const MAX_HOPS = 24;

/** Toshkent daqiqasi: yuborish shu daqiqada; `null` — hozir. */
export function breakMinute(
  shifts: readonly ShiftLike[],
  day: string,
  minute: number,
  holidays: ReadonlyArray<{ date: string }>,
): number | null {
  let at = minute;
  for (let hop = 0; hop < MAX_HOPS; hop++) {
    const lessonEnds = shifts
      .map((s) => bellPhase(s, day, at, holidays))
      .flatMap((phase) => (phase.kind === 'LESSON' ? [hhmmToMinutes(phase.endsAt)] : []));
    if (lessonEnds.length === 0) return at === minute ? null : at;
    at = Math.max(...lessonEnds);
  }
  return at;
}
