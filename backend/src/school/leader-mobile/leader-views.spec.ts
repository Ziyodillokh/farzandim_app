import { findNeverOnMobileKey } from '../auth/mobile-response.interceptor';
import {
  ATTENTION_ATTENDANCE_BELOW,
  ATTENTION_GAP_POINTS,
  ATTENTION_LIMIT,
  attentionClasses,
  LEADER_CARE_MIN_RESPONDENTS,
  leaderAuditActorName,
  leaderCare,
  toLeaderAuditEntry,
  toLeaderPaymentRow,
  toLeaderVerification,
} from './leader-views';

const cls = (classId: string, rate: number, extra: object = {}) => ({ classId, className: classId, students: 20, rate, late: 0, absent: 0, excused: 0, decided: 100, ...extra });

describe('attentionClasses (TZ U61)', () => {
  it('konstantalar', () => {
    expect([ATTENTION_ATTENDANCE_BELOW, ATTENTION_GAP_POINTS, ATTENTION_LIMIT]).toEqual([90, 5, 5]);
  });

  it("davomat < 90% yoki maktab o'rtachasidan ≥ 5 punkt past; ota-ona ulanishi < 50% — sabab; eng pasti birinchi", () => {
    const attendance = { rate: 96, byClass: [cls('5-A', 97), cls('6-B', 91), cls('7-A', 88), cls('9-A', 95)] };
    const parents = { byClass: [{ classId: '5-A', rate: 80 }, { classId: '6-B', rate: 40 }, { classId: '7-A', rate: 70 }, { classId: '9-A', rate: 30 }] };
    expect(attentionClasses(attendance, parents)).toEqual([
      { classId: '7-A', className: '7-A', attendanceRate: 88, parentLinkRate: 70, reasons: ['LOW_ATTENDANCE'] },
      { classId: '6-B', className: '6-B', attendanceRate: 91, parentLinkRate: 40, reasons: ['LOW_ATTENDANCE', 'LOW_PARENT_LINK'] },
      { classId: '9-A', className: '9-A', attendanceRate: 95, parentLinkRate: 30, reasons: ['LOW_PARENT_LINK'] },
    ]);
  });

  it("davomat hisoblanmagan sinf (yozuv yo'q) — ro'yxatda yo'q; ko'pi bilan 5 ta; bo'limlar yo'q bo'lsa — bo'sh", () => {
    const many = { rate: 95, byClass: [cls('X', 0, { decided: 0 }), ...['A', 'B', 'C', 'D', 'E', 'F'].map((c, i) => cls(c, 80 + i))] };
    const res = attentionClasses(many, null);
    expect(res.map((r) => r.classId)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(res[0]).toMatchObject({ parentLinkRate: null, reasons: ['LOW_ATTENDANCE'] });
    expect(attentionClasses(null, null)).toEqual([]);
  });
});

describe('leaderCare — kayfiyat faqat umumiy, < 10 javob — yashiriladi', () => {
  const care = {
    surveys: 2, invited: 40, respondents: 12, participation: 30, wellbeing: 3.6, wellbeingRespondents: 12, requests: 3,
    groups: [{ key: '10-12', respondents: 6, hidden: false, wellbeing: 3.1 }],
  };
  it('guruhlar (kesim) va murojaatlar telefonga chiqmaydi', () => {
    expect(leaderCare(care)).toEqual({ surveys: 2, invited: 40, respondents: 12, participation: 30, wellbeing: 3.6 });
  });
  it(`${LEADER_CARE_MIN_RESPONDENTS} dan kam javob — wellbeing va ishtirok sonlari null (kichik sinfda kim javob bergani taxmin qilinmasin), so'rovnomalar soni qoladi`, () => {
    expect(leaderCare({ ...care, respondents: 9, wellbeingRespondents: 9 })).toEqual({ surveys: 2, invited: null, respondents: null, participation: null, wellbeing: null });
    expect(leaderCare(null)).toBeNull();
  });

  it("chegara — ko'rsatkich olingan so'rovnoma javoblari bo'yicha (davrdagi jami emas): 6 + 5 = 11, lekin ko'rsatkich 6 talikdan — null", () => {
    expect(leaderCare({ ...care, respondents: 11, wellbeingRespondents: 6 })).toEqual({ surveys: 2, invited: null, respondents: null, participation: null, wellbeing: null });
  });
});

describe("mobil DTO'lar — tarix, kalit, oldin/keyin yo'q", () => {
  it("to'lov qatori", () => {
    const row = {
      id: 'p1', guardianId: 'g1', studentIds: ['s1'], nextDate: '2026-12-20', prepaidMonths: 1, paused: false,
      history: [{ at: 'x', byStaffId: 'st', action: 'CREATED' as const, note: 'n' }],
      guardianName: 'Karimova Feruza', phone: '+998 90 111 22 33', linkStatus: 'LINKED' as const,
      children: [{ id: 's1', name: 'Aziza Karimova', classId: 'c1', className: '6-B' }],
      dueSoon: true, overdue: false, openVerifications: 1, lastEntry: { at: 'x', byStaffId: 'st', action: 'CREATED' as const, note: 'n' },
    };
    const view = toLeaderPaymentRow(row);
    expect(view).toEqual({
      id: 'p1', guardianName: 'Karimova Feruza', phone: '+998 90 111 22 33', linked: true,
      children: [{ name: 'Aziza Karimova', className: '6-B' }],
      nextDate: '2026-12-20', prepaidMonths: 1, paused: false, dueSoon: true, overdue: false, openVerifications: 1,
    });
    expect(JSON.stringify(view)).not.toMatch(/byStaffId|history|studentIds/);
  });

  it("chek — kalitsiz, faqat `hasReceipt`", () => {
    const view = toLeaderVerification(
      {
        id: 'v1', schoolId: 's', guardianId: 'g1', paymentReminderId: 'p1', message: "To'ladim", status: 'OPEN', answer: null,
        answeredByStaffId: null, answeredAt: null, createdAt: new Date('2026-12-07T10:00:00Z'),
        receiptKey: 'school/s/receipts/v1.jpg', receiptType: 'image/jpeg', receiptSize: 1000,
        payment: { nextDate: '2026-12-01', prepaidMonths: 0, paused: false },
      },
      { guardianName: 'Karimova Feruza', phone: '+998 90 111 22 33', children: [{ id: 's1', name: 'Aziza', classId: 'c1', className: '6-B' }], answeredByName: null },
    );
    expect(view).toMatchObject({ id: 'v1', status: 'OPEN', hasReceipt: true, createdAt: '2026-12-07T10:00:00.000Z', payment: { nextDate: '2026-12-01' } });
    expect(findNeverOnMobileKey(view)).toBeNull();
    expect(JSON.stringify(view)).not.toMatch(/receipts\/|receiptType|paymentReminderId/);
  });

  const auditRow = (over: object = {}) => ({
    id: 'a1', schoolId: 's', at: new Date('2026-12-07T10:00:00Z'), actorId: 'st', actorName: 'Akmal Yusupov', module: 'PAYMENTS',
    action: 'verification.answer', entityId: 'v1', summary: 'Javob berildi', params: { name: 'Feruza' },
    before: { phone: '+998 90 111 22 33' }, after: { phone: '+998 90 111 22 33' }, ip: '1.2.3.4', channel: 'MOBILE' as const, sessionId: 'sess',
    ...over,
  });

  it('audit yozuvi — kanal bilan, oldin/keyin, sessiya va actorId siz; ism — berilgan ko\'rinish', () => {
    expect(toLeaderAuditEntry(auditRow(), 'Akmal Yusupov')).toEqual({
      id: 'a1', at: '2026-12-07T10:00:00.000Z', actorName: 'Akmal Yusupov', module: 'PAYMENTS', action: 'verification.answer',
      summary: 'Javob berildi', params: { name: 'Feruza' }, channel: 'MOBILE',
    });
    expect(toLeaderAuditEntry(auditRow(), 'Sinf rahbari')).toMatchObject({ actorName: 'Sinf rahbari' });
  });

  it("«Ustoz kafolati»: rahbar va tizim — ism bilan; boshqa xodim — faqat roli; o'chirilgan / noma'lum — «Xodim»", () => {
    const row = auditRow();
    expect(leaderAuditActorName(row, 'DIRECTOR')).toBe('Akmal Yusupov');
    expect(leaderAuditActorName(row, 'ADMIN')).toBe('Akmal Yusupov');
    expect(leaderAuditActorName(row, 'ACADEMIC_DEPUTY')).toBe('Akmal Yusupov');
    expect(leaderAuditActorName(auditRow({ actorId: null, actorName: 'Tizim' }), undefined)).toBe('Tizim');
    expect(
      (['TEACHER', 'HOMEROOM', 'DUTY', 'ACCOUNTANT', 'PSYCHOLOGIST'] as const).map((role) => leaderAuditActorName(row, role)),
    ).toEqual(["O'qituvchi", 'Sinf rahbari', 'Navbatchi', 'Buxgalter', 'Psixolog']);
    expect(leaderAuditActorName(row, undefined)).toBe('Xodim');
  });
});
