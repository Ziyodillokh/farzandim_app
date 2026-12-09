// 1-dars yo'qlamasi pushlari (TZ U37) — sof qoidalar. Oyna ochiq va yo'qlama olinmagan bo'lsa oluvchida bitta push
// turadi: dars boshidan — «boshlanish», +10 dan oyna yopilguncha — «eslatma». Oyna yopilsa yoki yo'qlama tasdiqlansa —
// hech narsa (hali yuborilmaganlari navbatdan olinadi, `roll-call-push.cron.ts`).

import { windowState } from './roll-call.rules';

/** Eslatma 1-dars boshidan shuncha daqiqadan keyin (U37). Eng qisqa oyna (15) ham undan uzun. */
export const ROLLCALL_REMINDER_AFTER = 10;

export type RollCallPushStep = 'START' | 'REMINDER';

export function dueRollCallPush(lessonStart: number, windowMinutes: number, minute: number, taken: boolean): RollCallPushStep | null {
  if (taken || windowState(lessonStart, windowMinutes, minute) !== 'OPEN') return null;
  return minute >= lessonStart + ROLLCALL_REMINDER_AFTER ? 'REMINDER' : 'START';
}

/** Navbatdagi kalit: sinf va kun bo'yicha bitta boshlanish va bitta eslatma. */
export const rollCallPushKey = (step: RollCallPushStep, classId: string, date: string) =>
  `${step === 'START' ? 'ROLLCALL' : 'ROLLCALL_REMINDER'}:${classId}:${date}`;
