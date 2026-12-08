import type { InboxCounts, InboxFilter, InboxPage, ParentThreadDetail, ParentThreadRow, ParentThreadStatus } from '@/data/contracts';
import { ServiceError } from '@/data/contracts';
import { toLocalIso } from '../calendar';
import { clockNow } from '../clock';
import { type Actor, assertCan, currentActor, latency, newId, writeAudit } from '../context';
import { getTables, transact } from '../db';
import { paginate } from '../query';
import type { MockParentThread } from '../seed/parent-threads';
import type { Tables } from '../tables';
import { clientMessageIdOf, isRepeatedReply, lastMessage, messagesOf, previewOf, replyText, threadCore, time, unreadOf } from './parent-thread-views';

/**
 * Ota-onalar xabarlari (backend `staff-threads.service.ts` bilan bir xil qoidalar): xodim FAQAT o'ziga
 * yozilgan yozishmalarni ko'radi — direktor ham boshqalarnikini ko'rmaydi (psixolog va o'qituvchi suhbati
 * maxfiy). Yagona istisno — «Rahbariyatga bildirish» (`escalate`): adresatning o'zi bitta suhbatni direktor bilan
 * ulashadi (direktor tomoni — `escalations.ts`). Ruxsat — `inbox.parents`. Auditda faqat metama'lumot (matn yo'q).
 */

export { unreadOf } from './parent-thread-views';

const notFound = (id: string) => new ServiceError('NOT_FOUND', `thread ${id}`);

function own(tables: Tables, actor: Actor): MockParentThread[] {
  return tables.parentThreads.filter((t) => t.staffId === actor.staffId);
}

function locate(tables: Tables, actor: Actor, id: string): MockParentThread {
  const thread = own(tables, actor).find((t) => t.id === id);
  if (!thread) throw notFound(id);
  return thread;
}

function row(tables: Tables, t: MockParentThread): ParentThreadRow {
  return { ...threadCore(tables, t), unread: unreadOf(t), preview: previewOf(t) };
}

function detail(tables: Tables, t: MockParentThread): ParentThreadDetail {
  return { ...threadCore(tables, t), unread: unreadOf(t), parentReadAt: t.parentReadAt, messages: messagesOf(tables, t) };
}

function counts(tables: Tables, actor: Actor): InboxCounts {
  const mine = own(tables, actor);
  return { unread: mine.filter((t) => unreadOf(t) > 0).length, open: mine.filter((t) => t.status === 'OPEN').length };
}

function matches(tables: Tables, t: MockParentThread, search: string): boolean {
  const needle = search.toLocaleLowerCase('uz');
  const view = threadCore(tables, t);
  return [view.guardian.fullName, view.student.name].some((v) => v.toLocaleLowerCase('uz').includes(needle));
}

const lastAt = (t: MockParentThread) => time(lastMessage(t)?.createdAt ?? t.createdAt);

export const inboxService = {
  async list(filter: InboxFilter & { page?: number; limit?: number } = { status: 'OPEN' }): Promise<InboxPage> {
    await latency(60, 160);
    const actor = currentActor();
    assertCan(actor, 'inbox.parents');
    const tables = getTables();
    const items = own(tables, actor)
      .filter((t) => filter.status === 'ALL' || t.status === filter.status)
      .filter((t) => !filter.search?.trim() || matches(tables, t, filter.search.trim()))
      .sort((a, b) => lastAt(b) - lastAt(a) || a.id.localeCompare(b.id))
      .map((t) => row(tables, t));
    return { ...paginate(items, filter.page ?? 1, filter.limit ?? 30), counts: counts(tables, actor) };
  },

  /** Menyu nishoni: o'qilmagan va ochiq yozishmalar. */
  async summary(): Promise<InboxCounts> {
    await latency(30, 80);
    const actor = currentActor();
    assertCan(actor, 'inbox.parents');
    return counts(getTables(), actor);
  },

  async get(id: string): Promise<ParentThreadDetail> {
    await latency(60, 140);
    const actor = currentActor();
    assertCan(actor, 'inbox.parents');
    const tables = getTables();
    return detail(tables, locate(tables, actor, id));
  },

  /** Javob; takroriy `clientMessageId` (o'sha xodimniki) ikkinchi xabar yaratmaydi. */
  async reply(id: string, body: string, clientMessageId?: string): Promise<ParentThreadDetail> {
    await latency(120, 260);
    const actor = currentActor();
    assertCan(actor, 'inbox.parents');
    const text = replyText(body);
    const cmid = clientMessageIdOf(clientMessageId);
    return transact((tables) => {
      const thread = locate(tables, actor, id);
      if (isRepeatedReply(thread, actor.staffId, cmid)) return detail(tables, thread);
      const now = toLocalIso(clockNow());
      thread.messages.push({ id: newId('pm'), author: 'STAFF', topic: null, text, createdAt: now, staffId: actor.staffId, clientMessageId: cmid });
      thread.staffReadAt = now;
      const view = threadCore(tables, thread);
      writeAudit(tables, actor, 'MESSAGES', 'parentThread.reply', `${view.student.name}: ota-onaga javob yozildi`, thread.id, null, null, {
        name: view.student.name,
      });
      return detail(tables, thread);
    });
  },

  async markRead(id: string): Promise<{ id: string; readAt: string }> {
    await latency(30, 80);
    const actor = currentActor();
    assertCan(actor, 'inbox.parents');
    return transact((tables) => {
      const thread = locate(tables, actor, id);
      thread.staffReadAt = toLocalIso(clockNow());
      return { id: thread.id, readAt: thread.staffReadAt };
    });
  },

  async setStatus(id: string, status: ParentThreadStatus): Promise<ParentThreadDetail> {
    await latency(80, 180);
    const actor = currentActor();
    assertCan(actor, 'inbox.parents');
    return transact((tables) => {
      const thread = locate(tables, actor, id);
      if (thread.status !== status) {
        thread.status = status;
        const view = threadCore(tables, thread);
        const action = status === 'RESOLVED' ? 'parentThread.resolve' : 'parentThread.reopen';
        writeAudit(tables, actor, 'MESSAGES', action, `${view.student.name}: yozishma holati — ${status}`, thread.id, null, null, {
          name: view.student.name,
        });
      }
      return detail(tables, thread);
    });
  },

  /**
   * «Rahbariyatga bildirish» (TZ U16): adresat shu bitta suhbatni direktor bilan ulashadi — auditga yoziladi. Takror
   * bosish — o'zgarishsiz. Boshqa xodimning suhbati — 404; direktorning o'z suhbati — 409 (u allaqachon rahbariyat).
   */
  async escalate(id: string): Promise<ParentThreadDetail> {
    await latency(80, 180);
    const actor = currentActor();
    assertCan(actor, 'inbox.parents');
    return transact((tables) => {
      const thread = locate(tables, actor, id);
      if (actor.role === 'DIRECTOR') throw new ServiceError('CONFLICT', 'escalate: errors.parentThread.alreadyLeadership');
      if (!thread.escalatedAt) {
        thread.escalatedAt = toLocalIso(clockNow());
        const { name } = threadCore(tables, thread).student;
        writeAudit(tables, actor, 'MESSAGES', 'parentThread.escalate', `Rahbariyatga bildirildi: ${name}`, thread.id, null, null, { name });
      }
      return detail(tables, thread);
    });
  },
};
