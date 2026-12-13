// «Rahbar» rejimi (TZ U52): direktor, admin va zavuch «Parvoz Ustoz» ilovasida — butun maktab doirasida, lekin veb paneldagidan
// TOR ruxsatlar to'plami bilan. Ilovada 2FA yo'q (egasi qarori 2026-12-11): rahbar roli bilan ochilgan har qanday MOBILE
// sessiya — rahbar sessiyasi. Ishonch zanjiri panel orqali: rahbar telefonga faqat paneldan (u yerda 2FA majburiy — Q13)
// berilgan bir martalik kod bilan ulanadi, parol bilan zaxira kirish rahbarga yopiq (`LEADER_CODE_ONLY`, demo do'kon
// tekshiruvchisidan tashqari). Telefonga qaysi yo'llar ochilishini `mobile-routes.ts` (`leader`) belgilaydi; bu fayl — shu
// yo'llarda rahbar qaysi ruxsat bilan butun maktabni ko'rishi. Ro'yxat TZ U53–U61 ekranlaridan; yangi ruxsat faqat o'sha
// ekran talab qilsa qo'shiladi.

import { SchoolSessionChannel, SchoolStaffRole } from '@prisma/client';
import { roleHas, SchoolPermission } from './permissions';

export type LeaderRole = Extract<SchoolStaffRole, 'DIRECTOR' | 'ADMIN' | 'ACADEMIC_DEPUTY'>;
export const LEADER_ROLES: readonly LeaderRole[] = ['DIRECTOR', 'ADMIN', 'ACADEMIC_DEPUTY'];

export const isLeaderRole = (role: SchoolStaffRole): role is LeaderRole => (LEADER_ROLES as readonly SchoolStaffRole[]).includes(role);

/** Direktor va adminga umumiy (rol ruxsati ham bo'lishi shart — `leaderGrants`). */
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
 * Dars jadvali telefonda (2026-12-13): sinf jadvalini ko'rish / saqlash va o'rinbosar tayinlash (`timetable.manage`),
 * darsning o'qituvchisini bog'lash va jadvaldan dars yuklamasini moslash (`teaching.manage`) — tez-tez bo'ladigan
 * operativ tahrirlar, qayta tasdiqsiz. Dars yuklamasi sahifasining o'zi (yuklama qo'shish / tugatish) — faqat panelda.
 */
const LEADER_TIMETABLE: readonly SchoolPermission[] = ['timetable.manage', 'teaching.manage'];

/**
 * Telefondagi rahbar ruxsatlari. Direktor — xodim qo'shish / to'xtatish va to'lov tasdig'i bilan; admin — davomat
 * belgilash bilan, lekin to'lov tasdig'i, xodim qo'shish va sozlamalarsiz (TZ U52, U60). Davomatni direktor belgilamaydi
 * (rolida yo'q — U54). Zavuch — o'quv jarayoni: dars jadvali va ko'rish (rolidagi ruxsatlardan tashqari hech narsa).
 * Uchalasida ham dars jadvali (`LEADER_TIMETABLE`). Sozlamalar va psixologik bo'limlar telefonga hech qachon o'tmaydi.
 */
export const MOBILE_LEADER_PERMISSIONS: Record<LeaderRole, readonly SchoolPermission[]> = {
  DIRECTOR: [...LEADER_COMMON, ...LEADER_TIMETABLE, 'staff.manage', 'payments.manage'],
  ADMIN: [...LEADER_COMMON, ...LEADER_TIMETABLE, 'attendance.mark', 'attendance.correct', 'attendance.earlyExit'],
  ACADEMIC_DEPUTY: [
    ...LEADER_TIMETABLE,
    'dashboard.view', // U53 «Maktab»
    'classes.view', // U54 sinflar, dars jadvali
    'students.view', // U54 kim yo'q, U59 o'quvchi kartasi (faqat ko'rish)
    'attendance.view', // U54
    'attendance.history', // U54
    'messages.view', // U56 e'lonlar ro'yxati (yuborish — yo'q)
    'schoolMode.view', // U57 (faqat ko'rish)
    'staff.view', // U58 (faqat ko'rish)
    'reports.view', // U61
  ],
};

/** Rahbar sessiyasi uchun kerakli belgilar (guard va `/me` bir xil qoidani ishlatadi). */
export interface LeaderSessionFacts {
  role: SchoolStaffRole;
  channel: SchoolSessionChannel;
}

/**
 * MOBILE sessiya rahbar rejimidami: rahbar roli bilan ochilgan telefon sessiyasi. 2FA belgisi (`mfaAt`) endi
 * tekshirilmaydi; o'qituvchi rahbar qilinsa — mavjud telefoni yopilmaydi, keyingi so'rovda rahbar qobig'i ochiladi.
 */
export function isLeaderSession(facts: LeaderSessionFacts): boolean {
  return facts.channel === 'MOBILE' && isLeaderRole(facts.role);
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
