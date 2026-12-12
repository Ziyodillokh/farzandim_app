// Maktabning o'z fanlari (lug'atda yo'q: «Arab tili», «Robototexnika»): panelda dars yuklamasi va dars jadvali fan
// ro'yxatining pastiga qo'shiladi. Dars yuklamasida `subject = OTHER` + `customSubjectId`; dars jadvalida — nomi matn
// sifatida saqlanadi (fan o'chirilsa ham jadval o'zgarmaydi). Ko'rish va qo'shish — `teaching.manage` yoki
// `timetable.manage`; o'chirish — faqat `teaching.manage` va faqat hech bir yuklamada ishlatilmagan fan.

import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { assertCan, assertCanAny, SchoolActor } from '../auth/school-actor';
import { compareUz } from '../common/list-query';
import { SchoolAuditService } from '../common/school-audit.service';
import { invalid, notFound } from '../common/school-errors';
import { builtinSubjectOf, subjectNameKey } from '../common/school-subjects';
import { parseOrThrow } from '../common/school-zod';
import { customSubjectCreateSchema, customSubjectMsg, MAX_CUSTOM_SUBJECTS } from './custom-subjects.schemas';

export interface CustomSubjectView {
  id: string;
  name: string;
  /** Biror (istalgan holatdagi) dars yuklamasida ishlatilgan — o'chirib bo'lmaydi. */
  inUse: boolean;
}

const VIEW_PERMISSIONS = ['teaching.manage', 'timetable.manage'] as const;

const viewSelect = {
  id: true,
  name: true,
  _count: { select: { teachingAssignments: true } },
} satisfies Prisma.SchoolCustomSubjectSelect;

type ViewRow = Prisma.SchoolCustomSubjectGetPayload<{ select: typeof viewSelect }>;

const toView = (row: ViewRow): CustomSubjectView => ({ id: row.id, name: row.name, inUse: row._count.teachingAssignments > 0 });

/** 409: nom lug'atdagi fanga teng — panel o'sha fanni tanlaydi. */
export const subjectBuiltin = (subject: string) =>
  new ConflictException({ code: 'SUBJECT_BUILTIN', message: 'Subject already in catalogue', subject });

/** 409: fan dars yuklamasida ishlatilgan — o'chirilmaydi. */
export const subjectInUse = () => new ConflictException({ code: 'SUBJECT_IN_USE', message: 'Subject is used in teaching assignments' });

const isPrismaError = (err: unknown, code: string) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;

@Injectable()
export class CustomSubjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SchoolAuditService,
  ) {}

  /** Maktab fanlari — nomi bo'yicha. */
  async list(actor: SchoolActor): Promise<CustomSubjectView[]> {
    assertCanAny(actor, VIEW_PERMISSIONS);
    const rows = await this.prisma.schoolCustomSubject.findMany({ where: { schoolId: actor.schoolId }, select: viewSelect });
    return rows.map(toView).sort((a, b) => compareUz(a.name, b.name));
  }

  /** Yangi fan. Shu nomli fan bo'lsa — o'sha qaytadi (takror yaratilmaydi); lug'atdagi fan nomi — 409 `SUBJECT_BUILTIN`. */
  async create(actor: SchoolActor, input: unknown): Promise<CustomSubjectView> {
    assertCanAny(actor, VIEW_PERMISSIONS);
    const { name } = parseOrThrow(customSubjectCreateSchema, input ?? {});
    const builtin = builtinSubjectOf(name);
    if (builtin) throw subjectBuiltin(builtin);
    const nameKey = subjectNameKey(name);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const existing = await this.findByKey(tx, actor.schoolId, nameKey);
        if (existing) return toView(existing);
        const count = await tx.schoolCustomSubject.count({ where: { schoolId: actor.schoolId } });
        if (count >= MAX_CUSTOM_SUBJECTS) throw invalid(`name: ${customSubjectMsg.limit}`);
        const created = await tx.schoolCustomSubject.create({
          data: { schoolId: actor.schoolId, name, nameKey, createdById: actor.staffId },
          select: viewSelect,
        });
        await this.audit.write(
          actor,
          { module: 'STAFF', action: 'subject.create', summary: `Maktab fani qo'shildi: ${name}`, entityId: created.id, params: { name } },
          tx,
        );
        return toView(created);
      });
    } catch (err) {
      // Bir vaqtda ikki xodim bir xil fanni qo'shdi — unikal indeks ikkinchisini to'xtatadi, mavjudi qaytadi.
      if (!isPrismaError(err, 'P2002')) throw err;
      const existing = await this.findByKey(this.prisma, actor.schoolId, nameKey);
      if (!existing) throw err;
      return toView(existing);
    }
  }

  /** Fanni o'chirish: faqat hech bir yuklamada ishlatilmagan bo'lsa (dars jadvalidagi nomlar o'zgarmaydi). */
  async remove(actor: SchoolActor, id: string): Promise<void> {
    assertCan(actor, 'teaching.manage');
    try {
      await this.prisma.$transaction(async (tx) => {
        const row = await tx.schoolCustomSubject.findFirst({ where: { id, schoolId: actor.schoolId }, select: viewSelect });
        if (!row) throw notFound(id);
        if (row._count.teachingAssignments > 0) throw subjectInUse();
        await tx.schoolCustomSubject.delete({ where: { id } });
        await this.audit.write(
          actor,
          { module: 'STAFF', action: 'subject.delete', summary: `Maktab fani o'chirildi: ${row.name}`, entityId: id, params: { name: row.name } },
          tx,
        );
      });
    } catch (err) {
      // Tekshiruvdan keyin parallel yuklama berildi — FK (`Restrict`) o'chirishni to'xtatadi.
      if (isPrismaError(err, 'P2003')) throw subjectInUse();
      throw err;
    }
  }

  private findByKey(db: Prisma.TransactionClient | PrismaService, schoolId: string, nameKey: string) {
    return db.schoolCustomSubject.findUnique({ where: { schoolId_nameKey: { schoolId, nameKey } }, select: viewSelect });
  }
}
