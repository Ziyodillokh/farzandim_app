// Yozishma ko'rinishlari — ota-ona va xodim tomonlari uchun umumiy. Matn faqat
// shu yerda (javob qurishda) ochiladi; logga hech qachon yozilmaydi.

import { HttpException, HttpStatus } from '@nestjs/common';
import { Prisma, SchoolParentMessage, SchoolParentThread } from '@prisma/client';
import type { SchoolCryptoService } from '../common/school-crypto.service';
import { snippet } from './parent-contacts';
import { THREAD_MESSAGES_LIMIT } from './parent-connect.schemas';

type Db = Pick<Prisma.TransactionClient, 'schoolParentMessage'>;
type StaffDb = Pick<Prisma.TransactionClient, 'schoolStaff'>;

export type Author = 'PARENT' | 'STAFF';

/** Kunlik chegara oshdi — 429 (ota-ona ilovasi `RATE_LIMITED` ni taniydi). */
export const rateLimited = (what: string) =>
  new HttpException({ code: 'RATE_LIMITED', message: what }, HttpStatus.TOO_MANY_REQUESTS);

export const studentLabel = (s: { lastName: string; firstName: string }) => `${s.lastName} ${s.firstName}`;

/** Har yozishmaning oxirgi xabari (oldindan ko'rish uchun). */
export async function lastMessages(db: Db, threadIds: readonly string[]): Promise<Map<string, SchoolParentMessage>> {
  if (threadIds.length === 0) return new Map();
  const rows = await db.schoolParentMessage.findMany({
    where: { threadId: { in: [...threadIds] } },
    orderBy: [{ threadId: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
    distinct: ['threadId'],
  });
  return new Map(rows.map((m) => [m.threadId, m]));
}

/**
 * Xodim ro'yxati qatoridagi mavzu (TZ U13): ota-onaning mavzu ko'rsatgan eng so'nggi xabari (keyingi xabarlarda mavzu
 * ixtiyoriy). Yo'q bo'lsa — kalit Map'da yo'q.
 */
export async function lastParentTopics(db: Db, threadIds: readonly string[]): Promise<Map<string, string>> {
  if (threadIds.length === 0) return new Map();
  const rows = await db.schoolParentMessage.findMany({
    where: { threadId: { in: [...threadIds] }, author: 'PARENT', topic: { not: null } },
    orderBy: [{ threadId: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
    distinct: ['threadId'],
    select: { threadId: true, topic: true },
  });
  return new Map(rows.flatMap((m) => (m.topic ? [[m.threadId, m.topic] as const] : [])));
}

/** Yozishma xabarlari (eng yangi `THREAD_MESSAGES_LIMIT` tasi, eskisi oldin). */
export async function threadMessages(db: Db, threadId: string): Promise<SchoolParentMessage[]> {
  const rows = await db.schoolParentMessage.findMany({
    where: { threadId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: THREAD_MESSAGES_LIMIT,
  });
  return rows.reverse();
}

export function previewOf(crypto: SchoolCryptoService, m: SchoolParentMessage | undefined) {
  if (!m) return null;
  return { author: m.author as Author, text: snippet(crypto.decrypt(m.bodyEnc)), at: m.createdAt.toISOString() };
}

/**
 * Xabar ko'rinishi. `seen` — qarshi tomon o'qiganmi (ota-ona xabari uchun xodimning,
 * xodim xabari uchun ota-onaning `readAt`i shu xabardan keyin). `byName` — xodim xabarini suhbat adresatidan boshqa
 * xodim (direktor — «Rahbariyatga bildirish», TZ U55) yozgan bo'lsa, uning ismi; aks holda `null`.
 */
export function messageView(
  crypto: SchoolCryptoService,
  m: SchoolParentMessage,
  thread: Pick<SchoolParentThread, 'parentReadAt' | 'staffReadAt'>,
  others: ReadonlyMap<string, string> = new Map(),
) {
  const otherReadAt = m.author === 'PARENT' ? thread.staffReadAt : thread.parentReadAt;
  return {
    id: m.id,
    author: m.author as Author,
    topic: m.topic,
    body: crypto.decrypt(m.bodyEnc),
    createdAt: m.createdAt.toISOString(),
    seen: Boolean(otherReadAt && otherReadAt >= m.createdAt),
    byName: (m.author === 'STAFF' && m.staffId && others.get(m.staffId)) || null,
  };
}

/** Suhbatga adresatdan boshqa xodim yozgan xabarlar mualliflari (id → ism) — `messageView` ning `byName` i uchun. */
export async function otherAuthors(db: StaffDb, addresseeId: string, messages: readonly SchoolParentMessage[]): Promise<Map<string, string>> {
  const ids = [...new Set(messages.flatMap((m) => (m.author === 'STAFF' && m.staffId && m.staffId !== addresseeId ? [m.staffId] : [])))];
  if (ids.length === 0) return new Map();
  const rows = await db.schoolStaff.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true } });
  return new Map(rows.map((r) => [r.id, r.fullName]));
}

/**
 * Ota-onaga ko'rinadigan xodim o'qishi (TZ U17): xodim sokin vaqtda o'qigan bo'lsa — sokin vaqt tugaguncha oldingi
 * ko'rinadigan qiymat; xodim o'zi har doim haqiqiy `staffReadAt` ni ko'radi.
 */
export function parentVisibleStaffRead(
  thread: Pick<SchoolParentThread, 'staffReadAt' | 'staffReadVisibleAt' | 'staffReadShownAt'>,
  now: Date,
): Date | null {
  return thread.staffReadVisibleAt && now < thread.staffReadVisibleAt ? thread.staffReadShownAt : thread.staffReadAt;
}

