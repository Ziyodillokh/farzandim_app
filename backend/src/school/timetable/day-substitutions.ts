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

export const substitutionKey = (classId: string, periodNo: number) => `${classId}:${periodNo}`;

/** [day] ning o'rinbosarlari: shu sinflardagi (darsni boshqa xodim o'tadi) va shu xodimlarga tayinlanganlari. */
export async function daySubstitutions(
  db: Db,
  schoolId: string,
  day: string,
  scope: { classIds?: readonly string[]; staffIds?: readonly string[] },
): Promise<DaySubstitution[]> {
  const or: Prisma.SchoolSubstitutionWhereInput[] = [];
  if (scope.classIds?.length) or.push({ classId: { in: [...scope.classIds] } });
  if (scope.staffIds?.length) or.push({ staffId: { in: [...scope.staffIds] } });
  if (or.length === 0) return [];
  return db.schoolSubstitution.findMany({
    where: { schoolId, date: day, staff: { active: true, anonymizedAt: null }, OR: or },
    select: { classId: true, periodNo: true, staffId: true },
  });
}

/** `sinf:davr` → o'rinbosar xodim. */
export function substituteMap(rows: readonly DaySubstitution[]): ReadonlyMap<string, string> {
  return new Map(rows.map((r) => [substitutionKey(r.classId, r.periodNo), r.staffId]));
}
