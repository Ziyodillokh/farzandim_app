// Maktab xodimi so'rovlari limiti (TZ P07): IP emas, XODIM bo'yicha sanaladi — bitta maktab NAT ortida bo'lsa ham
// bir xodimning skripti boshqalarni bloklamaydi. `SchoolAuthGuard`dan KEYIN ishlaydi (`request.schoolActor` kerak);
// qaysi limitlar qo'llanishini `@SchoolAuth()` va kiosk yo'llaridagi `@Throttle` belgilaydi (throttle.config).

import { Injectable } from '@nestjs/common';
import { StructuredThrottlerGuard } from '../../common/throttle/structured-throttler.guard';
import type { SchoolActor } from './school-actor';

@Injectable()
export class SchoolStaffThrottlerGuard extends StructuredThrottlerGuard {
  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    const actor = (req as { schoolActor?: SchoolActor }).schoolActor;
    return actor ? `school-staff:${actor.staffId}` : `ip:${String(req.ip ?? 'unknown')}`;
  }
}
