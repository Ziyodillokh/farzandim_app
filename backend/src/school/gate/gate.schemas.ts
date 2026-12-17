// «Parvoz Gate» so'rovlari: panel (qurilma qo'shish / nomlash) va qurilmaning o'zi (ulash, tegish, yurak urishi).

import { z } from 'zod';
import { msg, requiredText } from '../common/school-zod';

/** O'qigich belgisi (qurilma o'zi beradi: USB port yo'li, masalan `usb-0000:01:00.0-1.2`). */
const readerKey = z.string().regex(/^[A-Za-z0-9._:-]{1,32}$/, msg.required);
const shortText = (max: number) => z.string().trim().max(max, msg.tooLong);
const MAX_READERS = 8;
const TEN_YEARS_SEC = 10 * 365 * 86_400;

export const gateNameSchema = z.object({ name: requiredText(60) });

export const gatePairSchema = z.object({
  code: z.string({ error: msg.required }).trim().min(1, msg.required).max(32, msg.tooLong),
  hostname: shortText(64).optional(),
  version: shortText(32).optional(),
});

export const gateTapSchema = z.object({
  uid: z.string({ error: msg.required }).trim().min(1, msg.required).max(64, msg.tooLong),
  reader: readerKey,
  /** Oflayn navbatdan kech yuborilgan tegishning asl vaqti. */
  tappedAt: z.iso.datetime({ error: msg.date }).optional(),
});

/** Yurak urishi — hamma maydon ixtiyoriy: eski / yangi agent versiyasi aloqani uzib qo'ymasin. */
export const gateHeartbeatSchema = z.object({
  version: shortText(32).optional(),
  hostname: shortText(64).optional(),
  uptimeSec: z.number().int().min(0).max(TEN_YEARS_SEC).optional(),
  queueSize: z.number().int().min(0).max(1_000_000).optional(),
  clockSynced: z.boolean().optional(),
  dropped: z.number().int().min(0).max(1_000_000_000).optional(),
  readers: z
    .array(
      z.object({
        key: readerKey,
        label: shortText(40).optional(),
        connected: z.boolean().optional(),
        lastTapAt: z.iso.datetime({ error: msg.date }).nullable().optional(),
      }),
    )
    .max(MAX_READERS, msg.tooLong)
    .optional(),
});

export type GateHeartbeat = z.output<typeof gateHeartbeatSchema>;
