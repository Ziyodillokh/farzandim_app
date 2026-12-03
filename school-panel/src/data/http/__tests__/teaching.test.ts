import { afterEach, describe, expect, it, vi } from 'vitest';

import { setAccessToken } from '../client';
import { teachingHttp } from '../services/teaching';

type Call = { url: string; init: RequestInit };

function mockFetch(body: unknown): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(body), { status: 200 });
    }),
  );
  return calls;
}

describe('teachingHttp — backend `/school/teaching-assignments`', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('ro\'yxat: filtrlar so\'rov parametrlarida (bo\'sh qiymat yuborilmaydi)', async () => {
    setAccessToken('t1');
    const calls = mockFetch([]);
    await teachingHttp.list({ classId: 'c 1', status: 'all' });
    await teachingHttp.list();
    expect(calls[0]?.url).toBe('/api/school/teaching-assignments?classId=c+1&status=all');
    expect(calls[0]?.init.method).toBe('GET');
    expect(calls[1]?.url).toBe('/api/school/teaching-assignments');
  });

  it('qo\'shish — POST, tahrirlash / yakunlash — PATCH :id', async () => {
    const calls = mockFetch({ id: 'a/1' });
    await teachingHttp.create({ staffId: 's1', classId: 'c1', subject: 'MATH', startsOn: '2026-10-12' });
    await teachingHttp.update('a/1', { endsOn: '2026-10-11' });
    expect(calls[0]).toMatchObject({ url: '/api/school/teaching-assignments', init: { method: 'POST' } });
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ staffId: 's1', classId: 'c1', subject: 'MATH', startsOn: '2026-10-12' });
    expect(calls[1]).toMatchObject({ url: '/api/school/teaching-assignments/a%2F1', init: { method: 'PATCH' } });
    expect(JSON.parse(String(calls[1]?.init.body))).toEqual({ endsOn: '2026-10-11' });
  });
});
