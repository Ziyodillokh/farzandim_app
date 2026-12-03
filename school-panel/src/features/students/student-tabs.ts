import type { Permission } from '@/auth/permissions';

/** O'quvchi 360° kartasi tablari (URL: `?tab=`). */
export const STUDENT_TABS = ['profile', 'attendance', 'development', 'history', 'notes', 'access'] as const;
export type StudentTab = (typeof STUDENT_TABS)[number];

/**
 * Rol bo'yicha tablar:
 * - psixolog: profil (minimal) + rivojlanish;
 * - direktor/admin: profil, davomat, tarix, eslatmalar (`development.individual` yo'q);
 * - sinf rahbari: barchasi (servis o'z sinfi bilan cheklaydi).
 * Ota-onaga ulash huquqi yo'q rollar (psixolog, o'qituvchi) shaxsiy ma'lumotlarni ko'rmaydi; `restricted` — server shu
 * o'quvchini qisqartirib bergan (xodim uning sinfida faqat dars beradi): shaxsiy tablar ham yo'q.
 * «Kirish» (taklif kodi, kirish ma'lumotlari, tiklash so'rovlari): `guardians.link` yoki `students.manage`.
 */
/**
 * Rahbarlik huquqi bor-u, o'quvchi qisqartirilgan — xodim bu sinfda faqat dars beradi (TZ P14): sinf rahbari ruxsatlari
 * (davomat belgilash, istisno, tahrirlash…) bu o'quvchiga amal qilmaydi. Psixolog (butun maktab, ulash huquqisiz — doim
 * qisqartirilgan) bunga kirmaydi: uning ruxsatlari butun maktabga.
 */
export function isClassRestricted(can: (permission: Permission) => boolean, restricted: boolean): boolean {
  return restricted && can('guardians.link');
}

export function visibleStudentTabs(can: (permission: Permission) => boolean, restricted = false): StudentTab[] {
  const personal = can('guardians.link') && !restricted;
  const classRestricted = isClassRestricted(can, restricted);
  const rules: Record<StudentTab, boolean> = {
    profile: true,
    attendance: personal && can('attendance.view'),
    development: can('development.individual') && !classRestricted,
    history: personal && can('attendance.view'),
    notes: personal,
    access: personal || (!restricted && can('students.manage')),
  };
  return STUDENT_TABS.filter((tab) => rules[tab]);
}
