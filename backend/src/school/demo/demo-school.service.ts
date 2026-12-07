// «Namuna maktabi» tungi tiklash (TZ P23): `DEMO_SCHOOL_ENABLED=true` bo'lsa har kecha 03:20 (Toshkent) demo maktab
// boshlang'ich holatga qaytadi (yo'q bo'lsa yaratiladi). Qo'lda: `npx tsx scripts/school/demo-school.ts`.

import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../common/database/prisma.service';
import { TASHKENT_TZ, tashkentDay } from '../../common/time/tashkent';
import { DemoResetResult, resetDemoSchool } from './demo-school.reset';
import { DemoSchoolSettings } from './demo-school.settings';

@Injectable()
export class DemoSchoolService {
  private readonly logger = new Logger(DemoSchoolService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: DemoSchoolSettings,
  ) {}

  @Cron('0 20 3 * * *', { name: 'school-demo-reset', timeZone: TASHKENT_TZ })
  async handleCron(): Promise<void> {
    if (!this.settings.enabled()) return;
    try {
      const result = await this.reset();
      this.logger.log(`demo school reset: ${result.created ? 'created' : 'restored'} (${result.schoolId})`);
    } catch (error) {
      this.logger.error('demo school reset failed', error instanceof Error ? error.stack : String(error));
    }
  }

  async reset(now = new Date()): Promise<DemoResetResult> {
    const reviewerPassword = this.settings.reviewerPassword();
    if (!reviewerPassword) this.logger.warn('DEMO_REVIEWER_PASSWORD is not set — store reviewer accounts have no password');
    return resetDemoSchool(this.prisma, { today: tashkentDay(now), reviewerPassword });
  }
}
