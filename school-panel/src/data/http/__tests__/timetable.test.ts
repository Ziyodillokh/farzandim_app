import { afterEach, describe, expect, it, vi } from 'vitest';

import { setAccessToken } from '../client';
import { timetableHttp } from '../services/timetable';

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

describe('timetableHttp — o\'rinbosarlar `/school/timetable/substitutions`', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('ro\'yxat: classId so\'rov parametrida (yo\'q bo\'lsa yuborilmaydi)', async () => {
    setAccessToken('t1');
    const calls = mockFetch({ items: [], staff: [] });
    await timetableHttp.substitutions('c 1');
    await timetableHttp.substitutions();
    expect(calls[0]).toMatchObject({ url: '/api/school/timetable/substitutions?classId=c+1', init: { method: 'GET' } });
    expect(calls[1]?.url).toBe('/api/school/timetable/substitutions');
  });

  it('tayinlash — POST tana bilan, olib tashlash — DELETE :id', async () => {
    const calls = mockFetch({ id: 's/1' });
    const input = { classId: 'c1', date: '2026-10-13', periodNo: 1, staffId: 'st1' };
    await timetableHttp.addSubstitution(input);
    await timetableHttp.removeSubstitution('s/1');
    expect(calls[0]).toMatchObject({ url: '/api/school/timetable/substitutions', init: { method: 'POST' } });
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual(input);
    expect(calls[1]).toMatchObject({ url: '/api/school/timetable/substitutions/s%2F1', init: { method: 'DELETE' } });
  });
});
