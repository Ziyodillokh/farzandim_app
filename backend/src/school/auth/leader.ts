// «Rahbar» rejimi (TZ U52): direktor va admin «Parvoz Ustoz» ilovasida — butun maktab doirasida, lekin veb paneldagidan
// TOR ruxsatlar to'plami bilan va faqat 2FA bilan ochilgan MOBILE sessiyada (demo do'kon tekshiruvchisi — egasi qarori
// bilan ozod, TZ U05). Telefonga qaysi yo'llar ochilishini `mobile-routes.ts` (`leader`) belgilaydi; bu fayl — shu yo'llarda
// rahbar qaysi ruxsat bilan butun maktabni ko'rishi. Ro'yxat TZ U53–U61 ekranlaridan; yangi ruxsat faqat o'sha ekran
// talab qilsa qo'shiladi.

import { SchoolSessionChannel, SchoolStaffRole } from '@prisma/client';
import { roleHas, SchoolPermission } from './permissions';

export type LeaderRole = Extract<SchoolStaffRole, 'DIRECTOR' | 'ADMIN'>;
export const LEADER_ROLES: readonly LeaderRole[] = ['DIRECTOR', 'ADMIN'];

export const isLeaderRole = (role: SchoolStaffRole): role is LeaderRole => (LEADER_ROLES as readonly SchoolStaffRole[]).includes(role);

/** Ikkala rahbarga umumiy (rol ruxsati ham bo'lishi shart — `leaderGrants`). */
const LEADER_COMMON: readonly SchoolPermission[] = [
  'dashboard.view', // U53 «Maktab»
  'classes.view', // U54 sinflar
  'students.view', // U54 kim yo'q, U59 o'quvchi kartasi
  'students.manage', // U59 karta bloki
  'attendance.view', // U54
  'attendance.history', // U54
  'messages.view', // U55
  'inbox.parents', // U55
  'messages.sendSchool', // U56 e'lon — butun maktab
  'messages.sendClass', // U56 e'lon — sinflar
  'schoolMode.view', // U57
  'schoolMode.exception', // U57 istisnoni bekor qilish (yaratish — panelda)
  'schoolMode.emergency', // U57 favqulodda rejim
  'reminders.manage', // U57 eslatmalar — telefonda faqat ro'yxat (yozish yo'llari mobilga ochilmagan)
  'staff.view', // U58
  'staff.appAccess', // U58 ilovadan chiqarish, QR taklif
  'payments.view', // U60
  'reports.view', // U61
  'audit.view', // U61
];

/**
 * Telefondagi rahbar ruxsatlari. Direktor — xodim qo'shish / to'xtatish va to'lov tasdig'i bilan; admin — davomat
 * belgilash bilan, lekin to'lov tasdig'i, xodim qo'shish va sozlamalarsiz (TZ U52, U60). Davomatni direktor belgilamaydi
 * (rolida yo'q — U54). Sozlamalar, dars yuklamasi, jadval, psixologik bo'limlar telefonga hech qachon o'tmaydi.
 */
export const MOBILE_LEADER_PERMISSIONS: Record<LeaderRole, readonly SchoolPermission[]> = {
  DIRECTOR: [...LEADER_COMMON, 'staff.manage', 'payments.manage'],
  ADMIN: [...LEADER_COMMON, 'attendance.mark', 'attendance.correct', 'attendance.earlyExit'],
};

/** Rahbar sessiyasi uchun kerakli belgilar (guard, refresh va `/me` bir xil qoidani ishlatadi). */
export interface LeaderSessionFacts {
  role: SchoolStaffRole;
  channel: SchoolSessionChannel;
  mfaAt: Date | null;
  /** Demo maktabdagi do'kon tekshiruvchisi (`isStoreReviewer`) — 2FA siz (TZ U05). */
  reviewer: boolean;
}

/** MOBILE sessiya rahbar rejimidami: rahbar roli + 2FA bilan ochilgan (yoki demo tekshiruvchi). */
export function isLeaderSession(facts: LeaderSessionFacts): boolean {
  return facts.channel === 'MOBILE' && isLeaderRole(facts.role) && (facts.mfaAt !== null || facts.reviewer);
}

/**
 * 2FA siz ochilgan MOBILE sessiya, xodim esa endi rahbar (masalan, o'qituvchi admin qilindi): rahbar 2FA siz ulanmaydi —
 * sessiya yopiladi, telefon 2FA bilan qayta ulanadi.
 */
export function needsLeaderReconnect(facts: LeaderSessionFacts): boolean {
  return facts.channel === 'MOBILE' && isLeaderRole(facts.role) && facts.mfaAt === null && !facts.reviewer;
}

/** Rahbar sessiyasida shu ruxsat butun maktab bo'yicha beriladimi (rol ruxsati ham shart). */
export function leaderGrants(
  actor: { role: SchoolStaffRole; channel?: SchoolSessionChannel; leader?: boolean },
  permission: SchoolPermission,
): boolean {
  return (
    actor.channel === 'MOBILE' &&
    actor.leader === true &&
    isLeaderRole(actor.role) &&
    roleHas(actor.role, permission) &&
    MOBILE_LEADER_PERMISSIONS[actor.role].includes(permission)
  );
}
