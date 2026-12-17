// Maktab paneli ruxsatlari — panel `school-panel/src/auth/permissions.ts`
// bilan BIR XIL matritsa (TZ 2.1). Backend haqiqat manbai: panel http
// rejimida rol ruxsatlarini `/school/auth/me` javobidan oladi.

import { SchoolStaffRole } from '@prisma/client';

/** `@SchoolPermissions(...)` metama'lumot kaliti. */
/** Vaqtinchalik parol bilan ham ochiq yo'llar (`/me`, parol almashtirish). */
export const SCHOOL_TEMP_PASSWORD_OK_KEY = 'school:tempPasswordOk';
/** Q13: 2FA hali yoqilmagan direktor / admin ham chaqira oladigan yo'l (`/me`, parol, 2FA yoqish). */
export const SCHOOL_TOTP_SETUP_OK_KEY = 'school:totpSetupOk';
export const SCHOOL_PERMISSIONS_KEY = 'school:permissions';
/** `@MobileAllowed()` metama'lumot kaliti: MOBILE sessiya faqat shu belgili yo'llarga kiradi (TZ P06). */
export const SCHOOL_MOBILE_ALLOWED_KEY = 'school:mobileAllowed';
/** `any` — har qanday telefon sessiyasiga (ruxsat / vakolat servisda); `leader` — faqat rahbar sessiyasiga (TZ U52). */
export type MobileRouteKind = 'any' | 'leader';

export const SCHOOL_PERMISSIONS = [
  'dashboard.view',
  'settings.manage',
  'staff.view',
  'staff.manage',
  'staff.appAccess',
  'staffTime.view',
  'staffTime.manage',
  'audit.view',
  'demo.reset',
  'classes.view',
  'classes.manage',
  'teaching.manage',
  'timetable.manage',
  'students.view',
  'students.manage',
  'guardians.link',
  'schoolMode.view',
  'schoolMode.manage',
  'schoolMode.exception',
  'schoolMode.emergency',
  'attendance.view',
  'attendance.history',
  'attendance.mark',
  'attendance.correct',
  'attendance.earlyExit',
  'attendance.kiosk',
  /** «Parvoz Gate» kirish nuqtasi qurilmalari: qo'shish, ulash kodi, o'chirish (davomat yozadigan kalit beradi). */
  'gates.manage',
  'messages.view',
  'messages.sendSchool',
  'messages.sendClass',
  'reminders.manage',
  'payments.view',
  'payments.manage',
  'care.aggregate',
  'care.individual',
  'care.surveys',
  'care.settings',
  'learning.view',
  'learning.assign',
  'reports.view',
  'assessments.manage',
  'development.view',
  'development.individual',
  'inbox.parents',
] as const;

export type SchoolPermission = (typeof SCHOOL_PERMISSIONS)[number];

/** SCHOOL — butun maktab; OWN_CLASS — faqat biriktirilgan sinf(lar). */
export type SchoolScope = 'SCHOOL' | 'OWN_CLASS';

export interface SchoolRoleDefinition {
  key: SchoolStaffRole;
  scope: SchoolScope;
  permissions: readonly SchoolPermission[];
}

export const SCHOOL_ROLES: Record<SchoolStaffRole, SchoolRoleDefinition> = {
  DIRECTOR: {
    key: 'DIRECTOR',
    scope: 'SCHOOL',
    permissions: [
      'dashboard.view',
      'settings.manage',
      'staff.view',
      'staff.manage',
      'staff.appAccess',
      'staffTime.view',
      'staffTime.manage',
      'audit.view',
      'demo.reset',
      'classes.view',
      'classes.manage',
      'teaching.manage',
      'timetable.manage',
      'students.view',
      'students.manage',
      'guardians.link',
      'schoolMode.view',
      'schoolMode.manage',
      'schoolMode.exception',
      'schoolMode.emergency',
      'attendance.view',
      'attendance.history',
      'gates.manage',
      'messages.view',
      'messages.sendSchool',
      'messages.sendClass',
      'reminders.manage',
      'payments.view',
      'payments.manage',
      'care.aggregate',
      'care.settings',
      'learning.view',
      'learning.assign',
      'reports.view',
      'development.view',
      'inbox.parents',
    ],
  },
  ADMIN: {
    key: 'ADMIN',
    scope: 'SCHOOL',
    permissions: [
      'dashboard.view',
      'staff.view',
      'staff.appAccess',
      'staffTime.view',
      'staffTime.manage',
      'audit.view',
      'classes.view',
      'classes.manage',
      'teaching.manage',
      'timetable.manage',
      'students.view',
      'students.manage',
      'guardians.link',
      'schoolMode.view',
      'schoolMode.manage',
      'schoolMode.exception',
      'schoolMode.emergency',
      'attendance.view',
      'attendance.history',
      'attendance.mark',
      'attendance.correct',
      'attendance.earlyExit',
      'attendance.kiosk',
      'gates.manage',
      'messages.view',
      'messages.sendSchool',
      'messages.sendClass',
      'reminders.manage',
      'payments.view',
      'payments.manage',
      'care.aggregate',
      'care.settings',
      'learning.view',
      'learning.assign',
      'reports.view',
      'development.view',
      'inbox.parents',
    ],
  },
  HOMEROOM: {
    key: 'HOMEROOM',
    scope: 'OWN_CLASS',
    permissions: [
      'dashboard.view',
      'classes.view',
      'timetable.manage',
      'students.view',
      'guardians.link',
      'schoolMode.view',
      'schoolMode.exception',
      'attendance.view',
      'attendance.history',
      'attendance.mark',
      'attendance.correct',
      'attendance.earlyExit',
      'messages.view',
      'messages.sendClass',
      'payments.view',
      'learning.view',
      'learning.assign',
      'development.view',
      'development.individual',
      'inbox.parents',
    ],
  },
  PSYCHOLOGIST: {
    key: 'PSYCHOLOGIST',
    scope: 'SCHOOL',
    permissions: [
      'dashboard.view',
      'students.view',
      'care.aggregate',
      'care.individual',
      'care.surveys',
      'care.settings',
      'assessments.manage',
      'development.view',
      'development.individual',
      'inbox.parents',
    ],
  },
  DUTY: {
    key: 'DUTY',
    scope: 'SCHOOL',
    permissions: ['dashboard.view', 'attendance.view', 'attendance.mark', 'attendance.kiosk'],
  },
  TEACHER: {
    key: 'TEACHER',
    scope: 'OWN_CLASS',
    permissions: ['dashboard.view', 'classes.view', 'students.view', 'attendance.view', 'learning.view', 'learning.assign', 'inbox.parents'],
  },
  /**
   * Buxgalter — to'lov eslatmalari va ota-onaning "to'ladim, tekshiring" so'rovlari (TZ 4.5: platforma pul
   * qabul qilmaydi va qarz hisoblamaydi, faqat keyingi sana). O'quvchi kartasi, davomat, xabarlar va maxfiy
   * bo'limlarga kirmaydi. Eslatma yaratish oynasidagi sinf va vasiy tanlovi `payments.manage` bilan ochiq
   * (vasiylar — taklif kodisiz, qarang `GuardiansService.list`).
   */
  ACCOUNTANT: {
    key: 'ACCOUNTANT',
    scope: 'SCHOOL',
    permissions: ['dashboard.view', 'staffTime.view', 'payments.view', 'payments.manage'],
  },
  /**
   * Zavuch — o'quv ishlari bo'yicha direktor o'rinbosari (butun maktab, sinf bilan cheklanmaydi): dars jadvali, dars
   * yuklamasi va o'rinbosarlar; o'quv jarayonini ko'radi (sinflar, xodimlar va ularning vaqti, o'quvchilar, davomat,
   * o'quv natijalari, hisobotlar, xabarlar, School Mode). Xodim boshqaruvi, to'lovlar, sozlamalar, davomat belgilash va
   * maxfiy (psixologik) bo'limlar — yo'q.
   */
  ACADEMIC_DEPUTY: {
    key: 'ACADEMIC_DEPUTY',
    scope: 'SCHOOL',
    permissions: [
      'dashboard.view',
      'classes.view',
      'timetable.manage',
      'teaching.manage',
      'staff.view',
      'staffTime.view',
      'students.view',
      'attendance.view',
      'attendance.history',
      'learning.view',
      'reports.view',
      'messages.view',
      'schoolMode.view',
    ],
  },
};

export function roleHas(role: SchoolStaffRole, permission: SchoolPermission): boolean {
  return SCHOOL_ROLES[role].permissions.includes(permission);
}

/**
 * Sinf bog'lanishi (TZ P14): sinf doirasidagi ruxsat qaysi sinflarda amal qiladi.
 * - TEACHING — fan o'qituvchisi vakolati: dars yuklamasi bor HAR BIR sinfda (va o'z sinfida);
 * - HOMEROOM — sinf rahbari vakolati: faqat o'zi rahbar bo'lgan sinfda.
 * Fan o'qituvchisi ruxsatlari — aynan TEACHER rolining to'plami; qolgan har bir ruxsat — faqat rahbarlik sinfida.
 */
export type ClassBinding = 'TEACHING' | 'HOMEROOM';
const TEACHING_PERMISSIONS: ReadonlySet<SchoolPermission> = new Set(SCHOOL_ROLES.TEACHER.permissions);
export const classBindingOf = (permission: SchoolPermission): ClassBinding =>
  TEACHING_PERMISSIONS.has(permission) ? 'TEACHING' : 'HOMEROOM';

/**
 * Himoyalangan rollar — bolaning maxfiy ma'lumotiga (murojaat matni, test
 * javoblari) kiradi. `staff.manage` (direktor) ularni yarata, ularga ko'tara
 * yoki ularning login / parolini o'rnata olmaydi — aks holda direktor o'zi
 * "psixolog" hisobi ochib, 403 matritsasini chetlab o'tardi. Faqat operator
 * (`scripts/school/create-staff.ts`) beradi.
 */
export const PROTECTED_ROLES: readonly SchoolStaffRole[] = (Object.keys(SCHOOL_ROLES) as SchoolStaffRole[]).filter(
  (role) => roleHas(role, 'care.individual') || roleHas(role, 'assessments.manage'),
);

export const isProtectedRole = (role: SchoolStaffRole) => PROTECTED_ROLES.includes(role);

/** Sinf doirasidagi rollar — faqat shularda `classIds` saqlanadi. */
export const CLASS_SCOPED_ROLES: readonly SchoolStaffRole[] = ['HOMEROOM', 'TEACHER'];
