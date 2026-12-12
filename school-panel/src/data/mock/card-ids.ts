import { ServiceError } from '@/data/contracts';
import { randomCardNumber } from '@/lib/card-number';
import type { Tables } from './tables';

/** Yangi tasodifiy 10 xonali raqam (backend `freshCardNumbers`): o'quvchi va xodim kartalari va ularning partiyalari bilan takrorlanmaydi. */
export function nextCardNumber(t: Tables): string {
  const used = new Set([...t.cards, ...t.cardReservations, ...(t.staffCards ?? []), ...(t.staffCardReservations ?? [])].map((c) => c.number));
  let number = randomCardNumber();
  while (used.has(number)) number = randomCardNumber();
  return number;
}

/** Bitta chipning ikki yozilishi (backend `uidVariants`): o'zi va baytlari teskari tartibda (o'qigichlar farqi). */
export function uidVariants(uid: string): string[] {
  const reversed = (uid.match(/../g) ?? []).reverse().join('');
  return reversed === uid ? [uid] : [uid, reversed];
}

/** Chip maktabda biriktirilganmi — o'quvchi yoki xodimga, istalgan bayt tartibida. */
export function isChipBound(t: Tables, uid: string): boolean {
  const variants = new Set(uidVariants(uid));
  return t.cards.some((c) => variants.has(c.uid)) || (t.staffCards ?? []).some((c) => variants.has(c.uid));
}

/** Chip maktabda bo'sh (backend `assertChipFree`): o'quvchi kartasi ham, xodim kartasi ham emas. */
export function assertChipFree(t: Tables, uid: string): void {
  if (isChipBound(t, uid)) throw new ServiceError('CONFLICT', 'card taken', 'CARD_TAKEN');
}
