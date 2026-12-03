// Yumshoq o'chirilgan topshiriqlarni (TZ P03) 30 kundan keyin butunlay o'chirish: topshiriq qatori (bolalar ishlari va
// rasm yozuvlari cascade bilan) va MinIO'dagi rasmlar. Shu 30 kun — xato bilan o'chirilgan topshiriqni tiklash oynasi;
// undan keyin bolalar rasmlari saqlanib qolmaydi. Har kecha 03:40 (Toshkent).

import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../common/database/prisma.service';
import { TASHKENT_TZ } from '../../common/time/tashkent';
import { homeworkKeysOf } from '../homework/homework-purge';
import { HomeworkStorageService } from '../homework/homework-storage.service';

export const DELETED_ASSIGNMENT_RETENTION_DAYS = 30;
const DAY_MS = 86_400_000;
const BATCH = 100;

@Injectable()
export class AssignmentPurgeService {
  private readonly logger = new Logger(AssignmentPurgeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: HomeworkStorageService,
  ) {}

  @Cron('0 40 3 * * *', { name: 'school-assignment-purge', timeZone: TASHKENT_TZ })
  async run(): Promise<void> {
    try {
      const purged = await this.purge(new Date());
      if (purged > 0) this.logger.log(`purged ${purged} deleted assignment(s)`);
    } catch (error) {
      this.logger.error('deleted assignment purge failed', error instanceof Error ? error.stack : String(error));
    }
  }

  /** `now`dan 30 kundan oldin o'chirilgan topshiriqlarni o'chiradi; o'chirilganlar soni. */
  async purge(now: Date): Promise<number> {
    const cutoff = new Date(now.getTime() - DELETED_ASSIGNMENT_RETENTION_DAYS * DAY_MS);
    let purged = 0;
    for (;;) {
      const rows = await this.prisma.schoolLearningAssignment.findMany({ where: { deletedAt: { lt: cutoff } }, select: { id: true }, take: BATCH });
      if (rows.length === 0) return purged;
      const ids = rows.map((r) => r.id);
      // Avval rasmlar (MinIO), keyin qatorlar: qator o'chmasa — keyingi kecha qayta urinadi, rasm yetim qolmaydi.
      await this.storage.deleteKeys(await homeworkKeysOf(this.prisma, { assignmentId: { in: ids } }));
      const { count } = await this.prisma.schoolLearningAssignment.deleteMany({ where: { id: { in: ids }, deletedAt: { lt: cutoff } } });
      if (count === 0) return purged;
      purged += count;
    }
  }
}
