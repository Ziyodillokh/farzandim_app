// O'tish davri (TZ P14): «Dars yuklamasi» oynasi kelguncha xodim formasi / importidagi `classIds` fan o'qituvchisi
// (TEACHER) uchun faol dars yuklamasiga aylantiriladi — `SchoolStaffClass` bilan bir tranzaksiyada. Ro'yxatga yangi
// kirgan sinf — yangi yuklama (fan aniqlanmagan), ro'yxatdan chiqqan sinf — shu sinfdagi faol yuklamalar kecha bilan
// tugaydi; rol TEACHER'dan boshqasiga o'tsa — barcha faol yuklamalar tugaydi. Sinf rahbarligi — `syncHomeroom`.

import { Prisma, SchoolStaffRole } from '@prisma/client';
import { addDays, tashkentDay } from '../../common/time/tashkent';
import { activeTeachingWhere } from '../auth/staff-scope';

type Db = Pick<Prisma.TransactionClient, 'schoolTeachingAssignment'>;

export interface TeachingSyncInput {
  schoolId: string;
  staffId: string;
  /** Oldingi rol; yangi xodim — `null`. */
  previousRole: SchoolStaffRole | null;
  role: SchoolStaffRole;
  /** Formadagi (normallashtirilgan) sinflar. */
  classIds: readonly string[];
  /** Yuklamani yaratgan xodim (audit uchun). */
  actorStaffId: string;
}

export async function syncTeachingAssignments(db: Db, input: TeachingSyncInput, today: string = tashkentDay()): Promise<void> {
  if (input.role !== 'TEACHER' && input.previousRole !== 'TEACHER') return;
  const wanted = new Set(input.role === 'TEACHER' ? input.classIds : []);
  const active = await db.schoolTeachingAssignment.findMany({
    where: { staffId: input.staffId, ...activeTeachingWhere(today) },
    select: { id: true, classId: true },
  });
  const ended = active.filter((a) => !wanted.has(a.classId)).map((a) => a.id);
  if (ended.length > 0) {
    await db.schoolTeachingAssignment.updateMany({ where: { id: { in: ended } }, data: { endsOn: addDays(today, -1) } });
  }
  const covered = new Set(active.map((a) => a.classId));
  const added = [...wanted].filter((classId) => !covered.has(classId));
  if (added.length === 0) return;
  await db.schoolTeachingAssignment.createMany({
    data: added.map((classId) => ({
      schoolId: input.schoolId,
      staffId: input.staffId,
      classId,
      subject: null,
      startsOn: today,
      createdById: input.actorStaffId,
    })),
  });
}
