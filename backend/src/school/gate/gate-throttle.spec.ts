import { ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ThrottlerStorageService } from '@nestjs/throttler';
import {
  buildThrottlers,
  isThrottlerDeclared,
  SCHOOL_GATE_IP_LIMIT,
  SCHOOL_GATE_LIMIT,
  THROTTLER_NAMES,
} from '../../common/throttle/throttle.config';
import { generateDeviceToken } from './gate-codes';
import { GateThrottlerGuard } from './gate-device.guard';
import { GateDeviceController } from './gate.controller';

describe('Parvoz Gate: limitlar kalit tekshiruvidan OLDIN', () => {
  type Req = { ip: string; headers: Record<string, string>; body: object };
  type Handler = 'pair' | 'tap' | 'heartbeat';

  const contextFor = (handler: Handler, req: Req): ExecutionContext => {
    const res = { header: jest.fn() };
    return {
      getHandler: () => (GateDeviceController.prototype as unknown as Record<string, unknown>)[handler],
      getClass: () => GateDeviceController,
      switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
    } as unknown as ExecutionContext;
  };
  const request = (token: string | null, ip = '10.0.0.1'): Req => ({
    ip,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: {},
  });

  let storage: ThrottlerStorageService;
  let guard: GateThrottlerGuard;

  beforeEach(async () => {
    storage = new ThrottlerStorageService();
    guard = new GateThrottlerGuard(buildThrottlers(), storage, new Reflector());
    await guard.onModuleInit();
  });
  afterEach(() => storage.onApplicationShutdown());

  /** Ketma-ket `count` ta so'rov; nechtasi o'tganini qaytaradi (429 — o'tmagan). */
  async function passes(handler: Handler, count: number, req: () => Req): Promise<number> {
    let passed = 0;
    for (let i = 0; i < count; i++) {
      try {
        await guard.canActivate(contextFor(handler, req()));
        passed++;
      } catch (err) {
        if (!(err instanceof HttpException) || err.getStatus() !== HttpStatus.TOO_MANY_REQUESTS) throw err;
      }
    }
    return passed;
  }

  it('tap va heartbeat — qurilma + IP limiti; pair — faqat o\'zining IP limiti', () => {
    const req = request(generateDeviceToken());
    for (const handler of ['tap', 'heartbeat'] as const) {
      expect(isThrottlerDeclared(contextFor(handler, req), THROTTLER_NAMES.schoolGate)).toBe(true);
      expect(isThrottlerDeclared(contextFor(handler, req), THROTTLER_NAMES.schoolGateIp)).toBe(true);
      expect(isThrottlerDeclared(contextFor(handler, req), THROTTLER_NAMES.schoolGatePair)).toBe(false);
    }
    expect(isThrottlerDeclared(contextFor('pair', req), THROTTLER_NAMES.schoolGatePair)).toBe(true);
    expect(isThrottlerDeclared(contextFor('pair', req), THROTTLER_NAMES.schoolGate)).toBe(false);
    expect(isThrottlerDeclared(contextFor('pair', req), THROTTLER_NAMES.schoolGateIp)).toBe(false);
  });

  it('qurilma kalit xeshi bo\'yicha kuzatiladi (bazaga so\'rovsiz), kalitning o\'zi kalitda yo\'q', async () => {
    const tracker = (req: Req) => (guard as unknown as { getTracker(r: Req): Promise<string> }).getTracker(req);
    const token = generateDeviceToken();
    const key = await tracker(request(token));
    expect(key).toMatch(/^school-gate:[0-9a-f]{32}$/);
    expect(key).not.toContain(token.slice(4));
    expect(await tracker(request(token, '10.9.9.9'))).toBe(key);
    expect(await tracker(request(generateDeviceToken()))).not.toBe(key);
    expect(await tracker(request('pgk_short'))).toBe('ip:10.0.0.1');
    expect(await tracker(request(null, '10.0.0.7'))).toBe('ip:10.0.0.7');
  });

  it('bir NAT ortidagi qurilmalar bir-birini to\'smaydi; soxta kalitlar oqimi IP limitiga uriladi', async () => {
    const deviceA = generateDeviceToken();
    expect(await passes('tap', SCHOOL_GATE_LIMIT.limit + 1, () => request(deviceA))).toBe(SCHOOL_GATE_LIMIT.limit);
    expect(await passes('heartbeat', 1, () => request(deviceA))).toBe(0); // limit yo'llar bo'yicha umumiy
    expect(await passes('tap', 1, () => request(generateDeviceToken()))).toBe(1); // o'sha IP, boshqa qurilma

    const flood = '10.6.6.6'; // har safar yangi soxta kalit — qurilma limiti ushlamaydi, IP limiti ushlaydi
    expect(await passes('tap', SCHOOL_GATE_IP_LIMIT.limit + 1, () => request(generateDeviceToken(), flood))).toBe(
      SCHOOL_GATE_IP_LIMIT.limit,
    );
    expect(await passes('heartbeat', 1, () => request(generateDeviceToken(), flood))).toBe(0);
    expect(await passes('tap', 1, () => request(null, flood))).toBe(0); // kalitsiz ham
    expect(await passes('tap', 1, () => request(generateDeviceToken(), '10.0.0.2'))).toBe(1); // boshqa IP — o'tadi
  }, 60_000);
});
