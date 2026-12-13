import { DEMO_ACCOUNTS } from '@/auth/demo-accounts';
import { __setSessionForTests } from '@/auth/session';
import type { RoleKey } from '@/data/contracts';
import { __setClockForTests } from '../clock';
import { setLatencyEnabled } from '../context';
import { __resetForTests, getDb, transact } from '../db';

/** Testlar uchun: kechikishsiz, yangi seed, belgilangan demo vaqti (2026-10-12, dushanba). */
export function freshDb(): void {
  setLatencyEnabled(false);
  __resetForTests();
  __setClockForTests({ mode: 'SCENARIO', scenarioDate: '2026-10-12', scenarioStartMinute: 10 * 60, realStartedAt: Date.now(), speed: 1 });
  getDb();
}

/** Demo hisob bilan "kirish" (DIRECTOR | ADMIN | HOMEROOM | PSYCHOLOGIST | DUTY | ACCOUNTANT | ACADEMIC_DEPUTY | TEACHER). */
export function loginAs(role: RoleKey): void {
  const account = DEMO_ACCOUNTS.find((a) => a.role === role);
  if (!account) throw new Error(role);
  __setSessionForTests({ staffId: account.staffId, username: account.username, role: account.role, loggedInAt: new Date().toISOString() });
}

/** Demo seed: 7-A rahbari (`stf-homeroom-7a`) 7-B da matematika ham o'qitadi (dars yuklamasi) — fan o'qituvchisi doirasi 7-A + 7-B. */
export const HOMEROOM_TEACHING_CLASS = 'cls-7b';

/** Xodimning dars yuklamasini olib tashlaydi — «faqat o'z sinfi bor sinf rahbari» holatini tekshirish uchun. */
export function dropTeachingLoad(staffId = 'stf-homeroom-7a'): void {
  transact((t) => {
    t.teachingAssignments = t.teachingAssignments.filter((a) => a.staffId !== staffId);
  });
}
