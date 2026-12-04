// Hisob xavfsizligi (TZ P13, U06): 2FA (TOTP) ni yoqish / o'chirish va «Qurilmalarim» — faqat haqiqiy (http) rejimda.
// Demo hisoblar umumiy, shuning uchun parol kabi bu bo'limlar demo'da ko'rinmaydi.

import { http } from './client';
import { reloadMe } from './session';

/** `POST /auth/2fa/setup`: hali yoqilmagan yangi sir (QR uchun `otpauthUrl`, qo'lda kiritish uchun `secret`). */
export type TotpSetup = { secret: string; otpauthUrl: string };

export type SessionChannel = 'WEB' | 'MOBILE';

/** `GET /auth/sessions` qatori: sir, kalit va IP yo'q. */
export type StaffSessionView = {
  id: string;
  channel: SessionChannel;
  deviceName: string | null;
  devicePlatform: string | null;
  appVersion: string | null;
  userAgent: string | null;
  createdAt: string;
  lastUsedAt: string;
  current: boolean;
};

export function setupTotp(): Promise<TotpSetup> {
  return http<TotpSetup>('POST', '/school/auth/2fa/setup');
}

/** Kod to'g'ri bo'lsa 2FA yoqiladi va `me.totpEnabled` yangilanadi. Noto'g'ri kod — `VALIDATION` (`code: …`). */
export async function enableTotp(code: string): Promise<void> {
  await http<void>('POST', '/school/auth/2fa/enable', { body: { code } });
  await reloadMe();
}

/** Parol bilan o'chirish; server «Parvoz Ustoz» sessiyalarini ham yopadi. Noto'g'ri parol — `VALIDATION` (`password: …`). */
export async function disableTotp(password: string): Promise<void> {
  await http<void>('POST', '/school/auth/2fa/disable', { body: { password } });
  await reloadMe();
}

export async function listSessions(): Promise<StaffSessionView[]> {
  const res = await http<{ items: StaffSessionView[] }>('GET', '/school/auth/sessions');
  return res.items;
}

/** `POST /auth/deletion-request` javobi (TZ U08): `anonymizeAfter` dan keyin ma'lumotlar o'chadi. */
export type AccountDeletionView = { requestedAt: string; anonymizeAfter: string };

/**
 * Hisobni o'chirish so'rovi — joriy parol bilan: hisob darhol faolsiz, barcha sessiyalar (panel va ilova) yopiladi.
 * Noto'g'ri parol — `VALIDATION` (`password: …`); direktor / psixolog — 409.
 */
export function requestAccountDeletion(password: string): Promise<AccountDeletionView> {
  return http<AccountDeletionView>('POST', '/school/auth/deletion-request', { body: { confirm: true, password } });
}

export function revokeSession(id: string): Promise<void> {
  return http<void>('DELETE', `/school/auth/sessions/${encodeURIComponent(id)}`);
}
