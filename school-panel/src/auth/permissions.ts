import type { RoleKey } from '@/data/contracts';

/**
 * Ruxsatlar — TZ 2.1 matritsasining YAGONA manbasi. Menyu, sahifa himoyasi,
 * tugmalar va mock servislar shu ro'yxatdan foydalanadi.
 */
export const PERMISSIONS = [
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
  /** «Parvoz Gate» kirish nuqtasi qurilmalari (backend bilan bir xil). */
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

export type Permission = (typeof PERMISSIONS)[number];

/** SCHOOL — butun maktab; OWN_CLASS — faqat biriktirilgan sinf(lar). */
export type Scope = 'SCHOOL' | 'OWN_CLASS';

export type RoleDefinition = { key: RoleKey; scope: Scope; permissions: readonly Permission[] };

export const ROLES: Record<RoleKey, RoleDefinition> = {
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
   * qabul qilmaydi va qarz hisoblamaydi). O'quvchi kartasi, davomat, xabarlar va maxfiy bo'limlarga kirmaydi.
   */
  ACCOUNTANT: {
    key: 'ACCOUNTANT',
    scope: 'SCHOOL',
    permissions: ['dashboard.view', 'staffTime.view', 'payments.view', 'payments.manage'],
  },
  /**
   * Zavuch — o'quv ishlari bo'yicha direktor o'rinbosari (butun maktab): dars jadvali, dars yuklamasi va o'rinbosarlar;
   * o'quv jarayonini ko'radi. Xodim boshqaruvi, to'lovlar, sozlamalar, davomat belgilash va maxfiy bo'limlar — yo'q.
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

export function roleHas(role: RoleKey, permission: Permission): boolean {
  return ROLES[role].permissions.includes(permission);
}

/**
 * Sinf bog'lanishi (TZ P14, backend `classBindingOf` bilan bir xil): sinf doirasidagi ruxsat qaysi sinflarda amal qiladi.
 * - TEACHING — fan o'qituvchisi vakolati: dars yuklamasi bor HAR BIR sinfda (va o'z sinfida);
 * - HOMEROOM — sinf rahbari vakolati: faqat o'zi rahbar bo'lgan sinfda.
 * Fan o'qituvchisi ruxsatlari — aynan TEACHER rolining to'plami; qolgan har bir ruxsat — faqat rahbarlik sinfida.
 */
export type ClassBinding = 'TEACHING' | 'HOMEROOM';

const TEACHING_PERMISSIONS: ReadonlySet<Permission> = new Set(ROLES.TEACHER.permissions);

export function classBindingOf(permission: Permission): ClassBinding {
  return TEACHING_PERMISSIONS.has(permission) ? 'TEACHING' : 'HOMEROOM';
}
