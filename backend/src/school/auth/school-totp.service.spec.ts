import * as speakeasy from 'speakeasy';
import { SchoolCryptoService } from '../common/school-crypto.service';
import { SchoolTotpService } from './school-totp.service';

type Row = { id: string; totpSecret: string | null; totpLastStep: number | null };
type StepFilter = { OR: Array<{ totpLastStep: null } | { totpLastStep: { lt: number } }> };

/** Bazadagi shartli yozuvni (bir qadam bir marta) xotirada takrorlaydigan soxta Prisma. */
function fakePrisma(rows: Row[]) {
  const stepAllowed = (row: Row, where: StepFilter) =>
    where.OR.some((c) => (c.totpLastStep === null ? row.totpLastStep === null : row.totpLastStep !== null && row.totpLastStep < c.totpLastStep.lt));
  return {
    rows,
    schoolStaff: {
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Partial<Row> }) => {
        const i = rows.findIndex((r) => r.id === where.id);
        rows[i] = { ...rows[i]!, ...data };
        return rows[i];
      }),
      updateMany: jest.fn(async ({ where, data }: { where: { id: string } & Partial<StepFilter>; data: Partial<Row> }) => {
        const i = rows.findIndex((r) => r.id === where.id);
        if (i < 0 || (where.OR && !stepAllowed(rows[i]!, where as StepFilter))) return { count: 0 };
        rows[i] = { ...rows[i]!, ...data };
        return { count: 1 };
      }),
      findMany: jest.fn(async () => rows.filter((r) => r.totpSecret !== null).map((r) => ({ id: r.id, totpSecret: r.totpSecret }))),
    },
  };
}

const KEY = Buffer.alloc(32, 9).toString('base64');
/** `null` — kalit sozlanmagan server. */
const crypto = (key: string | null = KEY) => new SchoolCryptoService({ get: () => key ?? undefined } as never);
const T0 = Date.UTC(2026, 11, 4, 8, 0, 10); // 30 s oraliq boshidan 10 s o'tgan
const codeAt = (secret: string, ms: number) => speakeasy.totp({ secret, encoding: 'base32', time: Math.floor(ms / 1000) });

describe('SchoolTotpService (TZ P02)', () => {
  it('yangi sir bazaga shifrlangan holda yoziladi, foydalanuvchiga ochiq base32 qaytadi', async () => {
    const db = fakePrisma([{ id: 's1', totpSecret: null, totpLastStep: 5 }]);
    const totp = new SchoolTotpService(db as never, crypto());

    const secret = await totp.createSecret('s1');

    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(db.rows[0]!.totpSecret).not.toContain(secret);
    expect(SchoolCryptoService.isEncrypted(db.rows[0]!.totpSecret!)).toBe(true);
    expect(db.rows[0]!.totpLastStep).toBeNull();
  });

  it('kod bir marta o\'tadi: o\'sha 30 soniyalik kodni qayta ishlatib bo\'lmaydi', async () => {
    const db = fakePrisma([{ id: 's1', totpSecret: null, totpLastStep: null }]);
    const totp = new SchoolTotpService(db as never, crypto());
    const secret = await totp.createSecret('s1');
    const code = codeAt(secret, T0);

    expect(await totp.consume(db.rows[0]!, code, T0)).toBe('OK');
    expect(await totp.consume(db.rows[0]!, code, T0 + 5_000)).toBe('REPLAYED');
  });

  it('oxirgi ishlatilgandan eskiroq kod (oldingi oraliq) rad etiladi, keyingisi o\'tadi', async () => {
    const db = fakePrisma([{ id: 's1', totpSecret: null, totpLastStep: null }]);
    const totp = new SchoolTotpService(db as never, crypto());
    const secret = await totp.createSecret('s1');

    expect(await totp.consume(db.rows[0]!, codeAt(secret, T0 + 30_000), T0)).toBe('OK'); // keyingi oraliq (soat farqi)
    expect(await totp.consume(db.rows[0]!, codeAt(secret, T0), T0)).toBe('REPLAYED');
    expect(await totp.consume(db.rows[0]!, codeAt(secret, T0 + 60_000), T0 + 60_000)).toBe('OK');
  });

  it('noto\'g\'ri, shakli buzuq kod va siri yo\'q xodim — rad', async () => {
    const db = fakePrisma([
      { id: 's1', totpSecret: null, totpLastStep: null },
      { id: 's2', totpSecret: null, totpLastStep: null },
    ]);
    const totp = new SchoolTotpService(db as never, crypto());
    const secret = await totp.createSecret('s1');
    const wrong = String((Number(codeAt(secret, T0)) + 1) % 1_000_000).padStart(6, '0');

    expect(await totp.consume(db.rows[0]!, wrong, T0)).toBe('INVALID');
    expect(await totp.consume(db.rows[0]!, '12345', T0)).toBe('INVALID');
    expect(await totp.consume(db.rows[1]!, '123456', T0)).toBe('INVALID');
    expect(db.schoolStaff.updateMany).not.toHaveBeenCalled();
  });

  it('eski ochiq matnli sir ishlaydi va birinchi tekshiruvda shifrlanadi', async () => {
    const legacy = speakeasy.generateSecret({ length: 20 }).base32;
    const db = fakePrisma([{ id: 's1', totpSecret: legacy, totpLastStep: null }]);
    const totp = new SchoolTotpService(db as never, crypto());

    expect(await totp.consume(db.rows[0]!, codeAt(legacy, T0), T0)).toBe('OK');
    expect(SchoolCryptoService.isEncrypted(db.rows[0]!.totpSecret!)).toBe(true);
    expect(crypto().decrypt(db.rows[0]!.totpSecret!)).toBe(legacy);
  });

  it('ishga tushganda faqat ochiq matnli sirlar shifrlanadi; kalit bo\'lmasa hech narsa o\'zgarmaydi', async () => {
    const sealed = crypto().encrypt('JBSWY3DPEHPK3PXP');
    const rows = (): Row[] => [
      { id: 'a', totpSecret: 'JBSWY3DPEHPK3PXP', totpLastStep: null },
      { id: 'b', totpSecret: sealed, totpLastStep: null },
    ];
    const db = fakePrisma(rows());
    await new SchoolTotpService(db as never, crypto()).onModuleInit();
    expect(SchoolCryptoService.isEncrypted(db.rows[0]!.totpSecret!)).toBe(true);
    expect(db.rows[1]!.totpSecret).toBe(sealed);

    const noKey = fakePrisma(rows());
    await new SchoolTotpService(noKey as never, crypto(null)).onModuleInit();
    expect(noKey.rows[0]!.totpSecret).toBe('JBSWY3DPEHPK3PXP');
  });
});
