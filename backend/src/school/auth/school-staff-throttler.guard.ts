// Maktab xodimi so'rovlari limiti (TZ P07): IP emas, XODIM bo'yicha sanaladi — bitta maktab NAT ortida bo'lsa ham
// bir xodimning skripti boshqalarni bloklamaydi. `SchoolAuthGuard`dan KEYIN ishlaydi (`request.schoolActor` kerak);
// qaysi limitlar qo'llanishini `@SchoolAuth()` va kiosk yo'llaridagi `@Throttle` belgilaydi (throttle.config).

import { Injectable } from '@nestjs/common';
import { StructuredThrottlerGuard } from '../../common/throttle/structured-throttler.guard';
import type { SchoolActor } from './school-actor';
import { SCHOOL_REFRESH_COOKIE } from './school-tokens.service';

const SESSION_ID = /^[0-9a-f-]{36}$/i;

@Injectable()
export class SchoolStaffThrottlerGuard extends StructuredThrottlerGuard {
  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    const actor = (req as { schoolActor?: SchoolActor }).schoolActor;
    return actor ? `school-staff:${actor.staffId}` : `ip:${String(req.ip ?? 'unknown')}`;
  }
}

/**
 * Refresh limiti SESSIYA bo'yicha (TZ P07): bitta maktab Wi-Fi'si ortidagi begona so'rovlar boshqa xodimlarning
 * refresh'ini to'smaydi. Cookie'siz yoki buzuq cookie — IP bo'yicha; IP bo'yicha keng chegara alohida (`schoolRefreshIp`).
 */
@Injectable()
export class SchoolRefreshThrottlerGuard extends StructuredThrottlerGuard {
  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    const cookie = (req as { cookies?: Record<string, string | undefined> }).cookies?.[SCHOOL_REFRESH_COOKIE] ?? '';
    const sessionId = cookie.split('.')[0] ?? '';
    return SESSION_ID.test(sessionId) ? `school-session:${sessionId.toLowerCase()}` : `ip:${String(req.ip ?? 'unknown')}`;
  }
}
