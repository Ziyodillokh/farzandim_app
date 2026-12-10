import { afterEach, describe, expect, it, vi } from 'vitest';

import { setAccessToken } from '../client';
import { escalationsHttp } from '../services/escalations';
import { inboxHttp } from '../services/inbox';

type Call = { url: string; init: RequestInit };

function mockFetch(body: unknown, status = 200): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(body), { status });
    }),
  );
  return calls;
}

describe('«Rahbariyatga bildirish» — backend yo\'llari (docs/USTOZ-AUTH-API.md, U15/U16/U55)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('adresat: POST /school/parent-threads/:id/escalate', async () => {
    setAccessToken('t1');
    const calls = mockFetch({ id: 'p/1', escalatedAt: '2026-12-08T05:00:00.000Z' });
    const thread = await inboxHttp.escalate('p/1');
    expect(calls[0]).toMatchObject({ url: '/api/school/parent-threads/p%2F1/escalate', init: { method: 'POST' } });
    expect(thread.escalatedAt).toBe('2026-12-08T05:00:00.000Z');
  });

  it('direktorning o\'z suhbati — 409 `errors.parentThread.alreadyLeadership` ServiceError bo\'lib keladi', async () => {
    mockFetch({ statusCode: 409, code: 'CONFLICT', message: 'escalate: errors.parentThread.alreadyLeadership' }, 409);
    await expect(inboxHttp.escalate('p1')).rejects.toMatchObject({ code: 'CONFLICT', message: 'escalate: errors.parentThread.alreadyLeadership' });
  });

  it('direktor: ro\'yxat (status, sahifa), suhbat, javob va «hal qilindi»', async () => {
    const calls = mockFetch({ items: [], pagination: { page: 1, limit: 30, total: 0, totalPages: 1 }, counts: { open: 0 } });
    await escalationsHttp.list({ status: 'RESOLVED', page: 2, limit: 10 });
    await escalationsHttp.list();
    await escalationsHttp.list({ status: 'ALL', search: '7-A' });
    await escalationsHttp.get('e/1');
    await escalationsHttp.reply('e/1', 'Men ham qatnashaman');
    await escalationsHttp.resolve('e/1');
    expect(calls.map((c) => [c.init.method, c.url])).toEqual([
      ['GET', '/api/school/leader/escalations?status=RESOLVED&page=2&limit=10'],
      ['GET', '/api/school/leader/escalations?status=OPEN'],
      ['GET', '/api/school/leader/escalations?status=ALL&search=7-A'],
      ['GET', '/api/school/leader/escalations/e%2F1'],
      ['POST', '/api/school/leader/escalations/e%2F1/messages'],
      ['POST', '/api/school/leader/escalations/e%2F1/resolve'],
    ]);
    expect(JSON.parse(String(calls[4]?.init.body))).toEqual({ body: 'Men ham qatnashaman' });
  });

  it('javoblarda ixtiyoriy `clientMessageId` tanaga qo\'shiladi (adresat va direktor)', async () => {
    const calls = mockFetch({ id: 'p1' });
    await inboxHttp.reply('p1', 'Salom', 'cmid-ustoz-0001');
    await escalationsHttp.reply('p1', 'Salom', 'cmid-direktor-01');
    await inboxHttp.reply('p1', 'Salom');
    expect(calls.map((c) => JSON.parse(String(c.init.body)))).toEqual([
      { body: 'Salom', clientMessageId: 'cmid-ustoz-0001' },
      { body: 'Salom', clientMessageId: 'cmid-direktor-01' },
      { body: 'Salom' },
    ]);
  });
});
