// Xodim pushini yetkazish qoidalari (TZ U42–U43) — sof funksiyalar, dispetcher har daqiqada qo'llaydi:
// - `NOW` (shoshilinch: olib ketishgacha oz qolgan erta ketish, bugungi xabarnoma, ziddiyat) — ish vaqtida darhol, darsda
//   ham, kunlik chegaradan tashqari; sokin vaqtda — ertalabki yig'maga (o'qituvchi shaxsan rozi bo'lsa — darhol);
// - `NEXT_BREAK` (qolganlari) — o'qituvchining joriy darsi tugaganda, dars bo'lmasa darhol; sokin vaqtda — yig'maga;
//   kuniga ko'pi bilan `DAILY_PUSH_CAP` ta, ortig'i ERTANGI yig'maga;
// - `AFTER_LESSONS` (uy ishlari yig'masi, U24) — kuniga bir marta, «chiqarish paytida» (o'qituvchining bugungi oxirgi darsi
//   tugagach, darsi bo'lmasa 15:00): shu paytgacha yig'ilganlar bitta pushda; keyin kelganlar ertangi chiqarish paytini
//   kutadi; dars paytida va sokin vaqtda hech qachon (yig'maga ham tushmaydi); chegaraga kirmaydi;
// - yig'ma (`DIGEST`) — sokin vaqt tugagach birinchi darssiz daqiqada bitta push (toifalar soni bilan).

export type StaffPushUrgency = 'NOW' | 'NEXT_BREAK' | 'AFTER_LESSONS';
export type HoldReason = 'QUIET' | 'CAP';
export type Decision = 'SEND' | 'WAIT' | 'HOLD_QUIET' | 'HOLD_CAP';

/** Bir o'qituvchiga kuniga shoshilinch bo'lmagan pushlar chegarasi (U43). */
export const DAILY_PUSH_CAP = 8;

export interface StaffMoment {
  quiet: boolean;
  inLesson: boolean;
  /** O'qituvchi sokin vaqtda ham shoshilinch pushlarga rozi (U41, shaxsiy). */
  urgentDuringQuiet: boolean;
  /** Bugun yuborilgan shoshilinch bo'lmagan pushlar. */
  sentToday: number;
  /** Bugungi chiqarish payti (oxirgi dars tugashi yoki 15:00) o'tgan. */
  releasePassed: boolean;
  /** Bugun `AFTER_LESSONS` push allaqachon ketgan. */
  afterLessonsSentToday: boolean;
}

/** `createdBeforeRelease` — faqat AFTER_LESSONS uchun: element bugungi chiqarish paytidan oldin paydo bo'lgan. */
export function decide(item: { urgency: StaffPushUrgency; createdBeforeRelease?: boolean }, moment: StaffMoment): Decision {
  if (item.urgency === 'AFTER_LESSONS') {
    const ready = !moment.quiet && !moment.inLesson && moment.releasePassed && item.createdBeforeRelease === true;
    return ready && !moment.afterLessonsSentToday ? 'SEND' : 'WAIT';
  }
  if (item.urgency === 'NOW') return moment.quiet && !moment.urgentDuringQuiet ? 'HOLD_QUIET' : 'SEND';
  if (moment.quiet) return 'HOLD_QUIET';
  if (moment.inLesson) return 'WAIT';
  return moment.sentToday >= DAILY_PUSH_CAP ? 'HOLD_CAP' : 'SEND';
}

/**
 * Ushlab turilgan element yig'maga hozir kiradimi: sokin vaqt tugagan va dars yo'q; chegaradan oshgani — faqat keyingi
 * kun (o'sha kuni yana bir push bo'lmasin).
 */
export function inDigest(held: { holdReason: HoldReason; heldDay: string }, moment: { quiet: boolean; inLesson: boolean; day: string }): boolean {
  if (moment.quiet || moment.inLesson) return false;
  return held.holdReason === 'QUIET' || held.heldDay < moment.day;
}
