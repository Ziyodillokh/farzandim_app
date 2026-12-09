import { dueRollCallPush, ROLLCALL_REMINDER_AFTER, rollCallPushKey } from './roll-call-push.rules';

describe("1-dars yo'qlamasi pushlari (TZ U37)", () => {
  const start = 8 * 60; // 08:00
  const window = 20;

  it("oyna ochilguncha push yo'q", () => {
    expect(dueRollCallPush(start, window, start - 1, false)).toBeNull();
  });

  it('dars boshidan eslatmagacha — boshlanish pushi', () => {
    expect(dueRollCallPush(start, window, start, false)).toBe('START');
    expect(dueRollCallPush(start, window, start + ROLLCALL_REMINDER_AFTER - 1, false)).toBe('START');
  });

  it('+10 dan oyna yopilguncha — eslatma', () => {
    expect(ROLLCALL_REMINDER_AFTER).toBe(10);
    expect(dueRollCallPush(start, window, start + 10, false)).toBe('REMINDER');
    expect(dueRollCallPush(start, window, start + window - 1, false)).toBe('REMINDER');
  });

  it("oyna yopilgach yoki yo'qlama olingan bo'lsa — hech narsa", () => {
    expect(dueRollCallPush(start, window, start + window, false)).toBeNull();
    expect(dueRollCallPush(start, window, start + 2, true)).toBeNull();
    expect(dueRollCallPush(start, window, start + 12, true)).toBeNull();
  });

  it('eng qisqa oynada (15) ham eslatma oyna ichida', () => {
    expect(dueRollCallPush(start, 15, start + 14, false)).toBe('REMINDER');
    expect(dueRollCallPush(start, 15, start + 15, false)).toBeNull();
  });

  it("kalitlar sinf va kun bo'yicha", () => {
    expect(rollCallPushKey('START', 'c1', '2026-12-08')).toBe('ROLLCALL:c1:2026-12-08');
    expect(rollCallPushKey('REMINDER', 'c1', '2026-12-08')).toBe('ROLLCALL_REMINDER:c1:2026-12-08');
  });
});
