// Karta QR'i va maktabning ochiq sahifasi (panel Sozlamalar → «Karta QR kodi»).

import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';
import { assertCan, SchoolActor } from '../auth/school-actor';
import { SchoolAuditService } from '../common/school-audit.service';
import { notFound } from '../common/school-errors';
import { parseOrThrow } from '../common/school-zod';
import {
  normalizePublicId,
  publicPageSchema,
  publicPageUrl,
  randomPublicId,
  readPublicPage,
  toPublicSchoolView,
} from './public-page';

/** Unikal to'qnashuv ehtimoli juda kichik (31^8), lekin bo'lsa — qayta urinamiz. */
const ID_ATTEMPTS = 5;

@Injectable()
export class PublicPageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: SchoolAuditService,
  ) {}

  /** Panel uchun: identifikator birinchi ochilganda yaratiladi va boshqa o'zgarmaydi (QR kartaga bosiladi). */
  async get(actor: SchoolActor) {
    assertCan(actor, 'settings.manage');
    const school = await this.prisma.school.findUniqueOrThrow({
      where: { id: actor.schoolId },
      select: { publicId: true, publicPage: true },
    });
    const publicId = school.publicId ?? (await this.assignId(actor.schoolId));
    return this.view(publicId, school.publicPage);
  }

  async update(actor: SchoolActor, input: unknown) {
    assertCan(actor, 'settings.manage');
    const page = parseOrThrow(publicPageSchema, input);
    const publicId = await this.ensureId(actor.schoolId);
    await this.prisma.$transaction(async (tx) => {
      await tx.school.update({
        where: { id: actor.schoolId },
        data: { publicPage: page as Prisma.InputJsonValue },
      });
      await this.audit.write(
        actor,
        {
          module: 'SETTINGS',
          action: 'school.publicPage',
          summary: 'Maktabning ochiq sahifasi (karta QR) yangilandi',
          entityId: actor.schoolId,
          params: {},
        },
        tx,
      );
    });
    return this.view(publicId, page);
  }

  /** Sessiyasiz: QR skanerlanganda veb-sayt so'raydi. Faol bo'lmagan maktab — 404. */
  async publicView(rawId: string) {
    const publicId = normalizePublicId(rawId);
    if (!publicId) throw notFound('school');
    const school = await this.prisma.school.findUnique({ where: { publicId } });
    if (!school || school.status !== 'ACTIVE') throw notFound('school');
    return toPublicSchoolView(school);
  }

  private view(publicId: string, rawPage: unknown) {
    return { publicId, url: publicPageUrl(publicId), page: readPublicPage(rawPage) };
  }

  private async ensureId(schoolId: string): Promise<string> {
    const school = await this.prisma.school.findUniqueOrThrow({ where: { id: schoolId }, select: { publicId: true } });
    return school.publicId ?? this.assignId(schoolId);
  }

  /** Faqat hali yo'q bo'lsa yozadi (ikki tab parallel ochsa ham bitta ID qoladi). */
  private async assignId(schoolId: string): Promise<string> {
    for (let attempt = 0; attempt < ID_ATTEMPTS; attempt += 1) {
      try {
        await this.prisma.school.updateMany({
          where: { id: schoolId, publicId: null },
          data: { publicId: randomPublicId() },
        });
        const { publicId } = await this.prisma.school.findUniqueOrThrow({ where: { id: schoolId }, select: { publicId: true } });
        if (publicId) return publicId;
      } catch (e) {
        const duplicate = e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
        if (!duplicate) throw e;
      }
    }
    throw new Error('publicId: could not allocate a unique id');
  }
}
