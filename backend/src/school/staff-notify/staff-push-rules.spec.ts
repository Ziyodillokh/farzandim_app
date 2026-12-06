import { DAILY_PUSH_CAP, decide, inDigest } from './staff-push-rules';

const moment = (over: Partial<Parameters<typeof decide>[1]> = {}) => ({
  quiet: false,
  inLesson: false,
  urgentDuringQuiet: false,
  sentToday: 0,
  ...over,
});

describe('decide', () => {
  it('NOW: right away in working time, even during a lesson and over the daily cap', () => {
    expect(decide({ urgency: 'NOW' }, moment())).toBe('SEND');
    expect(decide({ urgency: 'NOW' }, moment({ inLesson: true, sentToday: 99 }))).toBe('SEND');
  });

  it('NOW in quiet hours: held for the morning digest, unless the teacher personally agreed', () => {
    expect(decide({ urgency: 'NOW' }, moment({ quiet: true }))).toBe('HOLD_QUIET');
    expect(decide({ urgency: 'NOW' }, moment({ quiet: true, urgentDuringQuiet: true }))).toBe('SEND');
  });

  it('NEXT_BREAK: waits for the end of the current lesson; with no lesson — right away', () => {
    expect(decide({ urgency: 'NEXT_BREAK' }, moment({ inLesson: true }))).toBe('WAIT');
    expect(decide({ urgency: 'NEXT_BREAK' }, moment())).toBe('SEND');
  });

  it('NEXT_BREAK: quiet hours → digest (consent does not apply); over the daily cap → digest', () => {
    expect(decide({ urgency: 'NEXT_BREAK' }, moment({ quiet: true, urgentDuringQuiet: true }))).toBe('HOLD_QUIET');
    expect(decide({ urgency: 'NEXT_BREAK' }, moment({ sentToday: DAILY_PUSH_CAP - 1 }))).toBe('SEND');
    expect(decide({ urgency: 'NEXT_BREAK' }, moment({ sentToday: DAILY_PUSH_CAP }))).toBe('HOLD_CAP');
  });
});

describe('inDigest', () => {
  const DAY = '2026-12-07';

  it('quiet-held items go out at the first working, lesson-free minute', () => {
    expect(inDigest({ holdReason: 'QUIET', heldDay: '2026-12-06' }, { quiet: false, inLesson: false, day: DAY })).toBe(true);
    expect(inDigest({ holdReason: 'QUIET', heldDay: DAY }, { quiet: false, inLesson: false, day: DAY })).toBe(true);
    expect(inDigest({ holdReason: 'QUIET', heldDay: DAY }, { quiet: true, inLesson: false, day: DAY })).toBe(false);
    expect(inDigest({ holdReason: 'QUIET', heldDay: DAY }, { quiet: false, inLesson: true, day: DAY })).toBe(false);
  });

  it("over-the-cap items wait for the NEXT morning's digest", () => {
    expect(inDigest({ holdReason: 'CAP', heldDay: DAY }, { quiet: false, inLesson: false, day: DAY })).toBe(false);
    expect(inDigest({ holdReason: 'CAP', heldDay: '2026-12-06' }, { quiet: false, inLesson: false, day: DAY })).toBe(true);
  });
});
