import { ServiceError } from '@/data/contracts';
import type { TKey } from '@/i18n';
import { hasKey } from '@/i18n/translate';

/**
 * Forma xatosi kaliti (`errors.form.*`). Backend panelda tarjimasi yo'q kalit yuborsa (yangi tekshiruv) —
 * xom kalit ko'rsatilmaydi, umumiy «ma'lumotlar noto'g'ri» xabari chiqadi.
 */
export function formErrorKey(key: string): TKey {
  return key.startsWith('errors.form.') && hasKey('uz', key) ? (key as TKey) : 'errors.VALIDATION';
}

/**
 * Servis xatosini foydalanuvchiga ko'rsatiladigan tarjima kalitiga aylantirish. Backend'ning aniq kodi (`detail`:
 * `NOT_LINKED`, `LOGIN_TAKEN` …) yoki xabaridagi aniq kalit (`escalate: errors.parentThread.alreadyLeadership`)
 * tarjimasi bo'lsa — umumiy `CONFLICT` o'rniga aynan shu xabar.
 */
export function errorKey(error: unknown): TKey {
  if (error instanceof ServiceError) {
    const detailKey = error.detail ? `errors.detail.${error.detail}` : null;
    if (detailKey && hasKey('uz', detailKey)) return detailKey as TKey;
    const messageKey = error.message.split(': ')[1];
    if (error.code === 'VALIDATION' && messageKey?.startsWith('errors.form.')) return formErrorKey(messageKey);
    if (messageKey?.startsWith('errors.') && !messageKey.startsWith('errors.form.') && hasKey('uz', messageKey)) return messageKey as TKey;
    return `errors.${error.code}` as TKey;
  }
  return 'errors.UNKNOWN';
}

/** Backend'ning aniq xato kodi (`NOT_LINKED`, `LOGIN_TAKEN` …) yoki `null`. */
export function errorDetail(error: unknown): string | null {
  return error instanceof ServiceError ? error.detail : null;
}
