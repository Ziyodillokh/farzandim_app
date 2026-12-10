import { beforeEach, describe, expect, it } from 'vitest';

import { __setClockForTests, clockNow } from '../clock';
import { currentActor } from '../context';
import { createFreshSnapshot, getTables, migrate } from '../db';
import { escalationsService } from '../services/escalations';
import { inboxService } from '../services/inbox';
import { buildFeed } from '../services/notifications';
import { freshDb, loginAs } from './helpers';

/** «Rahbariyatga bildirish» (TZ U16, U55) — qoidalar backend `staff-threads.service.ts` / `leader-escalations.ts` bilan bir xil. */

const DIRECTOR_NAME = 'Yusupova Nodira Azimovna';
const auditOf = (action: string) => getTables().audit.filter((a) => a.action === action);
const threadOf = (id: string) => getTables().parentThreads.find((t) => t.id === id)!;

/** Demo soatini oldinga suradi (o'qish va javob bir soniyada bo'lmasin — mock vaqtlari soniya aniqligida). */
function minutesLater(minutes: number): void {
  __setClockForTests({ mode: 'SCENARIO', scenarioDate: '2026-10-12', scenarioStartMinute: 10 * 60 + minutes, realStartedAt: Date.now(), speed: 1 });
}

/** Sinf rahbarining hali bildirilmagan ochiq suhbati. */
async function homeroomOpenThread() {
  loginAs('HOMEROOM');
  const page = await inboxService.list({ status: 'OPEN' });
  const thread = page.items.find((t) => t.escalatedAt === null);
  expect(thread).toBeDefined();
  return thread!;
}

describe('Rahbariyatga bildirish — adresat tomoni (mock)', () => {
  beforeEach(freshDb);

  it('har suhbatda `escalatedAt`, har xabarda `byName` (seed: adresatning o\'z xabarlari — null)', async () => {
    loginAs('HOMEROOM');
    const page = await inboxService.list({ status: 'ALL' });
    expect(page.items.every((t) => t.escalatedAt === null || typeof t.escalatedAt === 'string')).toBe(true);
    const detail = await inboxService.get(page.items[0]!.id);
    expect(detail.messages.every((m) => m.byName === null)).toBe(true);
  });

  it('adresat o\'z suhbatini bildiradi: vaqt, audit; takror bosish — o\'zgarishsiz', async () => {
    const thread = await homeroomOpenThread();
    const first = await inboxService.escalate(thread.id);
    expect(first.escalatedAt).toEqual(expect.any(String));
    expect(first.id).toBe(thread.id);
    expect(auditOf('parentThread.escalate')).toHaveLength(1);
    expect(auditOf('parentThread.escalate')[0]).toMatchObject({ module: 'MESSAGES', entityId: thread.id, params: { name: thread.student.name } });

    const again = await inboxService.escalate(thread.id);
    expect(again.escalatedAt).toBe(first.escalatedAt);
    expect(auditOf('parentThread.escalate')).toHaveLength(1);
    // Ro'yxat qatorida ham ko'rinadi.
    const listed = (await inboxService.list({ status: 'ALL' })).items.find((t) => t.id === thread.id);
    expect(listed?.escalatedAt).toBe(first.escalatedAt);
  });

  it('boshqa xodimning suhbati — 404 (direktor ham boshqanikini bildira olmaydi)', async () => {
    loginAs('ADMIN');
    const adminThread = (await inboxService.list({ status: 'ALL' })).items[0]!;
    loginAs('HOMEROOM');
    await expect(inboxService.escalate(adminThread.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    loginAs('DIRECTOR');
    await expect(inboxService.escalate(adminThread.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(auditOf('parentThread.escalate')).toHaveLength(0);
  });

  it('direktorning o\'z suhbati — 409 (u allaqachon rahbariyat)', async () => {
    loginAs('DIRECTOR');
    const own = (await inboxService.list({ status: 'ALL' })).items[0]!;
    await expect(inboxService.escalate(own.id)).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'escalate: errors.parentThread.alreadyLeadership',
    });
    expect(threadOf(own.id).escalatedAt ?? null).toBeNull();
  });
});

describe('Rahbariyatga bildirilgan — direktor tomoni (mock)', () => {
  beforeEach(freshDb);

  it('faqat direktor: admin, sinf rahbari, psixolog — 403; navbatchi (ruxsatsiz) — 403', async () => {
    for (const role of ['ADMIN', 'HOMEROOM', 'PSYCHOLOGIST', 'TEACHER', 'DUTY'] as const) {
      loginAs(role);
      await expect(escalationsService.list({ status: 'ALL' }), role).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(escalationsService.get('pth-1'), role).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(escalationsService.reply('pth-1', 'Salom'), role).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(escalationsService.resolve('pth-1'), role).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
  });

  it('seed: direktor bildirilgan suhbatlarni ko\'radi — o\'zinikidan boshqa, `unread`siz, adresat bilan, yangisi birinchi', async () => {
    loginAs('DIRECTOR');
    const page = await escalationsService.list({ status: 'ALL' });
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items.every((t) => t.escalatedAt !== null)).toBe(true);
    expect(page.items.every((t) => !('unread' in t))).toBe(true);
    expect(page.items.every((t) => t.teacher.id !== 'stf-director' && t.teacher.fullName.length > 0)).toBe(true);
    expect(page.items.every((t) => t.preview !== null)).toBe(true);
    const times = page.items.map((t) => Date.parse(t.lastMessageAt));
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(page.counts.open).toBe(page.items.filter((t) => t.status === 'OPEN').length);
    expect(page.pagination.total).toBe(page.items.length);

    const open = await escalationsService.list({ status: 'OPEN' });
    expect(open.items.every((t) => t.status === 'OPEN')).toBe(true);
    expect(open.counts.open).toBe(page.counts.open);
  });

  it('qidiruv (D06 lupa): o\'quvchi, sinf, ustoz, ota-ona; apostrof farqsiz; `counts.open` o\'zgarmaydi; 1 belgi — VALIDATION', async () => {
    loginAs('DIRECTOR');
    const all = await escalationsService.list({ status: 'ALL' });
    const first = all.items[0]!;
    const ids = async (search: string) => (await escalationsService.list({ status: 'ALL', search })).items.map((t) => t.id);

    for (const search of [first.student.name, first.student.className, first.teacher.fullName, first.guardian.fullName]) {
      const found = await ids(search.toUpperCase());
      expect(found, search).toContain(first.id);
    }
    const byName = await escalationsService.list({ status: 'ALL', search: first.student.name.replace(/'/g, 'ʻ') });
    expect(byName.items.map((t) => t.id)).toContain(first.id);
    expect(byName.counts.open).toBe(all.counts.open);
    expect(byName.pagination.total).toBe(byName.items.length);

    expect(await ids('   ')).toEqual(all.items.map((t) => t.id));
    expect(await ids('zzz-yoq')).toEqual([]);
    await expect(escalationsService.list({ status: 'ALL', search: ' v ' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('faqat bildirilgan suhbatlar: bildirilmagani va noma\'lumi — 404', async () => {
    loginAs('DIRECTOR');
    const escalated = new Set((await escalationsService.list({ status: 'ALL' })).items.map((t) => t.id));
    const plain = getTables().parentThreads.find((t) => !t.escalatedAt && t.staffId !== 'stf-director')!;
    expect(escalated.has(plain.id)).toBe(false);
    await expect(escalationsService.get(plain.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(escalationsService.reply(plain.id, 'Salom')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(escalationsService.resolve(plain.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(escalationsService.get('pth-yoq')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('ustoz bildirgach direktor ro\'yxatida paydo bo\'ladi (xabarlar bilan, adresat — ustoz)', async () => {
    const thread = await homeroomOpenThread();
    await inboxService.escalate(thread.id);
    loginAs('DIRECTOR');
    const listed = (await escalationsService.list({ status: 'OPEN' })).items.find((t) => t.id === thread.id);
    expect(listed).toMatchObject({ teacher: { id: 'stf-homeroom-7a' }, student: thread.student });
    const detail = await escalationsService.get(thread.id);
    expect(detail.teacher.id).toBe('stf-homeroom-7a');
    expect(detail.messages.length).toBeGreaterThan(0);
    expect('unread' in detail).toBe(false);
  });

  it('direktor javobi: ustozda o\'qilmagan, `byName` — direktor, ustozning o\'qish holati o\'zgarmaydi', async () => {
    const thread = await homeroomOpenThread();
    await inboxService.markRead(thread.id);
    await inboxService.escalate(thread.id);
    const readAt = threadOf(thread.id).staffReadAt;
    const unreadBefore = (await inboxService.summary()).unread;

    loginAs('DIRECTOR');
    minutesLater(5);
    await expect(escalationsService.reply(thread.id, '   ')).rejects.toMatchObject({ code: 'VALIDATION' });
    const replied = await escalationsService.reply(thread.id, '  Uchrashuvga men ham kelaman.  ');
    expect(replied.messages.at(-1)).toMatchObject({ author: 'STAFF', body: 'Uchrashuvga men ham kelaman.', byName: DIRECTOR_NAME, seen: false });
    expect(replied.lastAuthor).toBe('STAFF');
    expect(threadOf(thread.id).staffReadAt).toBe(readAt);
    expect(auditOf('parentThread.leaderReply')).toHaveLength(1);
    expect(JSON.stringify(auditOf('parentThread.leaderReply'))).not.toContain('Uchrashuvga');

    loginAs('HOMEROOM');
    const mine = (await inboxService.list({ status: 'ALL' })).items.find((t) => t.id === thread.id)!;
    expect(mine.unread).toBe(1);
    expect((await inboxService.summary()).unread).toBe(unreadBefore + 1);
    const detail = await inboxService.get(thread.id);
    expect(detail.messages.at(-1)).toMatchObject({ byName: DIRECTOR_NAME });
    expect(detail.messages.filter((m) => m.author === 'PARENT').every((m) => m.byName === null)).toBe(true);
    // Rahbariyat javobi «ota-onadan yangi xabar» bildirishnomasi emas.
    const feed = buildFeed(getTables(), currentActor(), new Date(clockNow().getTime() + 86_400_000));
    expect(feed.some((n) => n.kind === 'PARENT_MESSAGE' && n.href === `/inbox?thread=${thread.id}`)).toBe(false);

    // Ustoz o'qigach — nishon yo'qoladi; ustoz javobi `byName`siz.
    await inboxService.markRead(thread.id);
    expect((await inboxService.list({ status: 'ALL' })).items.find((t) => t.id === thread.id)!.unread).toBe(0);
    const own = await inboxService.reply(thread.id, 'Rahmat, kutamiz.');
    expect(own.messages.at(-1)).toMatchObject({ author: 'STAFF', byName: null });
  });

  it('«Hal qilindi»: holat RESOLVED, audit bir marta (takror — o\'zgarishsiz); ustoz ko\'radi va qayta ochadi', async () => {
    const thread = await homeroomOpenThread();
    await inboxService.escalate(thread.id);
    loginAs('DIRECTOR');
    const openBefore = (await escalationsService.list({ status: 'OPEN' })).counts.open;
    const resolved = await escalationsService.resolve(thread.id);
    expect(resolved.status).toBe('RESOLVED');
    await escalationsService.resolve(thread.id);
    expect(auditOf('parentThread.leaderResolve')).toHaveLength(1);
    const after = await escalationsService.list({ status: 'RESOLVED' });
    expect(after.items.some((t) => t.id === thread.id)).toBe(true);
    expect(after.counts.open).toBe(openBefore - 1);

    loginAs('HOMEROOM');
    expect((await inboxService.get(thread.id)).status).toBe('RESOLVED');
    expect((await inboxService.setStatus(thread.id, 'OPEN')).status).toBe('OPEN');
  });
});

describe('Rahbariyatga bildirish — seed va eski baza', () => {
  it('seed: admin va sinf rahbarining bittadan suhbati bildirilgan (direktorniki emas)', () => {
    const fresh = createFreshSnapshot(new Date(2026, 9, 14, 10));
    const escalated = fresh.tables.parentThreads.filter((t) => t.escalatedAt).map((t) => [t.id, t.staffId, t.status]);
    expect(escalated).toEqual([
      ['pth-3', 'stf-homeroom-7a', 'RESOLVED'],
      ['pth-6', 'stf-admin', 'OPEN'],
    ]);
  });

  it('eski bazadagi suhbatlarga `escalatedAt` seed bo\'yicha qo\'shiladi; qayta migratsiya — o\'zgarishsiz', () => {
    const fresh = createFreshSnapshot(new Date(2026, 9, 14, 10));
    const parentThreads = fresh.tables.parentThreads.map((t) => {
      const legacy = { ...t };
      delete legacy.escalatedAt;
      return legacy;
    });
    const migrated = migrate({ ...fresh, tables: { ...fresh.tables, parentThreads } });
    expect(migrated.tables.parentThreads).toEqual(fresh.tables.parentThreads);
    expect(migrate(migrated)).toBe(migrated);
  });
});

describe('Javobda `clientMessageId` (backend `StaffThreadsService.post`)', () => {
  beforeEach(freshDb);

  const staffMessages = (id: string) => threadOf(id).messages.filter((m) => m.author === 'STAFF').length;

  it('adresat: o\'sha muallifning takrori — ikkinchi xabar yaratilmaydi, suhbat o\'zgarishsiz qaytadi', async () => {
    const thread = await homeroomOpenThread();
    const first = await inboxService.reply(thread.id, 'Qabul qildim.', 'cmid-ustoz-0001');
    const before = staffMessages(thread.id);
    const again = await inboxService.reply(thread.id, 'Qabul qildim.', 'cmid-ustoz-0001');
    expect(staffMessages(thread.id)).toBe(before);
    expect(again.messages).toEqual(first.messages);
    expect(auditOf('parentThread.reply')).toHaveLength(1);
  });

  it('direktor: o\'z takrori — o\'zgarishsiz; boshqa muallifning id\'si — 409 clientMessageIdTaken (ikkala tomonda)', async () => {
    const thread = await homeroomOpenThread();
    await inboxService.reply(thread.id, 'Qabul qildim.', 'cmid-ustoz-0001');
    await inboxService.escalate(thread.id);

    loginAs('DIRECTOR');
    const taken = { code: 'CONFLICT', message: 'clientMessageId: errors.parentThread.clientMessageIdTaken' };
    await expect(escalationsService.reply(thread.id, 'Nazoratga oldim.', 'cmid-ustoz-0001')).rejects.toMatchObject(taken);
    await escalationsService.reply(thread.id, 'Nazoratga oldim.', 'cmid-direktor-01');
    const before = staffMessages(thread.id);
    await escalationsService.reply(thread.id, 'Nazoratga oldim.', 'cmid-direktor-01');
    expect(staffMessages(thread.id)).toBe(before);
    expect(auditOf('parentThread.leaderReply')).toHaveLength(1);

    loginAs('HOMEROOM');
    await expect(inboxService.reply(thread.id, 'Rahmat.', 'cmid-direktor-01')).rejects.toMatchObject(taken);
    expect(staffMessages(thread.id)).toBe(before);
  });

  it('noto\'g\'ri `clientMessageId` (8–64 belgi emas) — VALIDATION', async () => {
    const thread = await homeroomOpenThread();
    await expect(inboxService.reply(thread.id, 'Salom', 'qisqa')).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(inboxService.reply(thread.id, 'Salom', 'x'.repeat(65))).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
