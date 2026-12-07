// Growth Learning — maktab tomoni (panel `learningService`). Faollik faqat
// SINF darajasida (shaxsiy reyting yo'q): ota-ona maktabga bog'lagan
// bolalarning Daily Learning natijalaridan (bog'lash — ota-ona roziligi).
// Sinf rahbari — faqat o'z sinfi (ko'rish va topshiriq berish).

import { Injectable } from '@nestjs/common';
import { LearningSubject } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../../common/database/prisma.service';
import { addDays, isoWeekday, tashkentDay, tashkentDayStart } from '../../common/time/tashkent';
import { allowedClassIds, assertCan, assertClassInScope, isSchoolWide, SchoolActor } from '../auth/school-actor';
import { roleHas, SCHOOL_ROLES, SchoolPermission } from '../auth/permissions';
import { scopeOf, staffScopeSelect } from '../auth/staff-scope';
import { compareClasses, matchesSearch } from '../common/list-query';
import { SchoolAuditService } from '../common/school-audit.service';
import { forbidden, invalid, notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import { buildCells, cellKey, LEARNING_MIN_COHORT, LearningCell, mondayOf, totalsOf } from './learning-cells';
import { loadCatalog, PANEL_SUBJECT } from './school-learning-catalog';
import { AssignmentInput, assignmentInputSchema, assignmentTransferSchema, isWrittenInput, WRITTEN_KIND, WRITTEN_MATERIAL_ID } from './school-learning.schemas';
import { LESSON_KIND, parseSchoolMaterialId, schoolMaterialId } from './school-materials';
import { SchoolMaterialsService } from './school-materials.service';
import { canManageAssignment } from './assignment-access';
import { LIVE_ASSIGNMENT } from './assignment-visibility';
import { TeacherAssignmentsService } from './teacher-assignments.service';

/** Faollik grafigi — oxirgi shuncha hafta (panel: "oxirgi 6 hafta"). */
const ACTIVITY_WEEKS = 6;
const percent = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);
/** Kunga teng yoki undan keyingi birinchi dushanba. */
const mondayOnOrAfter = (day: string) => (isoWeekday(day) === 1 ? day : addDays(mondayOf(day), 7));


const materialFilterSchema = z.object({
  kind: z.enum(['AUDIOBOOK', 'VIDEO', 'TEST', 'LESSON']).optional(),
  subject: z.string().max(20).optional(),
  grade: z.coerce.number().int().min(1).max(11).optional(),
  search: z.string().trim().max(80).optional(),
});

/** Foizlarni yaxlitlash (eng katta qoldiq usuli) — jami aniq 100. */
function toPercents(weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total === 0) return weights.map(() => 0);
  const raw = weights.map((w) => (w / total) * 100);
  const floors = raw.map(Math.floor);
  const order = raw.map((v, i) => ({ i, rest: v - Math.floor(v) })).sort((a, b) => b.rest - a.rest);
  const bump = new Set(order.slice(0, 100 - floors.reduce((a, b) => a + b, 0)).map((o) => o.i));
  return floors.map((f, i) => (bump.has(i) ? f + 1 : f));
}

@Injectable()
export class SchoolLearningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SchoolAuditService,
    private readonly schoolMaterials: SchoolMaterialsService,
    private readonly teacherAssignments: TeacherAssignmentsService,
  ) {}

  /**
   * Sinflar bo'yicha haftalik faollik: oxirgi 6 YAKUNLANGAN hafta va oxirgisining
   * sinflar jadvali. Natijalar (topshiriq, ball, DON) — faqat ≥5 faol bolali
   * kataklardan (learning-cells). Davom etayotgan hafta — faqat faollar soni:
   * jonli katak har yangi urinishda o'zgarib, ikki o'qish farqi bolaning natijasini ochardi.
   */
  async activity(actor: SchoolActor, query: unknown) {
    assertCan(actor, 'learning.view');
    const { classId } = parseOrThrow(z.object({ classId: z.string().min(1).optional() }), query ?? {});
    if (classId) assertClassInScope(actor, 'learning.view', classId);
    const classes = (await this.scopedClasses(actor, 'learning.view')).filter((c) => !classId || c.id === classId);
    const ids = classes.map((c) => c.id);
    const students = await this.prisma.schoolStudent.findMany({
      where: { schoolId: actor.schoolId, archived: false, classId: { in: ids } },
      select: { classId: true },
    });
    const currentWeek = mondayOf(tashkentDay());
    const latestWeek = addDays(currentWeek, -7);
    const from = addDays(latestWeek, -7 * (ACTIVITY_WEEKS - 1));
    const cells = await this.loadCells(ids, from);
    const cellOf = (cls: string, week: string) => cells.get(cellKey(cls, week));
    const sizes = new Map<string, number>();
    for (const s of students) if (s.classId) sizes.set(s.classId, (sizes.get(s.classId) ?? 0) + 1);
    const prevWeek = addDays(latestWeek, -7);
    return {
      latestWeek,
      weeks: Array.from({ length: ACTIVITY_WEEKS }, (_, i) => addDays(from, 7 * i)).map((week) => ({
        weekStart: week,
        ...totalsOf(ids.map((id) => cellOf(id, week))),
      })),
      classes: classes.map((c) => {
        const totals = totalsOf([cellOf(c.id, latestWeek)]);
        const size = sizes.get(c.id) ?? 0;
        return {
          classId: c.id,
          className: c.name,
          grade: c.grade,
          size,
          ...totals,
          // Snapshot faollar (o'sha haftada boshqa sinfdan kelgan ham) — 100% dan oshmaydi.
          activeRate: Math.min(100, percent(totals.activeStudents, size)),
          activeDelta: totals.activeStudents - (cellOf(c.id, prevWeek)?.active.size ?? 0),
        };
      }),
      current: { weekStart: currentWeek, activeStudents: ids.reduce((n, id) => n + (cellOf(id, currentWeek)?.active.size ?? 0), 0) },
    };
  }

  /** Qiziqishlar: bolalar Daily Learning profilida tanlagan fanlar ulushi (sinf darajasi bo'yicha). */
  async interests(actor: SchoolActor) {
    assertCan(actor, 'learning.view');
    const classes = await this.scopedClasses(actor, 'learning.view');
    const students = await this.prisma.schoolStudent.findMany({
      where: { schoolId: actor.schoolId, archived: false, classId: { in: classes.map((c) => c.id) }, childId: { not: null } },
      select: { classId: true, child: { select: { learningProfile: { select: { subjects: true } } } } },
    });
    const gradeOf = new Map(classes.map((c) => [c.id, c.grade]));
    const byGrade = new Map<number, { children: number; subjects: Map<string, number> }>();
    for (const s of students) {
      const grade = s.classId ? gradeOf.get(s.classId) : undefined;
      const subjects = s.child?.learningProfile?.subjects ?? [];
      if (grade === undefined || subjects.length === 0) continue;
      const entry = byGrade.get(grade) ?? { children: 0, subjects: new Map<string, number>() };
      entry.children += 1;
      for (const subject of subjects) {
        const key = PANEL_SUBJECT[subject as LearningSubject];
        entry.subjects.set(key, (entry.subjects.get(key) ?? 0) + 1);
      }
      byGrade.set(grade, entry);
    }
    // 5 nafardan kam bolali daraja ko'rsatilmaydi — ulushlardan bolaning tanlovi tiklanmasin.
    return [...byGrade.entries()]
      .filter(([, e]) => e.children >= LEARNING_MIN_COHORT)
      .sort(([a], [b]) => a - b)
      .map(([grade, e]) => {
        const entries = [...e.subjects.entries()];
        const shares = toPercents(entries.map(([, n]) => n));
        return {
          grade,
          shares: entries.map(([subject], i) => ({ subject, percent: shares[i] ?? 0 })).sort((a, b) => b.percent - a.percent),
        };
      });
  }

  async materials(actor: SchoolActor, query: unknown) {
    assertCan(actor, 'learning.view');
    const f = parseOrThrow(materialFilterSchema, query ?? {});
    const [catalog, own, assignments] = await Promise.all([
      loadCatalog(this.prisma),
      this.schoolMaterials.list(actor),
      this.prisma.schoolLearningAssignment.findMany({ where: { ...LIVE_ASSIGNMENT, schoolId: actor.schoolId }, select: { materialId: true, classIds: true } }),
    ]);
    const allowed = allowedClassIds(actor, 'learning.view');
    // Maktabning o'z materiallari birinchi (yangilari tepada), keyin Parvoz katalogi.
    return [...own, ...catalog]
      .filter(
        (m) =>
          (!f.kind || m.kind === f.kind) &&
          (!f.subject || m.subject === f.subject) &&
          (!f.grade || m.grades.includes(f.grade)) &&
          (!f.search || matchesSearch(m.title, f.search)),
      )
      .map((m) => ({
        ...m,
        assignedClasses: new Set(
          assignments.filter((a) => a.materialId === m.id).flatMap((a) => a.classIds.filter((id) => !allowed || allowed.includes(id))),
        ).size,
      }));
  }

  async assignments(actor: SchoolActor) {
    assertCan(actor, 'learning.view');
    const allowed = allowedClassIds(actor, 'learning.view');
    const [rows, catalog, own, classes, staff] = await Promise.all([
      this.prisma.schoolLearningAssignment.findMany({
        where: { ...LIVE_ASSIGNMENT, schoolId: actor.schoolId, ...(allowed && { classIds: { hasSome: allowed } }) },
        orderBy: { dueDate: 'asc' },
        include: { _count: { select: { reads: true } } },
      }),
      loadCatalog(this.prisma),
      this.prisma.schoolLearningMaterial.findMany({ where: { schoolId: actor.schoolId }, select: { id: true, subject: true } }),
      this.prisma.schoolClass.findMany({ where: { schoolId: actor.schoolId }, select: { id: true, name: true, grade: true, letter: true } }),
      this.prisma.schoolStaff.findMany({ where: { schoolId: actor.schoolId }, select: { id: true, fullName: true } }),
    ]);
    const material = new Map(catalog.map((m) => [m.id, m]));
    const ownSubject = new Map(own.map((m) => [schoolMaterialId(m.id), m.subject]));
    const classById = new Map(classes.map((c) => [c.id, c]));
    const staffName = new Map(staff.map((s) => [s.id, s.fullName]));
    const today = tashkentDay();
    return rows.map((a) => {
      const m = material.get(a.materialId);
      const written = a.materialKind === WRITTEN_KIND;
      const lesson = a.materialKind === LESSON_KIND;
      return {
        id: a.id,
        materialId: a.materialId,
        classIds: a.classIds,
        dueDate: a.dueDate,
        note: a.note,
        createdAt: a.createdAt.toISOString(),
        byStaffId: a.byStaffId,
        title: a.title,
        estimatedMinutes: a.estimatedMinutes,
        materialTitle: written || lesson ? (a.title ?? '—') : (m?.title ?? '—'),
        materialKind: written ? WRITTEN_KIND : lesson ? LESSON_KIND : (m?.kind ?? null),
        subject: lesson ? (ownSubject.get(a.materialId) ?? null) : (m?.subject ?? null),
        /** Maktab materiali: "O'qidim" belgilagan o'quvchilar soni (boshqalarda `null`). */
        readCount: lesson ? a._count.reads : null,
        classNames: a.classIds
          .filter((id) => !allowed || allowed.includes(id))
          .flatMap((id) => (classById.get(id) ? [classById.get(id)!] : []))
          .sort(compareClasses)
          .map((c) => c.name),
        byName: staffName.get(a.byStaffId) ?? '—',
        overdue: a.dueDate < today,
        /** O'chirish va tekshirish — muallif yoki direktor / admin (TZ P03). */
        canDelete: canManageAssignment(actor, a),
        canReview: canManageAssignment(actor, a),
      };
    });
  }

  /** Bosh sahifa: oxirgi yakunlangan hafta faolligi va 7 kun ichidagi topshiriqlar. */
  async summary(actor: SchoolActor) {
    const act = await this.activity(actor, {});
    const latest = act.weeks.at(-1) ?? totalsOf([]);
    const allowed = allowedClassIds(actor, 'learning.view');
    const today = tashkentDay();
    const dueThisWeek = await this.prisma.schoolLearningAssignment.count({
      where: { ...LIVE_ASSIGNMENT, schoolId: actor.schoolId, dueDate: { gte: today, lte: addDays(today, 7) }, ...(allowed && { classIds: { hasSome: allowed } }) },
    });
    return {
      weekStart: act.latestWeek,
      activeStudents: latest.activeStudents,
      totalStudents: act.classes.reduce((n, c) => n + c.size, 0),
      completedTasks: latest.completedTasks,
      avgScore: latest.avgScore,
      suppressed: latest.suppressed,
      dueThisWeek,
    };
  }

  /**
   * Oylik hisobot: haftalik o'rtacha faollar, yakunlangan testlar, o'rtacha natija, topshiriqlar.
   * Hafta — dushanbasi shu oyga tushgan, YAKUNLANGAN butun hafta: natijalar faollik
   * grafigidagi kataklar bilan bir xil bo'linishda (ayirib kichik guruh tiklanmaydi).
   */
  async monthSummary(actor: SchoolActor, first: string, last: string) {
    const currentWeek = mondayOf(tashkentDay());
    const weeks: string[] = [];
    for (let week = mondayOnOrAfter(first); week <= last && week < currentWeek; week = addDays(week, 7)) weeks.push(week);
    const [classes, assignments] = await Promise.all([
      this.prisma.schoolClass.findMany({ where: { schoolId: actor.schoolId }, select: { id: true } }),
      this.prisma.schoolLearningAssignment.count({
        where: { ...LIVE_ASSIGNMENT, schoolId: actor.schoolId, createdAt: { gte: tashkentDayStart(first), lt: tashkentDayStart(addDays(last, 1)) } },
      }),
    ]);
    const ids = classes.map((c) => c.id);
    const cells = weeks.length ? [...(await this.loadCells(ids, weeks[0], addDays(weeks[weeks.length - 1], 6))).values()] : [];
    const totals = totalsOf(cells);
    return {
      /** Hisobga olingan yakunlangan haftalar (0 — oyning birinchi haftasi hali tugamagan). */
      weeks: weeks.length,
      avgActiveStudents: weeks.length ? Math.round(totals.activeStudents / weeks.length) : 0,
      completedTasks: totals.completedTasks,
      avgScore: totals.avgScore,
      suppressed: totals.suppressed,
      assignments,
    };
  }

  async classOptions(actor: SchoolActor) {
    assertCan(actor, 'learning.view');
    return (await this.scopedClasses(actor, 'learning.view')).map((c) => ({ id: c.id, name: c.name, grade: c.grade }));
  }

  async createAssignment(actor: SchoolActor, input: unknown) {
    assertCan(actor, 'learning.assign');
    const data = parseOrThrow(assignmentInputSchema, input);
    for (const classId of data.classIds) assertClassInScope(actor, 'learning.assign', classId);
    const dueDate = await this.teacherAssignments.prepare(actor, { classIds: data.classIds, subjectKey: data.subjectKey, dueDate: data.dueDate, written: isWrittenInput(data) });
    const material = await this.resolveMaterial(actor, data);
    const classIds = [...new Set(data.classIds)];
    const classes = await this.prisma.schoolClass.findMany({ where: { schoolId: actor.schoolId, id: { in: classIds } }, select: { id: true, name: true, grade: true, letter: true } });
    if (classes.length !== classIds.length) throw invalid('classIds: errors.form.required');
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.schoolLearningAssignment.create({
        data: {
          schoolId: actor.schoolId,
          materialKind: material.kind,
          materialId: material.id,
          title: material.kind === WRITTEN_KIND || material.kind === LESSON_KIND ? material.title : null,
          estimatedMinutes: data.estimatedMinutes ?? material.estimatedMinutes ?? null,
          classIds,
          dueDate,
          note: data.note,
          byStaffId: actor.staffId,
          subjectKey: data.subjectKey ?? null,
        },
      });
      const names = [...classes].sort(compareClasses).map((c) => c.name).join(', ');
      await this.audit.write(
        actor,
        {
          module: 'LEARNING',
          action: 'learning.assign',
          summary: `"${material.title}" tayinlandi: ${names}`,
          entityId: created.id,
          after: { materialId: created.materialId, classIds, dueDate },
          params: { title: material.title, classes: names },
        },
        tx,
      );
      return {
        id: created.id,
        materialId: created.materialId,
        materialKind: created.materialKind,
        title: created.title,
        estimatedMinutes: created.estimatedMinutes,
        classIds,
        dueDate: created.dueDate,
        note: created.note,
        subjectKey: created.subjectKey,
        createdAt: created.createdAt.toISOString(),
        byStaffId: actor.staffId,
      };
    });
  }

  /** Yozma vazifa (sarlavha xodimdan), maktab materiali (shu maktabniki, arxivsiz) yoki katalog materiali. */
  private async resolveMaterial(
    actor: SchoolActor,
    data: AssignmentInput,
  ): Promise<{ kind: string; id: string; title: string; estimatedMinutes?: number }> {
    if (isWrittenInput(data)) return { kind: WRITTEN_KIND, id: WRITTEN_MATERIAL_ID, title: data.title ?? '' };
    if (data.materialId && parseSchoolMaterialId(data.materialId)) {
      const own = await this.schoolMaterials.resolve(actor.schoolId, data.materialId);
      if (!own) throw invalid('materialId: errors.form.required');
      return { kind: LESSON_KIND, id: schoolMaterialId(own.id), title: own.title, estimatedMinutes: own.estimatedMinutes };
    }
    const material = (await loadCatalog(this.prisma)).find((m) => m.id === data.materialId);
    if (!material) throw invalid('materialId: errors.form.required');
    return material;
  }

  /**
   * Yumshoq o'chirish (TZ P03): muallif yoki direktor / admin. Topshiriq hamma joyda yashirinadi; bolalar ishlari va rasmlari
   * `AssignmentPurgeService` ularni 30 kundan keyin o'chirguncha saqlanadi (xato bilan o'chirilsa — tiklash mumkin).
   */
  async deleteAssignment(actor: SchoolActor, id: string): Promise<void> {
    assertCan(actor, 'learning.assign');
    const assignment = await this.prisma.schoolLearningAssignment.findFirst({ where: { ...LIVE_ASSIGNMENT, id, schoolId: actor.schoolId } });
    if (!assignment) throw notFound(id);
    if (!canManageAssignment(actor, assignment)) throw forbidden(id);
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.schoolLearningAssignment.updateMany({
        where: { ...LIVE_ASSIGNMENT, id },
        data: { deletedAt: new Date(), deletedById: actor.staffId },
      });
      if (res.count !== 1) throw notFound(id);
      await this.audit.write(actor, { module: 'LEARNING', action: 'learning.unassign', summary: 'Topshiriq o\'chirildi', entityId: id, before: assignment, params: {} }, tx);
    });
  }

  /**
   * Ketayotgan xodimning o'chirilmagan topshiriqlarini boshqa o'qituvchiga o'tkazish (TZ P03) — butun maktab
   * doirasidagi `learning.assign` egalari (DIRECTOR, ADMIN). P14 dagi `teaching.manage` kelgach, shu ruxsatga o'tadi.
   * Faqat yangi egasi o'qitadigan sinflardagi topshiriqlar o'tadi (aks holda u ularni tekshira olmaydi) —
   * qolganlari eski egasida qoladi va `skipped` da sanaladi.
   */
  async transferAssignments(actor: SchoolActor, input: unknown): Promise<{ moved: number; skipped: number }> {
    assertCan(actor, 'learning.assign');
    if (!isSchoolWide(actor)) throw forbidden('learning.transfer');
    const { fromStaffId, toStaffId } = parseOrThrow(assignmentTransferSchema, input);
    const [from, to] = await Promise.all([
      this.prisma.schoolStaff.findFirst({ where: { id: fromStaffId, schoolId: actor.schoolId }, select: { id: true, fullName: true } }),
      this.prisma.schoolStaff.findFirst({
        where: { id: toStaffId, schoolId: actor.schoolId },
        select: { id: true, fullName: true, role: true, active: true, ...staffScopeSelect() },
      }),
    ]);
    if (!from) throw notFound(fromStaffId);
    if (!to) throw notFound(toStaffId);
    if (!to.active || !roleHas(to.role, 'learning.assign')) throw invalid('toStaffId: errors.form.transferTarget');
    // Yangi egasining doirasi — dars yuklamasi va rahbarlik sinflari (tekshira oladigan sinflar).
    const toScope = scopeOf(to);
    const scope = SCHOOL_ROLES[to.role].scope === 'SCHOOL' ? null : new Set([...toScope.teachingClassIds, ...toScope.homeroomClassIds]);
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.schoolLearningAssignment.findMany({
        where: { ...LIVE_ASSIGNMENT, schoolId: actor.schoolId, byStaffId: from.id },
        select: { id: true, classIds: true },
      });
      const movable = rows.filter((r) => !scope || r.classIds.every((id) => scope.has(id))).map((r) => r.id);
      if (movable.length > 0) {
        await tx.schoolLearningAssignment.updateMany({ where: { id: { in: movable } }, data: { byStaffId: to.id } });
        await this.audit.write(
          actor,
          {
            module: 'LEARNING',
            action: 'learning.transfer',
            summary: `${movable.length} ta topshiriq: ${from.fullName} → ${to.fullName}`,
            entityId: from.id,
            params: { count: movable.length, from: from.fullName, to: to.fullName },
          },
          tx,
        );
      }
      return { moved: movable.length, skipped: rows.length - movable.length };
    });
  }

  /** (urinish paytidagi sinf, hafta) kataklari — barcha hisobotlarda bir xil bo'linish (learning-cells). */
  private async loadCells(classIds: readonly string[], from: string, to?: string): Promise<Map<string, LearningCell>> {
    if (classIds.length === 0) return new Map();
    const attempts = await this.prisma.learningAttempt.findMany({
      where: { schoolClassId: { in: [...classIds] }, status: 'COMPLETED', day: { gte: from, ...(to && { lte: to }) } },
      select: { childId: true, schoolClassId: true, day: true, correct: true, total: true, donEarned: true },
    });
    return buildCells(attempts);
  }

  private scopedClasses(actor: SchoolActor, permission: SchoolPermission) {
    const allowed = allowedClassIds(actor, permission);
    return this.prisma.schoolClass
      .findMany({ where: { schoolId: actor.schoolId, ...(allowed && { id: { in: allowed } }) }, select: { id: true, name: true, grade: true, letter: true } })
      .then((rows) => rows.sort(compareClasses));
  }
}
