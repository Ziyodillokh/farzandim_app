import { defaultOutcome, effectOf, finalOutcome, RollCallStudent, windowState } from './roll-call.rules';

const notEntered: RollCallStudent = { entered: false, recordStatus: null };
const entered: RollCallStudent = { entered: true, recordStatus: 'PRESENT' };
const excused: RollCallStudent = { entered: false, recordStatus: 'EXCUSED' };

describe('roll call defaults (TZ U38)', () => {
  it('pre-fills from the door: entered — in class, not entered — absent, excused — excused', () => {
    expect(defaultOutcome(entered, true)).toBe('IN_CLASS');
    expect(defaultOutcome(notEntered, true)).toBe('ABSENT');
    expect(defaultOutcome(excused, true)).toBe('EXCUSED');
  });

  it('without any door data in the class everyone defaults to in class', () => {
    expect(defaultOutcome(notEntered, false)).toBe('IN_CLASS');
    expect(defaultOutcome(excused, false)).toBe('EXCUSED');
  });
});

describe('teacher marks (TZ U38, U39)', () => {
  it('allows only the marks that make sense for the door state', () => {
    expect(finalOutcome(notEntered, true, 'IN_CLASS')).toBe('IN_CLASS');
    expect(finalOutcome(notEntered, true, 'LATE')).toBe('LATE');
    expect(finalOutcome(notEntered, true, 'ABSENT')).toBe('ABSENT');
    expect(finalOutcome(notEntered, true, 'NOT_IN_CLASS')).toBeNull();
    expect(finalOutcome(entered, true, 'NOT_IN_CLASS')).toBe('NOT_IN_CLASS');
    expect(finalOutcome(entered, true, 'IN_CLASS')).toBe('IN_CLASS');
    expect(finalOutcome(entered, true, 'ABSENT')).toBeNull();
    expect(finalOutcome(entered, true, 'LATE')).toBeNull();
  });

  it('never overrides «Sababli»', () => {
    expect(finalOutcome(excused, true, 'ABSENT')).toBe('EXCUSED');
  });
});

describe('effect on the attendance record (TZ U39 table)', () => {
  it('not entered: absent → ABSENT, in class → PRESENT (cardless), late → LATE', () => {
    expect(effectOf(notEntered, 'ABSENT')).toEqual({ kind: 'CREATE', status: 'ABSENT' });
    expect(effectOf(notEntered, 'IN_CLASS')).toEqual({ kind: 'CREATE', status: 'PRESENT' });
    expect(effectOf(notEntered, 'LATE')).toEqual({ kind: 'CREATE', status: 'LATE' });
  });

  it('entered: record unchanged; «not in class» opens a conflict', () => {
    expect(effectOf(entered, 'IN_CLASS')).toEqual({ kind: 'NONE' });
    expect(effectOf(entered, 'NOT_IN_CLASS')).toEqual({ kind: 'CONFLICT' });
  });

  it("the cron's «kelmadi» (ABSENT / SYSTEM) is upgraded when the teacher says in class or late", () => {
    const cron: RollCallStudent = { entered: false, recordStatus: 'ABSENT', recordSource: 'SYSTEM' };
    expect(effectOf(cron, 'IN_CLASS')).toEqual({ kind: 'UPGRADE', status: 'PRESENT' });
    expect(effectOf(cron, 'LATE')).toEqual({ kind: 'UPGRADE', status: 'LATE' });
    expect(effectOf(cron, 'ABSENT')).toEqual({ kind: 'NONE' });
    expect(effectOf({ entered: false, recordStatus: 'ABSENT', recordSource: 'MANUAL' }, 'IN_CLASS')).toEqual({ kind: 'NONE' });
  });

  it('an existing record (excused, homeroom correction, manual mark) is never overwritten', () => {
    expect(effectOf(excused, 'EXCUSED')).toEqual({ kind: 'NONE' });
    expect(effectOf({ entered: false, recordStatus: 'PRESENT' }, 'ABSENT')).toEqual({ kind: 'NONE' });
  });
});

describe('window (TZ U37)', () => {
  const start = 8 * 60 + 30;
  it('opens at the first lesson and closes after the window', () => {
    expect(windowState(start, 20, start - 1)).toBe('BEFORE');
    expect(windowState(start, 20, start)).toBe('OPEN');
    expect(windowState(start, 20, start + 19)).toBe('OPEN');
    expect(windowState(start, 20, start + 20)).toBe('CLOSED');
  });
});
