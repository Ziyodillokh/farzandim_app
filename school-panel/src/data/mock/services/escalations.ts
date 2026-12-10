import type { EscalatedThreadDetail, EscalatedThreadRow, EscalationsFilter, EscalationsPage } from '@/data/contracts';
import { ServiceError } from '@/data/contracts';
import { matchesSearch, normalizeSearch } from '@/lib/normalize-search';
import { toLocalIso } from '../calendar';
import { clockNow } from '../clock';
import { type Actor, assertCan, currentActor, latency, newId, writeAudit } from '../context';
import { getTables, transact } from '../db';
import { paginate } from '../query';
import type { MockParentThread } from '../seed/parent-threads';
import type { Tables } from '../tables';
import { clientMessageIdOf, isRepeatedReply, lastMessage, messagesOf, previewOf, replyText, teacherOf, threadCore, time } from './parent-thread-views';

/**
 * «Rahbariyatga bildirilgan» suhbatlar — direktor tomoni (backend `leader-escalations.ts`, TZ U16, U55): adresat
 * ulashgan suhbatlar ro'yxati, o'qish, javob (ota-onaga ham, adresat ustozga ham ko'rinadi — `byName`) va «hal qilindi».
 * Faqat direktor: admin va boshqa xodim — 403. Bildirilmagan suhbat — 404. Direktorga adresatning o'qilmaganlari emas,
 * adresat kimligi (`teacher`) ko'rsatiladi; direktor javobi adresatning o'qish holatiga tegmaydi (unda yangi bo'lib turadi).
 */

const notFound = (id: string) => new ServiceError('NOT_FOUND', `thread ${id}`);

function assertDirector(actor: Actor): void {
  assertCan(actor, 'inbox.parents');
  if (actor.role !== 'DIRECTOR') throw new ServiceError('FORBIDDEN', 'escalations: director only');
}

const isEscalated = (t: MockParentThread) => Boolean(t.escalatedAt);

function escalated(tables: Tables, id: string): MockParentThread {
  const thread = tables.parentThreads.find((t) => t.id === id && isEscalated(t));
  if (!thread) throw notFound(id);
  return thread;
}

function row(tables: Tables, t: MockParentThread): EscalatedThreadRow {
  return { ...threadCore(tables, t), preview: previewOf(t), teacher: teacherOf(tables, t) };
}

function detail(tables: Tables, t: MockParentThread): EscalatedThreadDetail {
  return { ...threadCore(tables, t), parentReadAt: t.parentReadAt, messages: messagesOf(tables, t), teacher: teacherOf(tables, t) };
}

const lastAt = (t: MockParentThread) => time(lastMessage(t)?.createdAt ?? t.createdAt);

/** Backend `leader-escalations.ts` `MIN_SEARCH`: normallashtirilgan qidiruv bo'sh yoki kamida 2 belgi. */
const MIN_SEARCH = 2;

function searchOf(raw: string | undefined): string {
  const search = normalizeSearch(raw ?? '');
  if (search.length > 0 && search.length < MIN_SEARCH) throw new ServiceError('VALIDATION', 'search: too short');
  return search;
}

/** Qidiruv maydonlari — backend `searchFields` bilan bir xil: o'quvchi, sinf, adresat ustoz, ota-ona. */
const searchFields = (r: EscalatedThreadRow) => [r.student.name, r.student.className, r.teacher.fullName, r.guardian.fullName];
const rowMatches = (search: string) => (r: EscalatedThreadRow) => !search || searchFields(r).some((f) => matchesSearch(f, search));

export const escalationsService = {
  async list(filter: EscalationsFilter = { status: 'OPEN' }): Promise<EscalationsPage> {
    await latency(60, 160);
    const actor = currentActor();
    assertDirector(actor);
    const search = searchOf(filter.search);
    const tables = getTables();
    const all = tables.parentThreads.filter(isEscalated);
    const items = all
      .filter((t) => filter.status === 'ALL' || t.status === filter.status)
      .sort((a, b) => lastAt(b) - lastAt(a) || b.id.localeCompare(a.id))
      .map((t) => row(tables, t))
      .filter(rowMatches(search));
    const open = all.filter((t) => t.status === 'OPEN').length;
    return { ...paginate(items, filter.page ?? 1, filter.limit ?? 30), counts: { open } };
  },

  async get(id: string): Promise<EscalatedThreadDetail> {
    await latency(60, 140);
    const actor = currentActor();
    assertDirector(actor);
    const tables = getTables();
    return detail(tables, escalated(tables, id));
  },

  /**
   * Direktor javobi — suhbatning o'zida: ota-onaga boradi, adresat ustozda o'qilmagan bo'lib ko'rinadi. Takroriy
   * `clientMessageId` (o'ziniki) ikkinchi xabar yaratmaydi.
   */
  async reply(id: string, body: string, clientMessageId?: string): Promise<EscalatedThreadDetail> {
    await latency(120, 260);
    const actor = currentActor();
    assertDirector(actor);
    const text = replyText(body);
    const cmid = clientMessageIdOf(clientMessageId);
    return transact((tables) => {
      const thread = escalated(tables, id);
      if (isRepeatedReply(thread, actor.staffId, cmid)) return detail(tables, thread);
      const createdAt = toLocalIso(clockNow());
      thread.messages.push({ id: newId('pm'), author: 'STAFF', topic: null, text, createdAt, staffId: actor.staffId, clientMessageId: cmid });
      const { name } = threadCore(tables, thread).student;
      writeAudit(tables, actor, 'MESSAGES', 'parentThread.leaderReply', `${name}: rahbariyat ota-onaga javob yozdi`, thread.id, null, null, { name });
      return detail(tables, thread);
    });
  },

  /** «Hal qilindi» (✓) — takror bosish o'zgarishsiz. Qayta ochish faqat adresatda (o'z qutisida). */
  async resolve(id: string): Promise<EscalatedThreadDetail> {
    await latency(80, 180);
    const actor = currentActor();
    assertDirector(actor);
    return transact((tables) => {
      const thread = escalated(tables, id);
      if (thread.status !== 'RESOLVED') {
        thread.status = 'RESOLVED';
        const { name } = threadCore(tables, thread).student;
        writeAudit(tables, actor, 'MESSAGES', 'parentThread.leaderResolve', `${name}: rahbariyat murojaatni hal qildi`, thread.id, null, null, { name });
      }
      return detail(tables, thread);
    });
  },
};
