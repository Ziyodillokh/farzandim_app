// «Sababli» ariza ko'rinishlari (TZ U35): xodim (izoh — faqat sinf rahbariga) va ota-ona (holat tarixi, izoh — faqat
// yuborgan ota-onaga). Xodim ismlari ota-onaga ko'rsatilmaydi — tarixda faqat «Sinf rahbari» yoki «Maktab».

import { SchoolAbsenceNotice } from '@prisma/client';

export type NoticeHistoryKind = 'SUBMITTED' | 'CONFIRMED' | 'REJECTED' | 'CERTIFICATE_SEEN';
/** Kim: ota-ona, sinf rahbari yoki boshqa xodim (admin — «Maktab»). */
export type NoticeActor = 'PARENT' | 'HOMEROOM' | 'SCHOOL';

export interface NoticeHistoryEntry {
  kind: NoticeHistoryKind;
  at: string;
  by: NoticeActor | null;
}

/** Holat tarixi (vaqt bo'yicha): yuborildi → tasdiqlandi / rad etildi → ma'lumotnoma ko'rildi. */
export function noticeHistory(row: SchoolAbsenceNotice): NoticeHistoryEntry[] {
  const entries: NoticeHistoryEntry[] = [{ kind: 'SUBMITTED', at: row.submittedAt.toISOString(), by: 'PARENT' }];
  if (row.decidedAt && row.status !== 'PENDING') {
    entries.push({ kind: row.status, at: row.decidedAt.toISOString(), by: row.decidedByHomeroom ? 'HOMEROOM' : 'SCHOOL' });
  }
  if (row.certificateSeenAt) entries.push({ kind: 'CERTIFICATE_SEEN', at: row.certificateSeenAt.toISOString(), by: null });
  return entries.sort((a, b) => a.at.localeCompare(b.at));
}

function baseView(row: SchoolAbsenceNotice) {
  return {
    id: row.id,
    studentId: row.studentId,
    classId: row.classId,
    fromDate: row.fromDate,
    toDate: row.toDate,
    reason: row.reason,
    status: row.status,
    submittedAt: row.submittedAt.toISOString(),
    decidedAt: row.decidedAt?.toISOString() ?? null,
    rejectReason: row.rejectReason,
    certificateSeenAt: row.certificateSeenAt?.toISOString() ?? null,
    history: noticeHistory(row),
  };
}

export interface StaffNoticeContext {
  studentName: string;
  className: string;
  guardianName: string | null;
  decidedByName: string | null;
  certificateSeenByName: string | null;
  /** Ko'rayotgan xodim — shu sinf rahbari (izohni faqat u ko'radi). */
  isHomeroom: boolean;
}

export function toStaffNoticeView(row: SchoolAbsenceNotice, ctx: StaffNoticeContext) {
  const { isHomeroom, ...names } = ctx;
  return { ...baseView(row), ...names, note: isHomeroom ? row.note : null };
}

export type StaffNoticeView = ReturnType<typeof toStaffNoticeView>;

export function toParentNoticeView(row: SchoolAbsenceNotice, ctx: { studentName: string; className: string; userId: string }) {
  const mine = row.submittedByUserId === ctx.userId;
  return {
    ...baseView(row),
    studentName: ctx.studentName,
    className: ctx.className,
    note: mine ? row.note : null,
    requestedByMe: mine,
  };
}
