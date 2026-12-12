import { beforeEach, describe, expect, it } from 'vitest';

import { clockToday } from '../clock';
import { getTables } from '../db';
import { cardsService } from '../services/cards';
import { staffTimeService } from '../services/staff-time';
import { freshDb, loginAs } from './helpers';

describe('xodimlar davomati (demo servis)', () => {
  beforeEach(() => {
    freshDb();
    loginAs('DIRECTOR');
  });

  it('kunlik holat: simulyator kartasi bor xodimlarni bugungacha yuritadi; tabel oy bo\'yicha', async () => {
    const board = await staffTimeService.day();
    expect(board.date).toBe(clockToday());
    expect(board.summary.total).toBe(getTables().staff.filter((s) => s.active).length);
    expect(board.summary.present).toBeGreaterThan(0);
    expect(board.items.every((i) => ['IN', 'LEFT', 'EXCUSED', 'ABSENT', 'WAITING', 'OFF', 'NO_CARD'].includes(i.state))).toBe(true);
    const noCard = board.items.find((i) => !i.card);
    expect(noCard?.day).toBeNull();
    // Kartasi yo'q xodim «kelmadi» emas — ma'lumot yo'q.
    expect(['NO_CARD', 'OFF']).toContain(noCard?.state);
    expect(board.summary.noCard).toBeGreaterThan(0);

    const month = await staffTimeService.month();
    expect(month.month).toBe(clockToday().slice(0, 7));
    const withCard = month.rows.find((r) => board.items.find((i) => i.staffId === r.staffId)?.card);
    expect(withCard?.totals.present).toBeGreaterThan(0);
    expect(Object.values(withCard?.days ?? {}).every((d) => d.date.startsWith(month.month))).toBe(true);
  });

  it('karta: biriktirish, o\'quvchi kartasi bilan bitta chip maydoni, kiosk keldi va takror', async () => {
    const board = await staffTimeService.day();
    const target = board.items.find((i) => !i.card)!;
    const card = await staffTimeService.assignCard({ staffId: target.staffId, uid: '04:AA:BB:CC:DD:EE:99' });
    expect(card).toMatchObject({ staffId: target.staffId, status: 'ACTIVE', uid: '04AABBCCDDEE99', replacedNumber: null });

    const studentUid = getTables().cards[0]!.uid;
    await expect(staffTimeService.assignCard({ staffId: target.staffId, uid: studentUid })).rejects.toMatchObject({ code: 'CONFLICT', detail: 'CARD_TAKEN' });
    const student = getTables().students.find((s) => !s.archived && !getTables().cards.some((c) => c.studentId === s.id && c.status === 'ACTIVE'));
    if (student) await expect(cardsService.assign({ studentId: student.id, uid: card.uid })).rejects.toMatchObject({ code: 'CONFLICT' });

    loginAs('DUTY');
    const first = await cardsService.tap({ uid: card.uid, kioskId: 'gate' });
    expect(first).toMatchObject({ result: 'IN', student: null, staff: { id: target.staffId } });
    expect(['PRESENT', 'LATE']).toContain(first.status);
    expect((await cardsService.tap({ uid: card.uid, kioskId: 'gate' })).result).toBe('NONE');
    expect(getTables().staffDays.some((d) => d.staffId === target.staffId && d.date === clockToday() && d.source === 'CARD')).toBe(true);
  });

  it('tanilmagan karta: kioskda kodi, rahbar ro\'yxatdan tanlaydi; teskari bayt tartibi ham taniladi; jurnalda xodim ismi', async () => {
    loginAs('DUTY');
    expect(await cardsService.tap({ uid: '0A0B0C0D', kioskId: 'gate' })).toMatchObject({ result: 'UNKNOWN', uid: '0A0B0C0D', staff: null, student: null });
    await cardsService.tap({ uid: '0A0B0C0D', kioskId: 'gate' });
    await expect(staffTimeService.unknownTaps()).rejects.toMatchObject({ code: 'FORBIDDEN' });

    loginAs('DIRECTOR');
    expect(await staffTimeService.unknownTaps()).toEqual([{ uid: '0A0B0C0D', lastTappedAt: expect.any(String), taps: 2 }]);
    const target = (await staffTimeService.day()).items.find((i) => !i.card)!;
    await staffTimeService.assignCard({ staffId: target.staffId, uid: '0A0B0C0D' });
    expect(await staffTimeService.unknownTaps()).toEqual([]);
    // Teskari tartibdagisi — o'sha chip: boshqa xodimga berilmaydi.
    const other = (await staffTimeService.day()).items.find((i) => !i.card)!;
    await expect(staffTimeService.assignCard({ staffId: other.staffId, uid: '0D0C0B0A' })).rejects.toMatchObject({ detail: 'CARD_TAKEN' });

    loginAs('DUTY');
    const recognized = await cardsService.tap({ uid: '0D0C0B0A', kioskId: 'gate' });
    expect(recognized).toMatchObject({ uid: null, staff: { id: target.staffId } });
    // Demo simulyatori xodimni bugun allaqachon «keldi» qilgan bo'lishi mumkin — keldi yoki ketdi.
    expect(['IN', 'OUT']).toContain(recognized.result);

    loginAs('DIRECTOR');
    const journal = await cardsService.taps();
    const staffName = getTables().staff.find((s) => s.id === target.staffId)!.fullName;
    // Demo soati to'xtagan — tegishlar bir vaqtda; tartibga emas, mazmunga qaraladi.
    expect(journal).toContainEqual(expect.objectContaining({ result: recognized.result, studentName: null, staffName, cardNumber: expect.stringMatching(/^\d{10}$/) }));
  });

  it('tuzatish: sababli kun, vaqtlar, o\'chirish; kelajak sanasi; buxgalter faqat ko\'radi', async () => {
    const someone = getTables().staff.find((s) => s.active)!;
    const today = clockToday();
    expect(await staffTimeService.correct(someone.id, today, { kind: 'EXCUSED', excuse: 'VACATION' })).toMatchObject({ status: 'EXCUSED', excuse: 'VACATION', source: 'MANUAL' });
    const times = await staffTimeService.correct(someone.id, today, { kind: 'TIMES', inAt: '07:00', outAt: '15:30' });
    expect(times).toMatchObject({ status: 'PRESENT', lateMinutes: 0, workedMinutes: 510 });
    expect(await staffTimeService.correct(someone.id, today, { kind: 'CLEAR' })).toBeNull();
    expect(getTables().audit.filter((a) => a.action === 'staffTime.correct')).toHaveLength(3);
    await expect(staffTimeService.correct(someone.id, '2099-01-01', { kind: 'CLEAR' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(staffTimeService.correct(someone.id, '2026-02-31', { kind: 'CLEAR' })).rejects.toMatchObject({ code: 'VALIDATION' });

    loginAs('ACCOUNTANT');
    expect((await staffTimeService.month()).rows.length).toBeGreaterThan(0);
    await expect(staffTimeService.correct(someone.id, today, { kind: 'CLEAR' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(staffTimeService.assignCard({ staffId: someone.id, uid: '04:00:00:00:00:00:01' })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    loginAs('DUTY');
    await expect(staffTimeService.day()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const mine = await staffTimeService.mine();
    expect(mine.row?.staffId).toBe(getTables().staff.find((s) => s.username === 'navbatchi')?.id);
  });
});
