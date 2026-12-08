// Rahbar telefoni ko'rinishlari (TZ U60, U61) — OQ RO'YXAT: faqat shu yerda yozilgan maydonlar telefonga chiqadi.
// To'lov tarixi va kim nima qilgani (`history`, `byStaffId`), chek saqlash kaliti, audit oldin/keyin nusxalari va
// sessiyasi, kayfiyat kesimlari telefonga chiqmaydi. Hisob-kitob yo'q — panel servislari natijasidan tanlov.

import { SchoolAuditLog, SchoolStaffRole, SchoolVerificationRequest } from '@prisma/client';
import { isLeaderRole, LeaderRole } from '../auth/leader';
import type { ChildRef } from '../comms/comms-roster';
import type { PaymentRow } from '../comms/payment-views';
import { toVerificationStatus } from '../comms/verifications.service';

// ── «E'tibor talab sinflar» (U61) ────────────────────────────────────

/** Davomati shundan past sinf — e'tibor talab (foiz). */
export const ATTENTION_ATTENDANCE_BELOW = 90;
/** Maktab o'rtachasidan shuncha punkt va undan ko'p past — e'tibor talab. */
export const ATTENTION_GAP_POINTS = 5;
/** Ota-ona ulanishi shundan past — qo'shimcha sabab (foiz). */
export const ATTENTION_PARENT_LINK_BELOW = 50;
/** Ro'yxatda ko'pi bilan. */
export const ATTENTION_LIMIT = 5;

export type AttentionReason = 'LOW_ATTENDANCE' | 'LOW_PARENT_LINK';

export interface ClassAttendance {
  classId: string;
  className: string;
  rate: number;
  /** Shu sinfda hisoblangan davomat yozuvlari (0 — darssiz yoki yozuvsiz). */
  decided: number;
}

export interface AttentionClass {
  classId: string;
  className: string;
  attendanceRate: number;
  parentLinkRate: number | null;
  reasons: AttentionReason[];
}

/** Davomati hisoblangan sinflardan: davomat past yoki ota-ona ulanishi past; eng past davomat birinchi. */
export function attentionClasses(
  attendance: { rate: number; byClass: readonly ClassAttendance[] } | null,
  parents: { byClass: readonly { classId: string; rate: number }[] } | null,
): AttentionClass[] {
  if (!attendance) return [];
  const linkRate = new Map((parents?.byClass ?? []).map((p) => [p.classId, p.rate]));
  return attendance.byClass
    .filter((c) => c.decided > 0)
    .flatMap((c) => {
      const parentLinkRate = linkRate.get(c.classId) ?? null;
      const reasons: AttentionReason[] = [];
      if (c.rate < ATTENTION_ATTENDANCE_BELOW || attendance.rate - c.rate >= ATTENTION_GAP_POINTS) reasons.push('LOW_ATTENDANCE');
      if (parentLinkRate !== null && parentLinkRate < ATTENTION_PARENT_LINK_BELOW) reasons.push('LOW_PARENT_LINK');
      return reasons.length > 0 ? [{ classId: c.classId, className: c.className, attendanceRate: c.rate, parentLinkRate, reasons }] : [];
    })
    .sort((a, b) => a.attendanceRate - b.attendanceRate)
    .slice(0, ATTENTION_LIMIT);
}

// ── Kayfiyat (U61) ───────────────────────────────────────────────────

/** Telefonda kayfiyat shundan kam javobda ko'rsatilmaydi (panel K = 5 dan qattiqroq). */
export const LEADER_CARE_MIN_RESPONDENTS = 10;

export interface CareSummary {
  surveys: number;
  invited: number;
  respondents: number;
  participation: number;
  wellbeing: number | null;
}

/** Telefondagi kayfiyat: chegaradan kam javobda ishtirok sonlari ham `null`. */
export interface LeaderCareSummary {
  surveys: number;
  invited: number | null;
  respondents: number | null;
  participation: number | null;
  wellbeing: number | null;
}

/** Hisobotdagi kayfiyat bo'limi: `wellbeingRespondents` — ko'rsatkich olingan YAGONA so'rovnomaning javoblari. */
export interface ReportCare extends CareSummary {
  wellbeingRespondents: number;
}

/**
 * Faqat umumiy ko'rsatkich: kesimlar (yosh guruhlari) va murojaatlar soni telefonga chiqmaydi. Chegara — ko'rsatkich
 * olingan so'rovnoma javoblari bo'yicha (davrdagi jami bo'yicha emas: 6 + 5 javobli ikki so'rovnoma 10 ga yetmaydi).
 * Chegaradan kam bo'lsa ishtirok sonlari ham yashiriladi — kichik guruhda kim javob bergani taxmin qilinmasin.
 */
export function leaderCare(care: ReportCare | null): LeaderCareSummary | null {
  if (!care) return null;
  if (care.wellbeingRespondents < LEADER_CARE_MIN_RESPONDENTS) {
    return { surveys: care.surveys, invited: null, respondents: null, participation: null, wellbeing: null };
  }
  return {
    surveys: care.surveys,
    invited: care.invited,
    respondents: care.respondents,
    participation: care.participation,
    wellbeing: care.wellbeing,
  };
}

// ── To'lovlar (U60) ──────────────────────────────────────────────────

const childRef = (c: ChildRef) => ({ name: c.name, className: c.className });

export function toLeaderPaymentRow(r: PaymentRow) {
  return {
    id: r.id,
    guardianName: r.guardianName,
    phone: r.phone,
    linked: r.linkStatus === 'LINKED',
    children: r.children.map(childRef),
    nextDate: r.nextDate,
    prepaidMonths: r.prepaidMonths,
    paused: r.paused,
    dueSoon: r.dueSoon,
    overdue: r.overdue,
    openVerifications: r.openVerifications,
  };
}

export type VerificationWithPayment = SchoolVerificationRequest & {
  payment: { nextDate: string; prepaidMonths: number; paused: boolean };
};

export function toLeaderVerification(
  v: VerificationWithPayment,
  extra: { guardianName: string; phone: string; children: readonly ChildRef[]; answeredByName: string | null },
) {
  return {
    id: v.id,
    guardianName: extra.guardianName,
    phone: extra.phone,
    children: extra.children.map(childRef),
    message: v.message,
    createdAt: v.createdAt.toISOString(),
    status: toVerificationStatus(v.status),
    answer: v.answer,
    answeredByName: extra.answeredByName,
    answeredAt: v.answeredAt?.toISOString() ?? null,
    /** Chek rasmi bor — `GET /school/leader/payments/verifications/:id/receipt` (Bearer). */
    hasReceipt: Boolean(v.receiptKey),
    payment: { nextDate: v.payment.nextDate, prepaidMonths: v.payment.prepaidMonths, paused: v.payment.paused },
  };
}

// ── Audit (U61) ──────────────────────────────────────────────────────

/**
 * «Ustoz kafolati»: rahbar telefonida oddiy xodimning ismi emas, faqat roli — bitta o'qituvchining faolligi kuzatilmaydi.
 * Rahbar (direktor / admin) va tizim yozuvlari — ism bilan.
 */
export const LEADER_AUDIT_ROLE_LABEL: Record<Exclude<SchoolStaffRole, LeaderRole>, string> = {
  TEACHER: "O'qituvchi",
  HOMEROOM: 'Sinf rahbari',
  DUTY: 'Navbatchi',
  ACCOUNTANT: 'Buxgalter',
  PSYCHOLOGIST: 'Psixolog',
};
/** O'chirilgan yoki topilmagan xodim. */
export const LEADER_AUDIT_UNKNOWN_ACTOR = 'Xodim';

/** `role` — `actorId` bo'yicha joriy rol (xodim topilmasa — `undefined`). */
export function leaderAuditActorName(a: SchoolAuditLog, role: SchoolStaffRole | undefined): string {
  if (!a.actorId) return a.actorName;
  if (!role) return LEADER_AUDIT_UNKNOWN_ACTOR;
  return isLeaderRole(role) ? a.actorName : LEADER_AUDIT_ROLE_LABEL[role];
}

/** `actorName` — `leaderAuditActorName` natijasi; `actorId` telefonga chiqmaydi. */
export function toLeaderAuditEntry(a: SchoolAuditLog, actorName: string) {
  return {
    id: a.id,
    at: a.at.toISOString(),
    actorName,
    module: a.module,
    action: a.action,
    summary: a.summary,
    ...(a.params && { params: a.params as Record<string, string | number> }),
    /** PANEL / MOBILE / SYSTEM; eski yozuvlarda yo'q. */
    ...(a.channel && { channel: a.channel }),
  };
}
