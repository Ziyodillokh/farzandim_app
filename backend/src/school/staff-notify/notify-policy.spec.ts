import { DEFAULT_NOTIFY_POLICY, isQuiet, notifyPolicyInputSchema, notifyPrefsInputSchema } from './notify-policy';

const at = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
// 2026-12-07 — dushanba, 2026-12-13 — yakshanba.
const MONDAY = '2026-12-07';
const SUNDAY = '2026-12-13';

describe('isQuiet', () => {
  const school = DEFAULT_NOTIFY_POLICY;

  it('default: Mon–Sat 19:00–07:30 (over midnight), boundaries: from is quiet, to is not', () => {
    expect(isQuiet(school, {}, MONDAY, at('07:29'), false)).toBe(true);
    expect(isQuiet(school, {}, MONDAY, at('07:30'), false)).toBe(false);
    expect(isQuiet(school, {}, MONDAY, at('18:59'), false)).toBe(false);
    expect(isQuiet(school, {}, MONDAY, at('19:00'), false)).toBe(true);
    expect(isQuiet(school, {}, MONDAY, at('23:59'), false)).toBe(true);
  });

  it('the whole Sunday and every school holiday (unless the school turned that off)', () => {
    expect(isQuiet(school, {}, SUNDAY, at('12:00'), false)).toBe(true);
    expect(isQuiet(school, {}, MONDAY, at('12:00'), true)).toBe(true);
    expect(isQuiet({ ...school, quietSunday: false, quietHolidays: false }, {}, SUNDAY, at('12:00'), true)).toBe(false);
  });

  it("a same-day window (from < to) and a school's own times", () => {
    const lunch = { ...school, quietFrom: '13:00', quietTo: '14:00' };
    expect(isQuiet(lunch, {}, MONDAY, at('13:30'), false)).toBe(true);
    expect(isQuiet(lunch, {}, MONDAY, at('20:00'), false)).toBe(false);
  });

  it("the teacher's own window only ADDS quiet time; it never shortens the school's", () => {
    const prefs = { quietFrom: '18:00', quietTo: '08:00' };
    expect(isQuiet(school, prefs, MONDAY, at('18:30'), false)).toBe(true);
    expect(isQuiet(school, prefs, MONDAY, at('07:45'), false)).toBe(true);
    expect(isQuiet(school, { quietFrom: '21:00', quietTo: '06:00' }, MONDAY, at('19:30'), false)).toBe(true);
  });
});

describe('input schemas', () => {
  it('policy: HH:MM times, from ≠ to', () => {
    expect(notifyPolicyInputSchema.safeParse({ quietFrom: '19:00', quietTo: '07:30', quietSunday: true, quietHolidays: true }).success).toBe(true);
    expect(notifyPolicyInputSchema.safeParse({ quietFrom: '25:00', quietTo: '07:30', quietSunday: true, quietHolidays: true }).success).toBe(false);
    expect(notifyPolicyInputSchema.safeParse({ quietFrom: '07:30', quietTo: '07:30', quietSunday: true, quietHolidays: true }).success).toBe(false);
  });

  it('prefs: both times or neither; consent is a boolean', () => {
    expect(notifyPrefsInputSchema.safeParse({ urgentDuringQuiet: true }).success).toBe(true);
    expect(notifyPrefsInputSchema.safeParse({ quietFrom: '18:00', quietTo: '08:00' }).success).toBe(true);
    expect(notifyPrefsInputSchema.safeParse({ quietFrom: '18:00' }).success).toBe(false);
    expect(notifyPrefsInputSchema.safeParse({ urgentDuringQuiet: 'yes' }).success).toBe(false);
  });
});
