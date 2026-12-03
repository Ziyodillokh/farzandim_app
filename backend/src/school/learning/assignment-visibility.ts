// Bolaga ko'rinadigan topshiriqlar (ro'yxat va yozma vazifa topshirish uchun UMUMIY qoida):
// bolaning HOZIRGI sinfiga berilgan, muddati o'tganlari — oxirgi shuncha kun.

import { Prisma } from '@prisma/client';
import { addDays } from '../../common/time/tashkent';

export const OVERDUE_VISIBLE_DAYS = 7;

/** O'chirilmagan (yumshoq o'chirish, TZ P03) topshiriq — topshiriqni o'qiydigan HAR BIR so'rovda bo'ladi. */
export const LIVE_ASSIGNMENT = { deletedAt: null } as const satisfies Prisma.SchoolLearningAssignmentWhereInput;

export function childAssignmentWhere(
  student: { schoolId: string; classId: string },
  today: string,
): Prisma.SchoolLearningAssignmentWhereInput {
  return {
    ...LIVE_ASSIGNMENT,
    schoolId: student.schoolId,
    classIds: { has: student.classId },
    dueDate: { gte: addDays(today, -OVERDUE_VISIBLE_DAYS) },
  };
}

/** `childAssignmentWhere` bilan BIR XIL qoida, xotirada (cron eslatmalari uchun): o'chirilmagan, maktab, joriy sinf, muddati. */
export function isAssignmentVisible(
  student: { schoolId: string; classId: string },
  assignment: { schoolId: string; classIds: readonly string[]; dueDate: string; deletedAt?: Date | null },
  today: string,
): boolean {
  return (
    !assignment.deletedAt &&
    assignment.schoolId === student.schoolId &&
    assignment.classIds.includes(student.classId) &&
    assignment.dueDate >= addDays(today, -OVERDUE_VISIBLE_DAYS)
  );
}
