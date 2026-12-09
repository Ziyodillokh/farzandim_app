// «Mening sinflarim va fanlarim» (TZ U20): o'qituvchi ilovasidagi uy ishi formasi uchun faol dars yuklamasi va rahbarlik
// sinflari, maktabning `primaryHomework` bayrog'i bilan (1–4-sinfda «Berish» tugmasi shunga qarab yashiriladi).

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/database/prisma.service';
import { tashkentDay } from '../../common/time/tashkent';
import { AttendanceClock } from '../attendance/attendance-time';
import { SchoolActor } from '../auth/school-actor';
import { activeTeachingWhere } from '../auth/staff-scope';
import { teachingItems } from './me-teaching.rules';

@Injectable()
export class MeTeachingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: AttendanceClock,
  ) {}

  async teaching(actor: SchoolActor) {
    const day = tashkentDay(this.clock.now());
    const [school, rows] = await Promise.all([
      this.prisma.school.findUniqueOrThrow({ where: { id: actor.schoolId }, select: { primaryHomework: true } }),
      this.prisma.schoolTeachingAssignment.findMany({
        where: { schoolId: actor.schoolId, staffId: actor.staffId, ...activeTeachingWhere(day) },
        select: { classId: true, subject: true },
      }),
    ]);
    const classIds = [...new Set([...actor.homeroomClassIds, ...rows.map((r) => r.classId)])];
    const classes = await this.prisma.schoolClass.findMany({
      where: { schoolId: actor.schoolId, id: { in: classIds } },
      select: { id: true, name: true, grade: true, letter: true },
    });
    return { primaryHomework: school.primaryHomework, items: teachingItems(classes, rows, actor.homeroomClassIds) };
  }
}
