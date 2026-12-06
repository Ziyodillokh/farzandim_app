import { beforeEach, describe, expect, it } from 'vitest';

import { notifyPolicySchema } from '@/data/schemas/school';
import { getTables } from '../db';
import { schoolService } from '../services/school';
import { freshDb, loginAs } from './helpers';

// Backend `notify-policy.ts` bilan bir xil: standart va tekshiruv qoidalari (TZ U41).
describe('sokin soatlar (maktab siyosati)', () => {
  beforeEach(() => {
    freshDb();
    loginAs('DIRECTOR');
  });

  it("o'zgartirilmagan maktabda standart: du–sh 19:00–07:30, yakshanba va bayramlar", async () => {
    expect(await schoolService.getNotifyPolicy()).toEqual({ quietFrom: '19:00', quietTo: '07:30', quietSunday: true, quietHolidays: true });
  });

  it('settings.manage saqlaydi (jurnalda); boshqa rol — FORBIDDEN', async () => {
    const policy = { quietFrom: '20:00', quietTo: '07:00', quietSunday: true, quietHolidays: false };
    expect(await schoolService.updateNotifyPolicy(policy)).toEqual(policy);
    expect(await schoolService.getNotifyPolicy()).toEqual(policy);
    expect(getTables().audit.at(-1)).toMatchObject({ action: 'notifyPolicy.update', params: { from: '20:00', to: '07:00' } });

    loginAs('HOMEROOM');
    await expect(schoolService.getNotifyPolicy()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(schoolService.updateNotifyPolicy(policy)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it("noto'g'ri vaqt va bir xil boshlanish-tugash — VALIDATION", async () => {
    await expect(schoolService.updateNotifyPolicy({ quietFrom: '25:00', quietTo: '07:30', quietSunday: true, quietHolidays: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(notifyPolicySchema.safeParse({ quietFrom: '07:30', quietTo: '07:30', quietSunday: true, quietHolidays: true }).success).toBe(false);
  });
});
