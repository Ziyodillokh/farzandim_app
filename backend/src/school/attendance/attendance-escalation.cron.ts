// Erta ketish eskalatsiyasi (TZ P21): har daqiqada — olib ketishga ≤ 45 daqiqa qolgan, hali hal qilinmagan so'rov sinf
// rahbariga bir marta `NOW` push bo'lib ketadi (avval `NEXT_BREAK` bilan navbatga qo'yilgan bo'lsa ham).

import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { TASHKENT_TZ } from '../../common/time/tashkent';
import { AttendanceEarlyExitPushService } from './attendance-early-exit-push.service';

@Injectable()
export class AttendanceEscalationCron {
  private readonly logger = new Logger(AttendanceEscalationCron.name);

  constructor(private readonly pushes: AttendanceEarlyExitPushService) {}

  @Cron('30 * * * * *', { name: 'school-early-exit-escalation', timeZone: TASHKENT_TZ })
  async handleCron(): Promise<void> {
    try {
      const escalated = await this.escalate(new Date());
      if (escalated > 0) this.logger.log(`erta ketish: ${escalated} so'rov shoshilinch pushga ko'tarildi`);
    } catch (err) {
      this.logger.error(`erta ketish eskalatsiyasi xatosi: ${String(err)}`);
    }
  }

  /** Idempotent: ko'tarilgan so'rov qayta ko'tarilmaydi. */
  escalate(now: Date): Promise<number> {
    return this.pushes.escalate(now);
  }
}
