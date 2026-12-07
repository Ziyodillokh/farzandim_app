import { EARLY_EXIT_NOW_MINUTES, earlyExitUrgency } from './attendance-escalation';

const at = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h! * 60 + m!;
};

describe('earlyExitUrgency (TZ U32, U42: olib ketishgacha ≤ 45 daqiqa — NOW)', () => {
  it('chegara — 45 daqiqa', () => {
    expect(EARLY_EXIT_NOW_MINUTES).toBe(45);
    expect(earlyExitUrgency('11:30', at('10:44'))).toBe('NEXT_BREAK');
    expect(earlyExitUrgency('11:30', at('10:45'))).toBe('NOW');
  });

  it('vaqti o\'tib ketgan so\'rov ham shoshilinch', () => {
    expect(earlyExitUrgency('11:30', at('11:40'))).toBe('NOW');
  });

  it('ertalabki so\'rov kechki olib ketishga — keyingi tanaffusda', () => {
    expect(earlyExitUrgency('15:00', at('08:05'))).toBe('NEXT_BREAK');
  });
});
