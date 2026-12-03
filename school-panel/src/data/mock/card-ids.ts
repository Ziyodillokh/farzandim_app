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

/** Chip maktabda bo'sh (backend `assertChipFree`): o'quvchi kartasi ham, xodim kartasi ham emas. */
export function assertChipFree(t: Tables, uid: string): void {
  if (t.cards.some((c) => c.uid === uid) || (t.staffCards ?? []).some((c) => c.uid === uid)) {
    throw new ServiceError('CONFLICT', 'card taken', 'CARD_TAKEN');
  }
}
