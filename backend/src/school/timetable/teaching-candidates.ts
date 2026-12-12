// Dars jadvali o'qituvchisini aniqlash uchun sinflarning faol dars yuklamalari (TZ P16). Faqat faol, anonimlashtirilmagan
// xodimlar — ishdan ketgan yoki o'chirilgan o'qituvchi jadvalda ko'rinmaydi. `lesson-teacher.ts` ga beriladi.

import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay } from '../../common/time/tashkent';
import { activeTeachingWhere } from '../auth/staff-scope';
import { TeachingCandidate } from './lesson-teacher';

type Db = Prisma.TransactionClient | PrismaService;

/** Sinf -> nomzodlar. Ro'yxatda yo'q sinf — nomzodsiz (bo'sh ro'yxat). */
export async function teachingCandidatesOf(
  db: Db,
  schoolId: string,
  classIds: readonly string[],
  today: string = tashkentDay(),
): Promise<Map<string, TeachingCandidate[]>> {
  const byClass = new Map<string, TeachingCandidate[]>(classIds.map((id) => [id, []]));
  if (classIds.length === 0) return byClass;
  const rows = await db.schoolTeachingAssignment.findMany({
    where: {
      schoolId,
      classId: { in: [...classIds] },
      ...activeTeachingWhere(today),
      staff: { active: true, anonymizedAt: null },
    },
    select: { classId: true, staffId: true, subject: true, staff: { select: { fullName: true } }, customSubject: { select: { name: true } } },
  });
  for (const row of rows) {
    byClass.get(row.classId)?.push({
      staffId: row.staffId,
      fullName: row.staff.fullName,
      subject: row.subject,
      customName: row.customSubject?.name ?? null,
    });
  }
  return byClass;
}
