import { MOBILE_SESSION_TTL_MS, schoolYearEnd, sessionIdOf, slidingExpiry } from './mobile-session-policy';

/** 31-avgust 23:59:59.999 Toshkent = 18:59:59.999 UTC. */
const augustEnd = (year: number) => new Date(`${year}-08-31T18:59:59.999Z`);

describe('schoolYearEnd', () => {
  it.each([
    ['in the middle of the school year', '2027-03-01T08:00:00Z', 2027],
    ['in January', '2027-01-10T08:00:00Z', 2027],
    ['in early August', '2027-08-01T08:00:00Z', 2027],
    ['on 31 August, Tashkent evening', '2027-08-31T18:00:00Z', 2027],
    ['right after midnight of 1 September in Tashkent (still 31 August in UTC)', '2027-08-31T19:30:00Z', 2028],
    ['in September', '2027-09-15T08:00:00Z', 2028],
    ['in December', '2026-12-04T08:00:00Z', 2027],
  ])('ends on 31 August of the current school year — %s', (_label, now, year) => {
    expect(schoolYearEnd(new Date(now))).toEqual(augustEnd(year));
  });
});

describe('slidingExpiry', () => {
  it('extends by 30 days', () => {
    const now = new Date('2027-01-10T08:00:00Z');
    expect(slidingExpiry(now, augustEnd(2027)).getTime()).toBe(now.getTime() + MOBILE_SESSION_TTL_MS);
  });

  it('never goes past the school year end', () => {
    const now = new Date('2027-08-20T08:00:00Z');
    expect(slidingExpiry(now, augustEnd(2027))).toEqual(augustEnd(2027));
  });
});

describe('sessionIdOf', () => {
  it('takes the lower-cased session id from `<id>.<secret>`', () => {
    expect(sessionIdOf('3F2B6C1E-8D7A-4B1F-9C2E-5A6D7E8F9A0B.secret')).toBe('3f2b6c1e-8d7a-4b1f-9c2e-5a6d7e8f9a0b');
  });

  it.each([undefined, null, 42, '', 'not-a-uuid.secret', '../../etc.secret'])('rejects %p', (value) => {
    expect(sessionIdOf(value)).toBeNull();
  });
});
