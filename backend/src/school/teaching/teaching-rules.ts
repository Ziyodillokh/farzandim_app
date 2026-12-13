// «Dars yuklamasi» sof qoidalari (TZ P14): faollik, takrorlanish (bir xil xodim × sinf × fan × guruh muddatlari
// kesishmasin), panel qatori ko'rinishi va tartib. Bazasiz — unit testda tekshiriladi.

import { Prisma, SchoolStaffRole, SchoolSubjectKey } from '@prisma/client';
import { compareClasses, compareUz } from '../common/list-query';
import { compareSubjects } from '../common/school-subjects';
import { addDays } from '../../common/time/tashkent';

/** Yuklama beriladigan rollar: fan o'qituvchisi, (boshqa sinfda dars beradigan) sinf rahbari va (ko'pincha dars ham beradigan) zavuch. */
export const TEACHING_ROLES: readonly SchoolStaffRole[] = ['TEACHER', 'HOMEROOM', 'ACADEMIC_DEPUTY'];

export const teachingInclude = {
  staff: { select: { fullName: true, role: true } },
  class: { select: { name: true, grade: true, letter: true } },
  customSubject: { select: { name: true } },
} satisfies Prisma.SchoolTeachingAssignmentInclude;

export interface TeachingKey {
  staffId: string;
  classId: string;
  subject: SchoolSubjectKey | null;
  /** Maktabning o'z fani (`subject = OTHER`); turli maktab fanlari — turli yuklama. */
  customSubjectId: string | null;
  groupName: string | null;
}

/** Muddat: `YYYY-MM-DD` kunlar, `endsOn` — shu kun ham kiradi; `null` — cheksiz. */
export interface TeachingSpan {
  startsOn: string;
  endsOn: string | null;
}

export interface TeachingRowLike extends TeachingKey, TeachingSpan {
  id: string;
  createdAt: Date;
  staff: { fullName: string; role: SchoolStaffRole };
  class: { name: string; grade: number; letter: string };
  customSubject: { name: string } | null;
}

export interface TeachingView {
  id: string;
  staffId: string;
  staffName: string;
  staffRole: SchoolStaffRole;
  classId: string;
  className: string;
  subject: SchoolSubjectKey | null;
  customSubjectId: string | null;
  /** Maktabning o'z fani nomi; lug'atdagi fan — `null` (nomi panel tarjimasida). */
  subjectName: string | null;
  groupName: string | null;
  startsOn: string;
  endsOn: string | null;
  active: boolean;
  createdAt: string;
}

/** `activeTeachingWhere` bilan bir xil: boshlangan va tugamagan (`today` — Toshkent kuni). */
export function isTeachingActive(span: TeachingSpan, today: string): boolean {
  return span.startsOn <= today && (span.endsOn === null || span.endsOn >= today);
}

/** Tugash boshlanishdan oldin — bekor qilingan, hech qachon faol bo'lmaydi. */
export function isCancelled(span: TeachingSpan): boolean {
  return span.endsOn !== null && span.endsOn < span.startsOn;
}

/**
 * Ro'yxatning «faol» filtri (`status=active`): tugamagan — bugun amal qiladi YOKI kelgusida boshlanadi; bekor
 * qilinganlar kirmaydi. Qator `active` belgisi esa qat'iy — faqat bugun amal qilsa (`isTeachingActive`).
 */
export function isTeachingOpen(span: TeachingSpan, today: string): boolean {
  return !isCancelled(span) && (span.endsOn === null || span.endsOn >= today);
}

/** «Yakunlash» sanasi: ochiq yuklama kecha bilan tugaydi (bugundan huquq bermaydi); allaqachon tugagan yoki bekor qilingani o'zgarmaydi. */
export function endingDate(span: TeachingSpan, today: string): string | null {
  return isTeachingOpen(span, today) ? addDays(today, -1) : span.endsOn;
}

/** `isTeachingOpen` ning baza qismi (bekor qilinganlar ustunlar solishtiruvi — xotirada, `isCancelled`). */
export function openTeachingWhere(today: string): Prisma.SchoolTeachingAssignmentWhereInput {
  return { OR: [{ endsOn: null }, { endsOn: { gte: today } }] };
}

/** Ikki muddat kamida bitta umumiy kunga ega (bekor qilingani hech narsa bilan kesishmaydi). */
export function spansOverlap(a: TeachingSpan, b: TeachingSpan): boolean {
  if (isCancelled(a) || isCancelled(b)) return false;
  return (a.endsOn === null || a.endsOn >= b.startsOn) && (b.endsOn === null || b.endsOn >= a.startsOn);
}

const groupKey = (groupName: string | null) => (groupName ?? '').trim().toLowerCase();

/** Bir xil yuklama: xodim, sinf, fan (maktab fani ham) va guruh (guruh — registrsiz, `null` = bo'sh). */
export function sameTeachingKey(a: TeachingKey, b: TeachingKey): boolean {
  return (
    a.staffId === b.staffId &&
    a.classId === b.classId &&
    a.subject === b.subject &&
    a.customSubjectId === b.customSubjectId &&
    groupKey(a.groupName) === groupKey(b.groupName)
  );
}

/**
 * Takroriy yuklama: shu kalitli, muddati kesishadigan boshqa qator (o'zi — `candidate.id` — hisobga olinmaydi).
 * Yangi yuklama uchun (`endsOn: null`) bu — «boshlanishidan oldin tugamagan faol yoki kelgusi yuklama».
 */
export function findDuplicate<T extends TeachingKey & TeachingSpan & { id: string }>(
  candidate: TeachingKey & TeachingSpan & { id?: string },
  rows: readonly T[],
): T | undefined {
  return rows.find((row) => row.id !== candidate.id && sameTeachingKey(row, candidate) && spansOverlap(row, candidate));
}

export type TeachingChanges = Partial<Pick<TeachingKey & TeachingSpan, 'subject' | 'customSubjectId' | 'groupName' | 'endsOn'>>;

export interface TeachingPatch {
  subject?: SchoolSubjectKey | null;
  customSubjectId?: string | null;
  groupName?: string | null;
  endsOn?: string | null;
}

/**
 * PATCH dan keyingi fan: maktab fani (id) berilsa — `OTHER` + o'sha fan; aks holda yuborilgan (yoki avvalgi) fan.
 * Maktab fani faqat `OTHER` bilan yashaydi: lug'atdagi fan yoki «belgilanmagan» tanlansa — olib tashlanadi.
 */
function nextSubjectOf(before: TeachingKey, patch: TeachingPatch): Pick<TeachingKey, 'subject' | 'customSubjectId'> {
  if (typeof patch.customSubjectId === 'string') return { subject: SchoolSubjectKey.OTHER, customSubjectId: patch.customSubjectId };
  const subject = patch.subject !== undefined ? patch.subject : before.subject;
  if (subject !== SchoolSubjectKey.OTHER) return { subject, customSubjectId: null };
  return { subject, customSubjectId: patch.customSubjectId === null ? null : before.customSubjectId };
}

/** PATCH tanasidan faqat haqiqatan o'zgargan maydonlar (yuborilmagan — `undefined` — o'zgarmaydi). */
export function teachingChanges(before: TeachingKey & TeachingSpan, patch: TeachingPatch): TeachingChanges {
  const next = nextSubjectOf(before, patch);
  return {
    ...(next.subject !== before.subject && { subject: next.subject }),
    ...(next.customSubjectId !== before.customSubjectId && { customSubjectId: next.customSubjectId }),
    ...(patch.groupName !== undefined && patch.groupName !== before.groupName && { groupName: patch.groupName }),
    ...(patch.endsOn !== undefined && patch.endsOn !== before.endsOn && { endsOn: patch.endsOn }),
  };
}

/**
 * PATCH dan keyin takror tekshiruvi kerakmi: kalit (fan / guruh) o'zgardi yoki muddat uzaydi (tugash olib tashlandi
 * yoki keyinroq). Qisqartirish (tugatish) yangi kesishma yaratmaydi — eski takror bo'lsa ham tugatishga to'sqinlik yo'q.
 */
export function needsDuplicateCheck(before: TeachingKey & TeachingSpan, next: TeachingKey & TeachingSpan): boolean {
  if (!sameTeachingKey(before, next)) return true;
  if (before.endsOn === null) return false;
  return next.endsOn === null || next.endsOn > before.endsOn;
}

/** Panel tartibi: sinf (raqam, harf) → fan (belgilanmagani birinchi; maktab fanlari — nomi bo'yicha) → xodim ismi → guruh → boshlanish. */
export function compareTeachingRows(a: TeachingRowLike, b: TeachingRowLike): number {
  return (
    compareClasses(a.class, b.class) ||
    compareSubjects(a.subject, b.subject) ||
    compareUz(a.customSubject?.name ?? '', b.customSubject?.name ?? '') ||
    compareUz(a.staff.fullName, b.staff.fullName) ||
    compareUz(a.groupName ?? '', b.groupName ?? '') ||
    a.startsOn.localeCompare(b.startsOn)
  );
}

export function toTeachingView(row: TeachingRowLike, today: string): TeachingView {
  return {
    id: row.id,
    staffId: row.staffId,
    staffName: row.staff.fullName,
    staffRole: row.staff.role,
    classId: row.classId,
    className: row.class.name,
    subject: row.subject,
    customSubjectId: row.customSubjectId,
    subjectName: row.customSubject?.name ?? null,
    groupName: row.groupName,
    startsOn: row.startsOn,
    endsOn: row.endsOn,
    active: isTeachingActive(row, today),
    createdAt: row.createdAt.toISOString(),
  };
}

/** Audit uchun ixcham ko'rinish (oldin / keyin). */
export function teachingAuditView(row: TeachingKey & TeachingSpan) {
  return {
    staffId: row.staffId,
    classId: row.classId,
    subject: row.subject,
    customSubjectId: row.customSubjectId,
    groupName: row.groupName,
    startsOn: row.startsOn,
    endsOn: row.endsOn,
  };
}
