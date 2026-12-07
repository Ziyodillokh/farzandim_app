// «Namuna maktabi»ni yaratish yoki boshlang'ich holatga qaytarish (TZ P23) — takror ishlaganda zarar qilmaydi.
// Bitta tranzaksiyada (advisory lock bilan — bir necha jarayon bir vaqtda ishga tushsa ham navbat bilan):
// 1) maktab qatori yangilanadi (kiosk / karta kalitlari saqlanadi);
// 2) maktabning `schoolId` li barcha jadvallari tozalanadi — xodimlar, ularning sessiyalari va smenadan tashqari
//    (tekshiruvchi kechasi tizimdan chiqib qolmasin);
// 3) rejadan tashqari xodimlar o'chiriladi, rejadagilar asl holatiga qaytadi (qulf, 2FA, sozlamalar tozalanadi);
// 4) sinflar, dars yuklamasi, dars jadvali, o'quvchilar, vasiylar, uy ishlari qayta yoziladi.
// Haqiqiy (isDemo=false) maktab shu kodni egallagan bo'lsa — hech narsaga tegmaydi, xato.

import { Prisma, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { hashStaffPassword } from '../auth/school-auth.service';
import { demoPurgeOrder, delegateName } from './demo-purge';
import { buildDemoSchool, DEMO_SCHOOL_CODE, DemoSchoolPlan } from './demo-school.data';

type Tx = Prisma.TransactionClient;

export interface DemoResetOptions {
  /** Toshkent kuni (YYYY-MM-DD). */
  today: string;
  /** Tekshiruvchilar paroli (muhitdan); yo'q — hisoblar parolsiz. */
  reviewerPassword?: string;
}

export interface DemoResetResult {
  schoolId: string;
  created: boolean;
}

const TX_OPTIONS = { timeout: 60_000, maxWait: 10_000 } as const;
const STALE_SESSION_MS = 7 * 24 * 60 * 60 * 1000;

export async function resetDemoSchool(prisma: PrismaClient, options: DemoResetOptions): Promise<DemoResetResult> {
  const plan = buildDemoSchool(options.today);
  const reviewerHash = await reviewerPasswordHash(prisma, plan, options.reviewerPassword);

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended('demo-school-reset', 0))`;
    const existing = await tx.school.findFirst({
      where: { OR: [{ id: plan.school.id }, { code: DEMO_SCHOOL_CODE }] },
      select: { id: true, isDemo: true },
    });
    if (existing && (!existing.isDemo || existing.id !== plan.school.id)) {
      throw new Error(`«${DEMO_SCHOOL_CODE}»: not a demo school — refusing to reset`);
    }
    await upsertSchool(tx, plan);
    await purge(tx, plan.school.id);
    await resetStaff(tx, plan, reviewerHash);
    await resetShift(tx, plan);
    await insertContent(tx, plan);
    return { schoolId: plan.school.id, created: !existing };
  }, TX_OPTIONS);
}

/** Saqlangan xesh shu parolga mos bo'lsa — o'zi (har kecha qayta xeshlanmaydi). */
async function reviewerPasswordHash(prisma: PrismaClient, plan: DemoSchoolPlan, password: string | undefined): Promise<string | null> {
  if (!password) return null;
  const reviewerIds = plan.staff.filter((s) => s.storeReviewer).map((s) => s.id);
  const rows = await prisma.schoolStaff.findMany({ where: { id: { in: reviewerIds } }, select: { passwordHash: true } });
  for (const row of rows) {
    if (row.passwordHash && (await bcrypt.compare(password, row.passwordHash))) return row.passwordHash;
  }
  return hashStaffPassword(password);
}

async function upsertSchool(tx: Tx, plan: DemoSchoolPlan): Promise<void> {
  const reset = {
    ...plan.school,
    phone: '',
    logo: null,
    lateAfterMinutes: 10,
    staffArrivalLeadMinutes: 15,
    latitude: null,
    longitude: null,
    zoneRadiusM: null,
    quarters: [],
    publicPage: Prisma.DbNull,
    status: 'ACTIVE' as const,
    ustozEnabled: true,
    isDemo: true,
  };
  await tx.school.upsert({
    where: { id: plan.school.id },
    create: { ...reset, kioskSecret: randomBytes(32).toString('base64url') },
    update: reset,
  });
}

/** `schoolId` li jadvallar (sxemadan; yangi jadvallar ham), saqlanadiganlardan tashqari. */
async function purge(tx: Tx, schoolId: string): Promise<void> {
  const delegates = tx as unknown as Record<string, { deleteMany(args: { where: { schoolId: string } }): Promise<unknown> }>;
  for (const model of demoPurgeOrder()) {
    await delegates[delegateName(model)]!.deleteMany({ where: { schoolId } });
  }
}

async function resetStaff(tx: Tx, plan: DemoSchoolPlan, reviewerHash: string | null): Promise<void> {
  const schoolId = plan.school.id;
  const now = new Date();
  await tx.schoolStaff.deleteMany({ where: { schoolId, id: { notIn: plan.staff.map((s) => s.id) } } });
  const previous = await tx.schoolStaff.findMany({ where: { schoolId }, select: { id: true, passwordHash: true } });
  const previousHash = new Map(previous.map((row) => [row.id, row.passwordHash]));
  for (const s of plan.staff) {
    const data = {
      fullName: s.fullName,
      position: s.position,
      role: s.role,
      phone: s.phone,
      email: '',
      photo: null,
      portrait: null,
      active: true,
      username: s.username,
      passwordHash: s.storeReviewer ? reviewerHash : null,
      mustChangePassword: false,
      failedLogins: 0,
      lockedUntil: null,
      totpSecret: null,
      totpLastStep: null,
      totpEnabled: false,
      language: 'uz',
      notifyPrefs: Prisma.DbNull,
      deletionRequestedAt: null,
      anonymizedAt: null,
      storeReviewer: s.storeReviewer,
    };
    await tx.schoolStaff.upsert({ where: { id: s.id }, create: { id: s.id, schoolId, ...data }, update: data });
  }
  // Parol almashgan (yoki olib tashlangan) tekshiruvchi — eski parol bilan ochilgan sessiyalari yopiladi (sizib chiqqan
  // parol almashtirilganda eski telefonlar ishlab qolmasin); tekshiruvchi bo'lmaganlarniki (bo'lmasligi kerak) — doim.
  const rotated = plan.staff
    .filter((s) => s.storeReviewer && previousHash.has(s.id) && previousHash.get(s.id) !== reviewerHash)
    .map((s) => s.id);
  await tx.schoolStaffSession.updateMany({
    where: { schoolId, revokedAt: null, OR: [{ staff: { storeReviewer: false } }, { staffId: { in: rotated } }] },
    data: { revokedAt: now },
  });
  // Ko'p kirishdan to'planib qolgan o'lik sessiyalar (yopilgan yoki muddati o'tgan, 7 kundan eski) — o'chiriladi.
  const stale = new Date(now.getTime() - STALE_SESSION_MS);
  await tx.schoolStaffSession.deleteMany({
    where: { schoolId, OR: [{ revokedAt: { lt: stale } }, { expiresAt: { lt: stale } }] },
  });
}

async function resetShift(tx: Tx, plan: DemoSchoolPlan): Promise<void> {
  const { id, ...shift } = plan.shift;
  await tx.schoolShift.deleteMany({ where: { schoolId: plan.school.id, id: { not: id } } });
  const data = { ...shift, sortOrder: 0 };
  await tx.schoolShift.upsert({ where: { id }, create: { id, schoolId: plan.school.id, ...data }, update: data });
}

async function insertContent(tx: Tx, plan: DemoSchoolPlan): Promise<void> {
  const schoolId = plan.school.id;
  await tx.schoolClass.createMany({ data: plan.classes.map((c) => ({ ...c, schoolId, shiftId: plan.shift.id })) });
  await tx.schoolTeachingAssignment.createMany({ data: plan.assignments.map((a) => ({ ...a, schoolId })) });
  // Panel «forma ro'yxati» (eski `SchoolStaffClass`): rahbarlik va dars yuklamasi sinflari.
  const staffClasses = new Set([
    ...plan.classes.map((c) => `${c.homeroomStaffId}|${c.id}`),
    ...plan.assignments.map((a) => `${a.staffId}|${a.classId}`),
  ]);
  await tx.schoolStaffClass.createMany({
    data: [...staffClasses].map((key) => {
      const [staffId, classId] = key.split('|') as [string, string];
      return { staffId, classId };
    }),
  });
  await tx.schoolTimetableLesson.createMany({
    data: plan.lessons.map(({ subjectKey: _subjectKey, ...l }) => ({ ...l, schoolId, teacherPinned: true })),
  });
  await tx.schoolStudent.createMany({ data: plan.students.map((s) => ({ ...s, schoolId })) });
  await tx.schoolGuardian.createMany({ data: plan.guardians.map((g) => ({ ...g, schoolId })) });
  await tx.schoolStudentGuardian.createMany({ data: plan.studentGuardians });
  await tx.schoolLearningAssignment.createMany({
    data: plan.homework.map(({ subjectKey: _subjectKey, ...h }) => ({ ...h, schoolId })),
  });
  await tx.schoolHomeworkSubmission.createMany({ data: plan.submissions });
}
