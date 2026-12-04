// Mobil refresh limiti SESSIYA bo'yicha (TZ P07): token so'rov tanasida (`refreshToken`), shuning uchun kuzatuvchi
// kaliti tanadan olinadi. Bitta maktab Wi-Fi'si ortidagi telefonlar bir-birini to'smaydi; buzuq tana — IP bo'yicha.
// Panel cookie refresh'i bilan bir xil limitlar (`schoolRefresh`, `schoolRefreshIp`).

import { Injectable } from '@nestjs/common';
import { StructuredThrottlerGuard } from '../../common/throttle/structured-throttler.guard';
import { sessionIdOf } from './mobile-session-policy';

@Injectable()
export class MobileRefreshThrottlerGuard extends StructuredThrottlerGuard {
  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    const body = req.body as { refreshToken?: unknown } | undefined;
    const sessionId = sessionIdOf(body?.refreshToken);
    return sessionId ? `school-session:${sessionId}` : `ip:${String(req.ip ?? 'unknown')}`;
  }
}
