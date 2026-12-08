import type { EscalationTeacher, ParentMessage, ParentThreadBase, ParentThreadRow } from '@/data/contracts';
import { PARENT_REPLY_MAX, ServiceError } from '@/data/contracts';
import { studentName } from '../lookups';
import type { MockParentMessage, MockParentThread } from '../seed/parent-threads';
import type { Tables } from '../tables';

/**
 * Ota-ona ↔ xodim yozishmasi ko'rinishlari — adresat qutisi (`inbox.ts`) va direktorning «Rahbariyatga bildirilgan»
 * ko'rinishi (`escalations.ts`) uchun umumiy (backend `parent-thread-views.ts`, `StaffThreadsService.view/detail`).
 */

const PREVIEW_MAX = 120;
export const time = (v: string) => Date.parse(v) || 0;

/** Suhbat qatori — adresatning o'qilmaganlarisiz (direktor ko'rinishida ular ko'rsatilmaydi). */
export type ThreadCore = Omit<ParentThreadBase, 'unread'>;

function snippet(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= PREVIEW_MAX ? flat : `${flat.slice(0, PREVIEW_MAX - 1).trimEnd()}…`;
}

export const lastMessage = (t: MockParentThread): MockParentMessage | undefined => t.messages[t.messages.length - 1];

/** Xodim xabarini adresatdan boshqa xodim (direktor — «Rahbariyatga bildirish», TZ U55) yozganmi. */
const byOtherStaff = (t: MockParentThread, m: MockParentMessage) => m.author === 'STAFF' && Boolean(m.staffId) && m.staffId !== t.staffId;

const readAtOf = (t: MockParentThread) => (t.staffReadAt ? time(t.staffReadAt) : -1);

/** Adresat o'qimagan xabarlar: ota-ona xabarlari va rahbariyat javoblari (backend `staffUnread`). */
export function unreadOf(t: MockParentThread): number {
  const readAt = readAtOf(t);
  return t.messages.filter((m) => (m.author === 'PARENT' || byOtherStaff(t, m)) && time(m.createdAt) > readAt).length;
}

/** Adresat o'qimagan faqat OTA-ONA xabarlari (bildirishnoma «ota-onadan yangi xabar» uchun). */
export function parentUnreadOf(t: MockParentThread): number {
  const readAt = readAtOf(t);
  return t.messages.filter((m) => m.author === 'PARENT' && time(m.createdAt) > readAt).length;
}

export function threadCore(tables: Tables, t: MockParentThread): ThreadCore {
  const student = tables.students.find((s) => s.id === t.studentId);
  const guardian = tables.guardians.find((g) => g.id === t.guardianId);
  const last = lastMessage(t);
  return {
    id: t.id,
    status: t.status,
    guardian: { id: t.guardianId, fullName: guardian?.fullName ?? '—', relation: guardian?.relation ?? 'OTHER' },
    student: {
      id: t.studentId,
      name: student ? studentName(student) : '—',
      className: tables.classes.find((c) => c.id === student?.classId)?.name ?? '',
    },
    lastAuthor: last?.author ?? 'PARENT',
    lastMessageAt: last?.createdAt ?? t.createdAt,
    escalatedAt: t.escalatedAt ?? null,
    createdAt: t.createdAt,
  };
}

export function previewOf(t: MockParentThread): ParentThreadRow['preview'] {
  const m = lastMessage(t);
  return m ? { author: m.author, text: snippet(m.text), at: m.createdAt } : null;
}

/** Xabarlar: `seen` — qarshi tomon o'qiganmi; `byName` — adresatdan boshqa xodim yozgan bo'lsa, uning ismi. */
export function messagesOf(tables: Tables, t: MockParentThread): ParentMessage[] {
  const staffRead = readAtOf(t);
  const parentRead = t.parentReadAt ? time(t.parentReadAt) : -1;
  return t.messages.map((m) => ({
    id: m.id,
    author: m.author,
    topic: m.topic,
    body: m.text,
    createdAt: m.createdAt,
    seen: (m.author === 'PARENT' ? staffRead : parentRead) >= time(m.createdAt),
    byName: byOtherStaff(t, m) ? (tables.staff.find((s) => s.id === m.staffId)?.fullName ?? null) : null,
  }));
}

/** Suhbat adresati (ustoz) — direktor ko'rinishi uchun. */
export function teacherOf(tables: Tables, t: MockParentThread): EscalationTeacher {
  return { id: t.staffId, fullName: tables.staff.find((s) => s.id === t.staffId)?.fullName ?? '—' };
}

const CLIENT_MESSAGE_ID_MIN = 8;
const CLIENT_MESSAGE_ID_MAX = 64;

/** Ixtiyoriy mijoz id'si (backend `clientMessageIdSchema`: trim, 8–64 belgi). */
export function clientMessageIdOf(raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const value = raw.trim();
  if (value.length < CLIENT_MESSAGE_ID_MIN || value.length > CLIENT_MESSAGE_ID_MAX) throw new ServiceError('VALIDATION', 'clientMessageId: invalid');
  return value;
}

/**
 * Takroriy `clientMessageId` (backend `StaffThreadsService.post`): shu suhbatda o'sha muallifning takrori — `true` (yangi
 * xabar yaratilmaydi, suhbat o'zgarishsiz qaytadi); boshqa muallifning (ota-ona yoki boshqa xodim) id'si — 409.
 */
export function isRepeatedReply(t: MockParentThread, staffId: string, clientMessageId: string | null): boolean {
  if (!clientMessageId) return false;
  const dup = t.messages.find((m) => m.clientMessageId === clientMessageId);
  if (!dup) return false;
  if (dup.author === 'STAFF' && dup.staffId === staffId) return true;
  throw new ServiceError('CONFLICT', 'clientMessageId: errors.parentThread.clientMessageIdTaken');
}

/** Xodim javobi matni (backend `staffReplySchema`): bo'sh emas, `PARENT_REPLY_MAX` dan oshmaydi. */
export function replyText(body: string): string {
  const text = body.replace(/\r\n/g, '\n').trim();
  if (!text) throw new ServiceError('VALIDATION', 'body: errors.form.required');
  if (text.length > PARENT_REPLY_MAX) throw new ServiceError('VALIDATION', 'body: errors.form.tooLong');
  return text;
}
