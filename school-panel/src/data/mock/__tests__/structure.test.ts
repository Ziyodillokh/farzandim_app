import { beforeEach, describe, expect, it } from 'vitest';

import { DEMO_ACCOUNTS } from '@/auth/demo-accounts';
import { PERMISSIONS } from '@/auth/permissions';
import { getTables, transact } from '../db';
import { classesService } from '../services/classes';
import { demoService } from '../services/demo';
import { schoolService } from '../services/school';
import { staffService } from '../services/staff';
import { guardiansService } from '../services/students';
import { freshDb, loginAs } from './helpers';

const lastAudit = () => getTables().audit.at(-1);

describe('sinflar', () => {
  beforeEach(freshDb);

  it('sinf rahbari faqat o\'z doirasini ko\'radi (rahbarlik + dars yuklamasi), boshqasiga kira olmaydi', async () => {
    loginAs('HOMEROOM');
    const rows = await classesService.list();
    // `classes.view` — fan o'qituvchisi ruxsati: 7-A (rahbar) + 7-B (matematika, dars yuklamasi).
    expect(rows.map((r) => r.id)).toEqual(['cls-7a', 'cls-7b']);
    await expect(classesService.detail('cls-8b')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(classesService.modeNow('cls-8b')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(Object.keys(await classesService.modesNow()).sort()).toEqual(['cls-7a', 'cls-7b']);
  });

  it('psixolog va navbatchi sinflar ro\'yxatini ko\'rmaydi', async () => {
    loginAs('PSYCHOLOGIST');
    await expect(classesService.list()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    loginAs('DUTY');
    await expect(classesService.detail('cls-7a')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('detail: sinf rahbari kontakti va smena', async () => {
    loginAs('ADMIN');
    const d = await classesService.detail('cls-7a');
    expect(d.name).toBe('7-A');
    expect(d.homeroom?.id).toBe('stf-homeroom-7a');
    expect(d.homeroom?.phone).toMatch(/^\+998/);
    expect(d.shift?.id).toBe('shf-1');
    expect(d.size).toBeGreaterThan(0);
    await expect(classesService.detail('cls-nope')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('modeNow: dushanba 10:00 — 1-smena darsda (cheklov), 2-smena hali boshlanmagan', async () => {
    loginAs('DIRECTOR');
    const senior = await classesService.modeNow('cls-7a');
    expect(senior.date).toBe('2026-10-12');
    expect(senior.state.kind).toBe('LESSON');
    expect(senior.state.restricted).toBe(true);
    const junior = await classesService.modeNow('cls-1a');
    expect(junior.state).toMatchObject({ kind: 'BEFORE', startsAt: '13:30' });
  });

  it('yaratish: audit, takroriy nom CONFLICT, noto\'g\'ri smena VALIDATION', async () => {
    loginAs('ADMIN');
    const before = getTables().audit.length;
    const cls = await classesService.create({ grade: 5, letter: 'v', shiftId: 'shf-1', homeroomStaffId: null, room: '205v' });
    expect(cls.name).toBe('5-V');
    expect(getTables().audit.length).toBe(before + 1);
    expect(lastAudit()?.action).toBe('class.create');
    await expect(classesService.create({ grade: 5, letter: 'V', shiftId: 'shf-1' })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(classesService.create({ grade: 5, letter: 'G', shiftId: 'shf-x' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(classesService.create({ grade: 12, letter: 'A', shiftId: 'shf-1' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(classesService.create({ grade: 5, letter: 'D', shiftId: 'shf-1', homeroomStaffId: 'stf-director' })).rejects.toMatchObject({
      code: 'VALIDATION',
    });
  });

  it('sinf rahbari ko\'rish mumkin, lekin sinf yarata olmaydi', async () => {
    loginAs('HOMEROOM');
    await expect(classesService.create({ grade: 5, letter: 'V', shiftId: 'shf-1' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('sinf rahbarini almashtirish xodimlar jadvalini ham yangilaydi', async () => {
    loginAs('ADMIN');
    await classesService.update('cls-8b', { grade: 8, letter: 'B', shiftId: 'shf-1', homeroomStaffId: 'stf-hr-9a', room: '208b' });
    const t = getTables();
    expect(t.classes.find((c) => c.id === 'cls-8b')?.homeroomStaffId).toBe('stf-hr-9a');
    expect(t.staff.find((s) => s.id === 'stf-hr-9a')?.classIds).toEqual(expect.arrayContaining(['cls-9a', 'cls-8b']));
    expect(t.staff.find((s) => s.id === 'stf-hr-8b')?.classIds).not.toContain('cls-8b');
    expect(lastAudit()).toMatchObject({ action: 'class.update', entityId: 'cls-8b' });
  });

  it('o\'quvchisi bor sinf o\'chirilmaydi, bo\'sh sinf o\'chiriladi', async () => {
    loginAs('ADMIN');
    await expect(classesService.remove('cls-7a')).rejects.toMatchObject({ code: 'CONFLICT' });
    const cls = await classesService.create({ grade: 6, letter: 'V', shiftId: 'shf-1' });
    await classesService.remove(cls.id);
    expect(getTables().classes.some((c) => c.id === cls.id)).toBe(false);
    expect(lastAudit()?.action).toBe('class.delete');
  });
});

describe('ommaviy taklif (ota-onalar)', () => {
  beforeEach(freshDb);

  it('sinf bo\'yicha: barcha taklif qilinmaganlarga kod beriladi, bitta audit yozuvi', async () => {
    loginAs('ADMIN');
    const pending = await guardiansService.list({ classId: 'cls-5a', linkStatus: 'NOT_INVITED', limit: 500 });
    expect(pending.pagination.total).toBeGreaterThan(0);
    const auditBefore = getTables().audit.length;
    const res = await classesService.inviteGuardians({ classId: 'cls-5a' });
    expect(res.invited).toBe(pending.pagination.total);
    expect(getTables().audit.length).toBe(auditBefore + 1);
    expect(lastAudit()).toMatchObject({ module: 'GUARDIANS', action: 'guardian.inviteBulk', entityId: 'cls-5a' });
    const ids = new Set(pending.items.map((g) => g.id));
    const invited = getTables().guardians.filter((g) => ids.has(g.id));
    expect(invited.every((g) => g.linkStatus === 'INVITED' && /^[A-Z2-9]{8}$/.test(g.inviteCode ?? ''))).toBe(true);
    expect(new Set(invited.map((g) => g.inviteCode)).size).toBe(invited.length);
    const again = await classesService.inviteGuardians({ classId: 'cls-5a' });
    expect(again.invited).toBe(0);
    expect(getTables().audit.length).toBe(auditBefore + 1);
  });

  it('sinf rahbari faqat o\'z sinfi ota-onalarini taklif qiladi', async () => {
    loginAs('HOMEROOM');
    await expect(classesService.inviteGuardians({ classId: 'cls-8b' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const otherBefore = getTables().guardians.filter((g) => g.linkStatus === 'NOT_INVITED').length;
    const res = await classesService.inviteGuardians();
    expect(getTables().guardians.filter((g) => g.linkStatus === 'NOT_INVITED').length).toBe(otherBefore - res.invited);
    const own = await guardiansService.list({ linkStatus: 'NOT_INVITED', limit: 500 });
    expect(own.pagination.total).toBe(0);
  });

  it('navbatchi taklif yubora olmaydi; qidiruv uzunligi tekshiriladi', async () => {
    loginAs('DUTY');
    await expect(classesService.inviteGuardians()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    loginAs('ADMIN');
    await expect(classesService.inviteGuardians({ search: 'x'.repeat(200) })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('xodimlar', () => {
  beforeEach(freshDb);

  it('faqat direktor xodim qo\'shadi; sinf rahbari sinfsiz bo\'lmaydi', async () => {
    loginAs('ADMIN');
    const input = { fullName: 'Test Xodim', position: 'O\'qituvchi', role: 'HOMEROOM' as const, phone: '+998901234567', classIds: ['cls-6b'] };
    await expect(staffService.create(input)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    loginAs('DIRECTOR');
    await expect(staffService.create({ ...input, classIds: [] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(staffService.create({ ...input, classIds: ['cls-nope'] })).rejects.toMatchObject({ code: 'VALIDATION' });
    const created = await staffService.create(input);
    const t = getTables();
    expect(created.phone).toBe('+998 90 123 45 67');
    expect(t.classes.find((c) => c.id === 'cls-6b')?.homeroomStaffId).toBe(created.id);
    expect(t.staff.find((s) => s.id === 'stf-hr-6b')?.classIds).toEqual([]);
    expect(lastAudit()).toMatchObject({ action: 'staff.create', entityId: created.id });
  });

  it('sinfga bog\'lanmagan rollarda sinflar tozalanadi', async () => {
    loginAs('DIRECTOR');
    const created = await staffService.create({ fullName: 'Navbatchi Ikki', position: 'Navbatchi', role: 'DUTY', phone: '+998 91 000 00 00', classIds: ['cls-7a'] });
    expect(created.classIds).toEqual([]);
  });

  it('rol o\'zgarsa sinf rahbarligi bo\'shaydi; demo hisob roli qulflangan', async () => {
    loginAs('DIRECTOR');
    const hr = getTables().staff.find((s) => s.id === 'stf-hr-9b');
    expect(hr).toBeDefined();
    await staffService.update('stf-hr-9b', { ...hr!, role: 'TEACHER' });
    expect(getTables().classes.find((c) => c.id === 'cls-9b')?.homeroomStaffId).toBeNull();
    const demo = getTables().staff.find((s) => s.id === 'stf-homeroom-7a');
    await expect(staffService.update('stf-homeroom-7a', { ...demo!, role: 'TEACHER' })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it("rol o'zgarishi auditda alohida ko'rinish (`variant: 'role'`, backend kabi); oddiy tahrir — o'zgarishsiz", async () => {
    loginAs('DIRECTOR');
    const hr = getTables().staff.find((s) => s.id === 'stf-hr-9b');
    expect(hr).toBeDefined();
    await staffService.update('stf-hr-9b', { ...hr!, position: 'Sinf rahbari, matematika' });
    expect(lastAudit()).toMatchObject({ action: 'staff.update', summary: `Xodim yangilandi: ${hr!.fullName}` });
    expect(lastAudit()?.params).toEqual({ name: hr!.fullName });
    await staffService.update('stf-hr-9b', { ...hr!, role: 'TEACHER' });
    expect(lastAudit()).toMatchObject({ action: 'staff.update', summary: `Xodim roli o'zgartirildi: ${hr!.fullName}` });
    expect(lastAudit()?.params).toEqual({ name: hr!.fullName, variant: 'role', role: 'TEACHER' });
  });

  it('faollik: o\'zini va demo hisobni o\'chirib bo\'lmaydi, audit oldin/keyin bilan', async () => {
    loginAs('DIRECTOR');
    await expect(staffService.setActive('stf-director', false)).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(staffService.setActive('stf-admin', false)).rejects.toMatchObject({ code: 'CONFLICT' });
    const res = await staffService.setActive('stf-t-1', false);
    expect(res.active).toBe(false);
    expect(lastAudit()).toMatchObject({ action: 'staff.deactivate', before: { active: true }, after: { active: false } });
    const summary = await staffService.summary();
    expect(summary.inactive).toBe(1);
    expect(summary.demo).toBe(DEMO_ACCOUNTS.length);
    expect(summary.byRole.DIRECTOR).toBe(1);
  });

  it('rollar matritsasi — har rol ma\'lum ruxsatlardan iborat', async () => {
    loginAs('ADMIN');
    const roles = await staffService.roles();
    expect(roles).toHaveLength(7);
    for (const r of roles) for (const p of r.permissions) expect(PERMISSIONS).toContain(p);
    loginAs('HOMEROOM');
    await expect(staffService.roles()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('sozlamalar', () => {
  beforeEach(freshDb);

  it('profil: faqat direktor, audit oldin/keyin bilan', async () => {
    const profile = { name: 'Yangi maktab', shortName: 'YM', city: 'Samarqand', address: '', phone: '', academicYear: '2026–2027', lateAfterMinutes: 15 };
    loginAs('ADMIN');
    await expect(schoolService.updateProfile(profile)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    loginAs('DIRECTOR');
    const school = await schoolService.updateProfile(profile);
    expect(school).toMatchObject({ name: 'Yangi maktab', city: 'Samarqand', lateAfterMinutes: 15 });
    expect(lastAudit()).toMatchObject({ action: 'school.update', before: { name: 'Parvoz namunaviy maktabi' } });
    await expect(schoolService.updateProfile({ ...profile, lateAfterMinutes: 99 })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it("1–4-sinflarda ilovadan uy ishi (P20c): standart o'chiq, faqat settings.manage, berilmasa o'zgarmaydi, jurnalda", async () => {
    const profile = { name: 'Yangi maktab', shortName: 'YM', city: 'Samarqand', address: '', phone: '', academicYear: '2026–2027', lateAfterMinutes: 15 };
    loginAs('DIRECTOR');
    expect((await schoolService.get()).school.primaryHomework ?? false).toBe(false);
    loginAs('ADMIN');
    await expect(schoolService.updateProfile({ ...profile, primaryHomework: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    loginAs('DIRECTOR');
    expect((await schoolService.updateProfile({ ...profile, primaryHomework: true })).primaryHomework).toBe(true);
    expect(lastAudit()).toMatchObject({ action: 'school.update', params: { primaryHomework: 'on' } });
    expect(lastAudit()?.summary).toContain('1–4');
    expect((await schoolService.updateProfile(profile)).primaryHomework).toBe(true);
    expect(lastAudit()?.params).toEqual({});
    expect((await schoolService.updateProfile({ ...profile, primaryHomework: false })).primaryHomework).toBe(false);
    expect(lastAudit()).toMatchObject({ params: { primaryHomework: 'off' } });
  });

  it("1–4-sinflarda ilovadan uy ishi: faqat bayroq (kartadan) — profil maydonlariga tegmaydi, bo'sh shahar ham to'siq emas", async () => {
    loginAs('DIRECTOR');
    transact((t) => {
      t.school = { ...t.school, city: '' };
    });
    loginAs('ADMIN');
    await expect(schoolService.setPrimaryHomework(true)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    loginAs('DIRECTOR');
    const before = (await schoolService.get()).school;
    const after = await schoolService.setPrimaryHomework(true);
    expect(after).toEqual({ ...before, primaryHomework: true });
    expect(lastAudit()).toMatchObject({ action: 'school.update', params: { primaryHomework: 'on' } });
    expect((await schoolService.setPrimaryHomework(false)).primaryHomework).toBe(false);
  });

  it('logo: faqat rasm data URL qabul qilinadi', async () => {
    loginAs('DIRECTOR');
    await expect(schoolService.setLogo('https://evil.example/logo.png')).rejects.toMatchObject({ code: 'VALIDATION' });
    const school = await schoolService.setLogo('data:image/png;base64,iVBORw0KGgo=');
    expect(school.logo).toContain('data:image/png');
    expect((await schoolService.setLogo(null)).logo).toBeNull();
    expect(lastAudit()?.action).toBe('school.logoRemove');
  });

  it('demo tiklash: faqat direktor, maktab nomi saqlanadi', async () => {
    loginAs('ADMIN');
    expect(() => demoService.reset()).toThrow();
    loginAs('DIRECTOR');
    await schoolService.updateProfile({ name: 'Brend maktab', shortName: 'BM', city: 'Buxoro', academicYear: '2026–2027', lateAfterMinutes: 10 });
    await classesService.create({ grade: 3, letter: 'V', shiftId: 'shf-2' });
    demoService.reset();
    const t = getTables();
    expect(t.school.name).toBe('Brend maktab');
    expect(t.classes.some((c) => c.name === '3-V')).toBe(false);
  });
});

describe('xodimlar tanlovi (options)', () => {
  beforeEach(freshDb);

  it('faqat id, ism, rol va lavozim qaytaradi; sinf rahbari va psixologga yopiq', async () => {
    loginAs('ADMIN');
    const options = await staffService.options('HOMEROOM');
    expect(options.length).toBeGreaterThan(10);
    expect(Object.keys(options[0] ?? {}).sort()).toEqual(['fullName', 'id', 'position', 'role']);
    expect(options.every((o) => o.role === 'HOMEROOM')).toBe(true);
    loginAs('HOMEROOM');
    await expect(staffService.options()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    loginAs('PSYCHOLOGIST');
    await expect(staffService.options()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
