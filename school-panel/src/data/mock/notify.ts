import type { StaffNotification } from '@/data/contracts';
import { type Actor, isSchoolWide } from './context';
import type { Tables } from './tables';

/** Saqlanadigan bildirishnomalar soni chegarasi (eng eskilari tashlanadi). */
export const MAX_NOTIFICATIONS = 200;

/** Qo'shish yoki yangilash (bir xil id — almashtiriladi). */
export function pushNotification(t: Tables, n: Omit<StaffNotification, 'id'> & { id?: string }): StaffNotification {
  const item: StaffNotification = { ...n, id: n.id ?? `ntf-${n.kind.toLowerCase()}-${Date.parse(n.at) || Date.now()}` };
  const rest = (t.notifications ?? []).filter((x) => x.id !== item.id);
  t.notifications = [...rest, item].slice(-MAX_NOTIFICATIONS);
  return item;
}

/**
 * Foydalanuvchi ko'ra oladigan saqlangan bildirishnomalar (backend `storedWhere` bilan bir xil, rol bo'yicha, TZ P14):
 * - nishonlangan (`staffIds` da shu xodim) — sinfi xodim ishlaydigan sinflardan biri (dars yuklamasi yoki rahbarlik);
 * - rolga umumiy (`staffIds` bo'sh) — faqat o'z (rahbarlik) sinflari.
 * `classIds: null` — sinfga bog'lanmagan; `[]` — sinfsiz o'quvchi: faqat butun maktab doirasidagilarga.
 */
export function notificationsFor(t: Tables, actor: Actor): StaffNotification[] {
  const wide = isSchoolWide(actor);
  const working = [...new Set([...actor.teachingClassIds, ...actor.homeroomClassIds])];
  const inClasses = (classIds: string[] | null, ids: string[]) => classIds === null || wide || classIds.some((c) => ids.includes(c));
  return (t.notifications ?? []).filter((n) => {
    if (!n.roles.includes(actor.role)) return false;
    if (n.staffIds && n.staffIds.length > 0) return n.staffIds.includes(actor.staffId) && inClasses(n.classIds, working);
    return inClasses(n.classIds, actor.homeroomClassIds);
  });
}

/** So'nggi `windowHours` soatdagi faol xavfsizlik signallari soni (bosh sahifa ogohlantirishi uchun). */
export function activeSafetySignals(t: Tables, actor: Actor, nowMs: number, windowHours = 24): number {
  const from = nowMs - windowHours * 3_600_000;
  return notificationsFor(t, actor).filter((n) => n.kind === 'SAFETY_SIGNAL' && Date.parse(n.at) >= from && Date.parse(n.at) <= nowMs).length;
}
