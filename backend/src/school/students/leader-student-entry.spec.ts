import { entryMethod, entryToday } from './leader-student-entry';

// 2026-10-20 08:41 Toshkent = 03:41 UTC.
const AT_0841 = new Date('2026-10-20T03:41:30Z');

describe('leader student entryToday', () => {
  it('returns the card tap time and method when the first IN was a card tap', () => {
    expect(entryToday({ at: AT_0841, source: 'CARD' }, { status: 'PRESENT', inAt: '08:41' })).toEqual({ time: '08:41', method: 'CARD' });
  });

  it('reports a duty gate entry (code at the kiosk) as KIOSK', () => {
    expect(entryToday({ at: AT_0841, source: 'KIOSK' }, { status: 'LATE', inAt: '08:41' })).toEqual({ time: '08:41', method: 'KIOSK' });
  });

  it('maps SYSTEM and MANUAL sources to MANUAL', () => {
    expect(entryMethod('SYSTEM')).toBe('MANUAL');
    expect(entryMethod('MANUAL')).toBe('MANUAL');
    expect(entryMethod('QR')).toBe('QR');
  });

  it('falls back to the record time as a manual mark when there is no IN event', () => {
    expect(entryToday(null, { status: 'PRESENT', inAt: '09:05' })).toEqual({ time: '09:05', method: 'MANUAL' });
  });

  it('returns null when the day was corrected to absent or excused', () => {
    expect(entryToday({ at: AT_0841, source: 'CARD' }, { status: 'ABSENT', inAt: '08:41' })).toBeNull();
    expect(entryToday(null, { status: 'EXCUSED', inAt: null })).toBeNull();
  });

  it('returns null when the student has not entered today', () => {
    expect(entryToday(null, null)).toBeNull();
    expect(entryToday(null, { status: 'PRESENT', inAt: null })).toBeNull();
  });
});
