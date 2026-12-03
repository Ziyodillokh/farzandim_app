import { isDueSoon, isOverdue, PaymentRow, paymentStats, queryPaymentRows } from './payment-views';

const TODAY = '2026-12-03';

const row = (id: string, nextDate: string, extra: Partial<PaymentRow> = {}): PaymentRow => {
  const base = { paused: false, nextDate, ...extra };
  return {
    id,
    guardianId: `g-${id}`,
    studentIds: [`s-${id}`],
    prepaidMonths: 0,
    history: [],
    guardianName: `Oila ${id}`,
    phone: '',
    linkStatus: 'LINKED',
    children: [],
    openVerifications: 0,
    lastEntry: null,
    ...base,
    dueSoon: isDueSoon(base, TODAY),
    overdue: isOverdue(base, TODAY),
  };
};

describe("to'lov eslatmasi: sanasi o'tgan (buxgalter ko'rinishi)", () => {
  it("sana bugundan oldin va to'xtatilmagan bo'lsa — sanasi o'tgan; bugun yoki keyin — yo'q", () => {
    expect(isOverdue({ paused: false, nextDate: '2026-12-02' }, TODAY)).toBe(true);
    expect(isOverdue({ paused: false, nextDate: TODAY }, TODAY)).toBe(false);
    expect(isOverdue({ paused: false, nextDate: '2026-12-10' }, TODAY)).toBe(false);
    expect(isOverdue({ paused: true, nextDate: '2026-11-01' }, TODAY)).toBe(false);
  });

  it("ko'rsatkichlarda sanasi o'tganlar alohida sanaladi (yaqinlar bilan kesishmaydi)", () => {
    const stats = paymentStats(
      [
        { paused: false, nextDate: '2026-11-20', prepaidMonths: 0 },
        { paused: false, nextDate: '2026-12-05', prepaidMonths: 0 },
        { paused: true, nextDate: '2026-11-01', prepaidMonths: 0 },
      ],
      TODAY,
    );
    expect(stats).toMatchObject({ families: 3, overdue: 1, dueSoon: 1, paused: 1, nearestDate: '2026-12-05' });
  });

  it('OVERDUE filtri faqat sanasi o\'tganlarni qaytaradi, eng eskisi birinchi', () => {
    const rows = [row('a', '2026-12-20'), row('b', '2026-11-28'), row('c', '2026-10-15'), row('d', '2026-11-01', { paused: true })];
    expect(queryPaymentRows(rows, { filter: 'OVERDUE' }).map((r) => r.id)).toEqual(['c', 'b']);
  });
});
