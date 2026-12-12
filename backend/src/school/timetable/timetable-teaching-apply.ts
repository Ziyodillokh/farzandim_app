// Dars jadvalidan dars yuklamasi — baza qismi (`timetable-teaching-sync.ts` rejasini qo'llaydi). Faqat haftalik saqlash
// tranzaksiyasi ichida, `teaching.manage` egasi uchun va maktab yuklama qulfi (`lockSchoolTeaching`) olingandan keyin.
// Maktabda hali yo'q fan nomi (eski erkin matn) o'qituvchisi bilan tanlansa — avval maktab fani qo'shiladi.

import { Prisma, SchoolClass } from '@prisma/client';
import { SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { invalid } from '../common/school-errors';
import { msg } from '../common/school-zod';
import { customSubjectMsg, MAX_CUSTOM_SUBJECT, MAX_CUSTOM_SUBJECTS, MIN_CUSTOM_SUBJECT } from '../teaching/custom-subjects.schemas';
import { endingDate, isCancelled, openTeachingWhere, teachingAuditView, teachingInclude } from '../teaching/teaching-rules';
import { describeTeachingRow, teachingAuditParams } from '../teaching/teaching.service';
import { mirrorTeachingClasses } from '../staff/teaching-sync';
import { lessonSubjectTarget, planTeachingSync, SubjectTarget } from './timetable-teaching-sync';

type Tx = Prisma.TransactionClient;

export interface TeachingSyncResult {
  created: number;
  ended: number;
}

export const NO_TEACHING_SYNC: TeachingSyncResult = { created: 0, ended: 0 };

/** Saqlangan dars: fan matni va shu so'rovda aniq tanlangan o'qituvchi (`null` — tanlanmagan). */
export interface ExplicitLesson {
  subject: string;
  teacherStaffId: string | null;
}

const SUFFIX = ' (dars jadvalidan)';

/**
 * O'qituvchisi aniq tanlangan, lekin maktabda yo'q fan nomlari uchun maktab fanlarini qo'shadi (takrorlar `skipDuplicates`
 * bilan — parallel saqlash tranzaksiyani buzmaydi) va har dars uchun yuklama fanini qaytaradi (`null` — yuklamasiz).
 */
async function resolveTargets(tx: Tx, audit: SchoolAuditService, actor: SchoolActor, lessons: readonly ExplicitLesson[]) {
  const load = () => tx.schoolCustomSubject.findMany({ where: { schoolId: actor.schoolId }, select: { id: true, name: true, nameKey: true } });
  let customs = await load();
  const missing = new Map<string, { name: string; index: number }>();
  lessons.forEach((lesson, index) => {
    const result = lessonSubjectTarget(lesson.subject, customs);
    if (result.kind !== 'newCustom' || lesson.teacherStaffId === null || missing.has(result.nameKey)) return;
    if (result.name.length < MIN_CUSTOM_SUBJECT) throw invalid(`lessons.${index}.subject: ${msg.tooShort}`);
    if (result.name.length > MAX_CUSTOM_SUBJECT) throw invalid(`lessons.${index}.subject: ${msg.tooLong}`);
    missing.set(result.nameKey, { name: result.name, index });
  });
  if (missing.size > 0) {
    const entries = [...missing.values()];
    const room = Math.max(MAX_CUSTOM_SUBJECTS - customs.length, 0);
    if (entries.length > room) throw invalid(`lessons.${entries[room].index}.subject: ${customSubjectMsg.limit}`);
    const known = new Set(customs.map((c) => c.id));
    await tx.schoolCustomSubject.createMany({
      data: [...missing].map(([nameKey, { name }]) => ({ schoolId: actor.schoolId, name, nameKey, createdById: actor.staffId })),
      skipDuplicates: true,
    });
    customs = await load();
    for (const created of customs.filter((c) => !known.has(c.id) && missing.has(c.nameKey))) {
      await audit.write(
        actor,
        { module: 'STAFF', action: 'subject.create', summary: `Maktab fani qo'shildi: ${created.name}${SUFFIX}`, entityId: created.id, params: { name: created.name } },
        tx,
      );
    }
  }
  return lessons.map((lesson): SubjectTarget | null => {
    const result = lessonSubjectTarget(lesson.subject, customs);
    return result.kind === 'target' ? result.target : null;
  });
}

/** Sinf yuklamasini jadvalga moslash: yetishmaganini qo'shish, jadval to'liq almashtirganini tugatish (audit bilan). */
export async function syncTeachingFromTimetable(
  tx: Tx,
  audit: SchoolAuditService,
  actor: SchoolActor,
  cls: Pick<SchoolClass, 'id'>,
  lessons: readonly ExplicitLesson[],
  today: string,
): Promise<TeachingSyncResult> {
  if (!lessons.some((l) => l.teacherStaffId !== null)) return NO_TEACHING_SYNC;
  const targets = await resolveTargets(tx, audit, actor, lessons);
  const open = (
    await tx.schoolTeachingAssignment.findMany({ where: { schoolId: actor.schoolId, classId: cls.id, ...openTeachingWhere(today) }, include: teachingInclude })
  ).filter((row) => !isCancelled(row));
  const plan = planTeachingSync({ lessons: lessons.map((l, i) => ({ teacherStaffId: l.teacherStaffId, target: targets[i] })), open, today });
  const affected = new Set<string>();

  for (const item of plan.create) {
    const row = await tx.schoolTeachingAssignment.create({
      data: { schoolId: actor.schoolId, classId: cls.id, ...item, groupName: null, startsOn: today, createdById: actor.staffId },
      include: teachingInclude,
    });
    affected.add(row.staffId);
    await audit.write(
      actor,
      {
        module: 'STAFF',
        action: 'teaching.assign',
        summary: `Dars yuklamasi berildi: ${describeTeachingRow(row)}${SUFFIX}`,
        entityId: row.id,
        after: teachingAuditView(row),
        params: teachingAuditParams(row),
      },
      tx,
    );
  }

  for (const before of open.filter((row) => plan.end.includes(row.id))) {
    const endsOn = endingDate(before, today);
    const row = await tx.schoolTeachingAssignment.update({ where: { id: before.id }, data: { endsOn }, include: teachingInclude });
    affected.add(row.staffId);
    await audit.write(
      actor,
      {
        module: 'STAFF',
        action: 'teaching.end',
        summary: `Dars yuklamasi tugatildi (${endsOn}): ${describeTeachingRow(row)}${SUFFIX}`,
        entityId: row.id,
        before: teachingAuditView(before),
        after: teachingAuditView(row),
        params: { ...teachingAuditParams(row), ...(endsOn ? { endsOn } : {}) },
      },
      tx,
    );
  }

  for (const staffId of affected) await mirrorTeachingClasses(tx, staffId, today);
  return { created: plan.create.length, ended: plan.end.length };
}
