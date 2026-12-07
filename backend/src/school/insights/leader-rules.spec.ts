import { compareLeaderClasses, firstLessonEndMinute, isRollcallLate, toAttention, topAttention } from './leader-rules';

const counts = (decided: number, total: number) => ({ present: decided, late: 0, absent: 0, leftEarly: 0, excused: 0, pending: total - decided, total });

describe('leader-rules (TZ U53, U54)', () => {
  it('1-darsning tugashi: davrlardagi birinchi LESSON; davr yo\'q — boshlanish + 45 daqiqa', () => {
    const periods = [
      { no: 1, start: '08:00', end: '08:45', kind: 'LESSON' },
      { no: 1, start: '08:45', end: '08:55', kind: 'BREAK' },
    ];
    expect(firstLessonEndMinute({ start: '08:00', periods })).toBe(8 * 60 + 45);
    expect(firstLessonEndMinute({ start: '13:30', periods: [] })).toBe(13 * 60 + 30 + 45);
    expect(firstLessonEndMinute({ start: '08:00', periods: 'buzilgan' })).toBe(8 * 60 + 45);
    // Buzilgan vaqtli dars hisobga olinmaydi (NaN bilan sinf hech qachon belgilanmay qolmasin).
    expect(firstLessonEndMinute({ start: '08:00', periods: [{ no: 1, start: '08:00', end: 'xx:yy', kind: 'LESSON' }] })).toBe(8 * 60 + 45);
  });

  it('yo\'qlama kechikdi: 1-dars tugagan, smena hali tugamagan va bugun bitta ham yozuv yo\'q (bo\'sh sinf — yo\'q)', () => {
    const END = 13 * 60;
    expect(isRollcallLate(counts(0, 25), 525, 525, END)).toBe(true);
    expect(isRollcallLate(counts(0, 25), 524, 525, END)).toBe(false);
    expect(isRollcallLate(counts(1, 25), 600, 525, END)).toBe(false);
    expect(isRollcallLate(counts(0, 0), 600, 525, END)).toBe(false);
    // Smena tugagach — endi «kechikkan yo'qlama» emas (kechqurungacha «Diqqat»ni band qilmasin).
    expect(isRollcallLate(counts(0, 25), END, 525, END)).toBe(false);
  });

  it('«Diqqat»: id\'lar ≤ 20, sinflar takrorsiz, count haqiqiy; bo\'sh — null', () => {
    const entries = Array.from({ length: 25 }, (_, i) => ({ id: `e${i}`, classId: i % 2 ? 'B' : 'A' }));
    expect(toAttention('EARLY_EXIT_PENDING', entries)).toEqual({
      kind: 'EARLY_EXIT_PENDING',
      count: 25,
      ids: entries.slice(0, 20).map((e) => e.id),
      classIds: ['A', 'B'],
    });
    expect(toAttention('ATTENDANCE_CONFLICT', [])).toBeNull();
  });

  it('«Diqqat»: ustuvorlik tartibida, ko\'pi bilan 3 ta', () => {
    const item = (kind: Parameters<typeof toAttention>[0]) => toAttention(kind, [{ id: kind, classId: null }]);
    const top = topAttention([item('ROLLCALL_LATE'), item('ATTENDANCE_CONFLICT'), null, item('EMERGENCY'), item('EARLY_EXIT_PENDING')]);
    expect(top.map((a) => a.kind)).toEqual(['EMERGENCY', 'EARLY_EXIT_PENDING', 'ATTENDANCE_CONFLICT']);
  });

  it('sinflar tartibi: kechikkan yo\'qlama, keyin eng past foiz (belgilanmagan — oxirida), keyin sinf', () => {
    const row = (name: string, grade: number, rate: number | null, rollcallLate = false) => ({ className: name, grade, letter: name.slice(-1), rate, rollcallLate });
    const rows = [row('9-V', 9, 100), row('7-A', 7, 50), row('5-B', 5, null), row('8-B', 8, null, true), row('6-A', 6, 50)];
    expect([...rows].sort(compareLeaderClasses).map((r) => r.className)).toEqual(['8-B', '6-A', '7-A', '9-V', '5-B']);
  });
});
