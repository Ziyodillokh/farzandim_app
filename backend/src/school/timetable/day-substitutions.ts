// Kunning dars o'rinbosarlari (TZ U37, P29c): o'rinbosar tayinlangan darsni o'sha kuni u o'tadi. O'qituvchining
// «Bugun» ekrani (`me/me-today.service.ts`) va push dispetcherining «hozir darsdami» tekshiruvi
// (`staff-notify/staff-lessons.ts`) shu qoidaga tayanadi — 1-dars yo'qlamasining oluvchisi kabi (`roll-call.lessons.ts`).
// Faqat faol xodim: nofaol yoki anonimlashgan o'rinbosar — o'rinbosar yo'q, dars jadvaldagi o'qituvchiniki.

import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';

type Db = Prisma.TransactionClient | PrismaService;

export interface DaySubstitution {
  classId: string;
  periodNo: number;
  staffId: string;
}

export interface DatedSubstitution extends DaySubstitution {
  date: string;
}

type SubstitutionScope = { classIds?: readonly string[]; staffIds?: readonly string[] };

export const substitutionKey = (classId: string, periodNo: number) => `${classId}:${periodNo}`;

/** Shu sinflardagi (darsni boshqa xodim o'tadi) va shu xodimlarga tayinlangan o'rinbosarlar; doira bo'sh — `null`. */
function substitutionWhere(schoolId: string, date: Prisma.SchoolSubstitutionWhereInput['date'], scope: SubstitutionScope) {
  const or: Prisma.SchoolSubstitutionWhereInput[] = [];
  if (scope.classIds?.length) or.push({ classId: { in: [...scope.classIds] } });
  if (scope.staffIds?.length) or.push({ staffId: { in: [...scope.staffIds] } });
  if (or.length === 0) return null;
  return { schoolId, date, staff: { active: true, anonymizedAt: null }, OR: or } satisfies Prisma.SchoolSubstitutionWhereInput;
}

/** [day] ning o'rinbosarlari: shu sinflardagi (darsni boshqa xodim o'tadi) va shu xodimlarga tayinlanganlari. */
export async function daySubstitutions(db: Db, schoolId: string, day: string, scope: SubstitutionScope): Promise<DaySubstitution[]> {
  const where = substitutionWhere(schoolId, day, scope);
  if (!where) return [];
  return db.schoolSubstitution.findMany({ where, select: { classId: true, periodNo: true, staffId: true } });
}

/** `[first, last]` kunlari (ikkalasi ham kiradi) o'rinbosarlari — `daySubstitutions` qoidasi, kuni bilan («Hafta» ekrani). */
export async function substitutionsBetween(db: Db, schoolId: string, first: string, last: string, scope: SubstitutionScope): Promise<DatedSubstitution[]> {
  const where = substitutionWhere(schoolId, { gte: first, lte: last }, scope);
  if (!where) return [];
  return db.schoolSubstitution.findMany({ where, select: { date: true, classId: true, periodNo: true, staffId: true } });
}

/** `sinf:davr` → o'rinbosar xodim. */
export function substituteMap(rows: readonly DaySubstitution[]): ReadonlyMap<string, string> {
  return new Map(rows.map((r) => [substitutionKey(r.classId, r.periodNo), r.staffId]));
}
