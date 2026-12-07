// Bildirishnomalarning o'qilganlik holati (TZ U44): `school_notification_reads` — xodim × kalit. Kalit — `id@at`
// (joyida yangilangan bildirishnoma yangi vaqt bilan yana o'qilmagan bo'ladi); `*` — «Hammasini o'qildi» paytigacha
// bo'lgan hammasi. Panel va ilova bir xil holatni ko'radi.

import { z } from 'zod';
import { msg } from '../common/school-zod';

export const READ_ALL_KEY = '*';
/** Bitta so'rovda ko'pi bilan shuncha element o'qildi deb belgilanadi (lenta 30 tadan oshmaydi). */
export const MAX_READ_ITEMS = 100;
const MAX_ITEM_ID = 200;
const MAX_INSTANT = 40;
/** ISO vaqt, mintaqa bilan (`Z` yoki `+05:00`) — mintaqasiz qiymat server mintaqasida o'qilib, kalit mos kelmay qolardi. */
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

const instantSchema = z
  .string()
  .max(MAX_INSTANT, msg.date)
  .refine((v) => INSTANT.test(v) && !Number.isNaN(Date.parse(v)), { message: msg.date });

export const feedQuerySchema = z.object({ since: instantSchema.optional() });

export const markReadInputSchema = z
  .object({
    items: z
      .array(z.object({ id: z.string().min(1).max(MAX_ITEM_ID), at: instantSchema }).strict())
      .min(1, msg.required)
      .max(MAX_READ_ITEMS, msg.tooLong),
  })
  .strict();

/** Vaqt yozilishi qanday bo'lmasin (`Z` yoki `+05:00`) — bir xil kalit. */
export const readKeyOf = (item: { id: string; at: string }) => `${item.id}@${new Date(item.at).toISOString()}`;

export function withReadFlags<T extends { id: string; at: string }>(
  items: readonly T[],
  keys: ReadonlySet<string>,
  readAllAt: Date | null,
): (T & { read: boolean })[] {
  return items.map((item) => ({
    ...item,
    read: keys.has(readKeyOf(item)) || (readAllAt !== null && Date.parse(item.at) <= readAllAt.getTime()),
  }));
}
