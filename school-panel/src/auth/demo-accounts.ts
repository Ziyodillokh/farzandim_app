import type { RoleKey } from '@/data/contracts';

/**
 * Demo hisoblar (TZ 2.2). Faqat demo uchun: parol brauzer kodida ko'rinadi.
 * Haqiqiy versiyada login backend (JWT + 2FA) orqali bo'ladi.
 */
export type DemoAccount = { username: string; password: string; staffId: string; role: RoleKey };

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { username: 'direktor', password: 'Direktor2026', staffId: 'stf-director', role: 'DIRECTOR' },
  { username: 'admin', password: 'Admin2026', staffId: 'stf-admin', role: 'ADMIN' },
  { username: 'sinf7a', password: 'Sinf2026', staffId: 'stf-homeroom-7a', role: 'HOMEROOM' },
  { username: 'psixolog', password: 'Psixolog2026', staffId: 'stf-psychologist', role: 'PSYCHOLOGIST' },
  { username: 'navbatchi', password: 'Navbatchi2026', staffId: 'stf-duty', role: 'DUTY' },
  { username: 'buxgalter', password: 'Buxgalter2026', staffId: 'stf-accountant', role: 'ACCOUNTANT' },
  { username: 'zavuch', password: 'Zavuch2026', staffId: 'stf-zavuch', role: 'ACADEMIC_DEPUTY' },
  // Fan o'qituvchisi (TZ P08): 7-A, 8-A, 9-A da fizika. Ikki vakolatli hisob — `sinf7a` (7-A rahbari, 7-B da matematika).
  { username: 'ustoz', password: 'Ustoz2026', staffId: 'stf-teacher', role: 'TEACHER' },
];

export function findDemoAccount(username: string, password: string): DemoAccount | null {
  const login = username.trim().toLowerCase();
  return DEMO_ACCOUNTS.find((a) => a.username === login && a.password === password) ?? null;
}
