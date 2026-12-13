// Dars yuklamasi va xodim formasi (TZ P14). «Dars yuklamasi» sahifasi — yuklamaning asosiy manbai; xodim formasidagi
// sinflar (`SchoolStaffClass`) fan o'qituvchisi (TEACHER) uchun shu yuklamaning ko'zgusi:
// - forma saqlanganda: ro'yxatga yangi kirgan sinf — fan belgilanmagan yuklama; ro'yxatdan chiqqan sinfning faqat
//   FANSIZ (formadan yaratilgan) yuklamalari tugaydi — fanli yuklamalar faqat sahifada boshqariladi (eski forma
//   oynasi sahifada berilgan yuklamani jimgina o'chirmaydi);
// - rol sinf rahbari yoki zavuchga o'zgarsa — yuklamalar qoladi (ular ham dars berishi mumkin); yuklama ola olmaydigan
//   rolga o'zgarsa — barcha ochiq yuklamalar tugaydi;
// - har yozuvdan keyin formadagi sinflar ochiq yuklamalar sinflariga tenglashtiriladi (`mirrorTeachingClasses`).
// Sahifa va forma bir xil maktab qulfi ostida ishlaydi (`lockSchoolTeaching`).

import { Prisma, SchoolStaffRole } from '@prisma/client';
import { addDays, tashkentDay } from '../../common/time/tashkent';
import { isCancelled, openTeachingWhere, TEACHING_ROLES } from '../teaching/teaching-rules';

type Db = Pick<Prisma.TransactionClient, 'schoolTeachingAssignment'>;
type MirrorDb = Pick<Prisma.TransactionClient, 'schoolTeachingAssignment' | 'schoolStaffClass' | 'schoolStaff'>;

/** Maktab bo'yicha dars yuklamasi yozuvlari ketma-ket (sahifa va xodim formasi): tranzaksiya oxirigacha. */
export async function lockSchoolTeaching(tx: Pick<Prisma.TransactionClient, '$executeRaw'>, schoolId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`school-teaching:${schoolId}`}, 0))`;
}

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

const canTeach = (role: SchoolStaffRole) => TEACHING_ROLES.includes(role);

export async function syncTeachingAssignments(db: Db, input: TeachingSyncInput, today: string = tashkentDay()): Promise<void> {
  const wasTeacher = input.previousRole === 'TEACHER';
  if (input.role !== 'TEACHER' && !wasTeacher) return;
  // Sinf rahbari yoki zavuchga o'tdi — yuklamalar qoladi (sahifada boshqariladi).
  if (input.role !== 'TEACHER' && canTeach(input.role)) return;

  const open = (
    await db.schoolTeachingAssignment.findMany({
      where: { staffId: input.staffId, ...openTeachingWhere(today) },
      select: { id: true, classId: true, subject: true, startsOn: true, endsOn: true },
    })
  ).filter((a) => !isCancelled(a));
  const yesterday = addDays(today, -1);

  // Yuklama ola olmaydigan rolga o'tdi — hammasi tugaydi.
  if (!canTeach(input.role)) {
    if (open.length > 0) await db.schoolTeachingAssignment.updateMany({ where: { id: { in: open.map((a) => a.id) } }, data: { endsOn: yesterday } });
    return;
  }

  const wanted = new Set(input.classIds);
  const ended = open.filter((a) => a.subject === null && !wanted.has(a.classId)).map((a) => a.id);
  if (ended.length > 0) {
    await db.schoolTeachingAssignment.updateMany({ where: { id: { in: ended } }, data: { endsOn: yesterday } });
  }
  const covered = new Set(open.map((a) => a.classId));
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

/**
 * Teskari yo'nalish: «Dars yuklamasi»da yuklama qo'shilsa / tugatilsa — fan o'qituvchisining formadagi sinflari
 * (`SchoolStaffClass`) ochiq yuklamalar sinflariga tenglashtiriladi. Shunda formani saqlash sahifada berilgan yuklamani
 * jimgina tugatmaydi, oxirgi yuklamasi tugagan sinf esa formadan ham chiqadi. Sinf rahbarining formasi (rahbarlik)
 * tegilmaydi.
 */
export async function mirrorTeachingClasses(db: MirrorDb, staffId: string, today: string = tashkentDay()): Promise<void> {
  const staff = await db.schoolStaff.findUnique({ where: { id: staffId }, select: { role: true } });
  if (staff?.role !== 'TEACHER') return;
  const open = (
    await db.schoolTeachingAssignment.findMany({
      where: { staffId, ...openTeachingWhere(today) },
      select: { classId: true, startsOn: true, endsOn: true },
    })
  ).filter((a) => !isCancelled(a));
  const classIds = [...new Set(open.map((a) => a.classId))];
  await db.schoolStaffClass.deleteMany({ where: { staffId, classId: { notIn: classIds } } });
  if (classIds.length > 0) {
    await db.schoolStaffClass.createMany({ data: classIds.map((classId) => ({ staffId, classId })), skipDuplicates: true });
  }
}
