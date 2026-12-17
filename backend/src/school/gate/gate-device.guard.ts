// Qurilma yo'llari (`/api/school/gate/tap`, `/heartbeat`): xodim sessiyasi emas, qurilma kaliti bilan.

import { CanActivate, createParamDecorator, ExecutionContext, Injectable } from '@nestjs/common';
import { StructuredThrottlerGuard } from '../../common/throttle/structured-throttler.guard';
import { deviceTokenHash, isDeviceTokenShape } from './gate-codes';
import { GateDeviceAuth, GateLinkService } from './gate-link.service';

type GateRequest = { headers: Record<string, string | string[] | undefined>; gateDevice?: GateDeviceAuth; ip?: string };

@Injectable()
export class GateDeviceGuard implements CanActivate {
  constructor(private readonly link: GateLinkService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<GateRequest>();
    const header = request.headers.authorization;
    request.gateDevice = await this.link.authenticate(Array.isArray(header) ? header[0] : header);
    return true;
  }
}

/**
 * `GateDeviceGuard`dan OLDIN (bazaga so'rovsiz): `schoolGate` — QURILMA bo'yicha (kalit xeshi; bir maktab NAT ortida bir
 * nechta qurilma bo'lsa ham bir-birini to'smaydi), `schoolGateIp` — IP bo'yicha keng chegara (soxta kalitlar oqimi).
 */
@Injectable()
export class GateThrottlerGuard extends StructuredThrottlerGuard {
  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    const header = (req as GateRequest).headers?.authorization;
    const token = (Array.isArray(header) ? header[0] : header)?.replace(/^Bearer\s+/i, '') ?? '';
    return isDeviceTokenShape(token) ? `school-gate:${deviceTokenHash(token).slice(0, 32)}` : `ip:${String(req.ip ?? 'unknown')}`;
  }
}

export const CurrentGate = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): GateDeviceAuth => {
    const device = ctx.switchToHttp().getRequest<GateRequest>().gateDevice;
    if (!device) throw new Error('GateDeviceGuard is missing on this route');
    return device;
  },
);
