import { expect, type Page, test } from '@playwright/test';

import { access as uzAccess } from '../src/i18n/uz/access';
import { access as ruAccess } from '../src/i18n/ru/access';
import { common as uzCommon } from '../src/i18n/uz/common';
import { linkRequests as uzLink } from '../src/i18n/uz/linkRequests';
import { errors as uzErrors } from '../src/i18n/uz/errors';
import { archiveStudentInOtherTab, collectConsole, findStudent, printCalls, readDb, stubPrint } from './access-helpers';
import { login, trackErrors, url } from './helpers';

const SCHOOL_NAME = 'Parvoz namunaviy maktabi';
const PASSWORD = /^[a-z2-9]{8}$/;

const openAccessTab = async (page: Page, studentId: string) => {
  await page.goto(url(`/students/view?id=${studentId}&tab=access`));
  await expect(page.getByRole('tab', { name: 'Kirish' })).toHaveAttribute('aria-selected', 'true');
};

/** Barcha saqlash joylari (localStorage, sessionStorage) matni — parol bu yerda bo'lmasligi kerak. */
const storageDump = (page: Page) =>
  page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage }, href: location.href }));

test.describe('Kirish ma\'lumotlari', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

  test('direktor: berish → bir martalik parol (nusxalash) → yopilgach hech qayerda yo\'q → tiklash (boshqa qurilmalardan chiqarish yoqilgan)', async ({ page }) => {
    const errors = trackErrors(page);
    const logs = collectConsole(page);
    await login(page, 'direktor', 'Direktor2026');
    const student = await findStudent(page, 'linkedNoCredentials');
    await openAccessTab(page, student.id);
    const main = page.getByRole('main');

    await expect(main.getByRole('heading', { name: uzAccess.credentials.title })).toBeVisible();
    await expect(main.getByText(uzAccess.credentials.none.title)).toBeVisible();
    await main.getByRole('button', { name: uzAccess.credentials.issue, exact: true }).click();

    // 1-qadam: tasdiqlash (login ixtiyoriy, fokus maydonda).
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: uzAccess.issueDialog.issueTitle })).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: /Login/ })).toBeFocused();
    await dialog.getByRole('button', { name: uzAccess.issueDialog.submitIssue, exact: true }).click();

    // 2-qadam: bir martalik ochish.
    const reveal = dialog.getByRole('heading', { name: uzAccess.reveal.title });
    await expect(reveal).toBeVisible();
    // Ogohlantirishda vaqt chegarasi aytiladi; fokus sarlavhada, natija oyna ichidagi status hududida e'lon qilinadi
    // (modal ochiqligida Sonner toast'lari ekran o'qish dasturiga yashirin).
    await expect(dialog.getByRole('note')).toContainText('Parol faqat hozir koʻrsatiladi');
    await expect(dialog.getByRole('note')).toContainText('oyna 5 daqiqadan keyin oʻzi yopiladi');
    await expect(reveal).toBeFocused();
    const status = dialog.getByTestId('dialog-status');
    await expect(status).toHaveAttribute('role', 'status');
    await expect(status).toHaveText(uzAccess.toast.issued);
    const password = (await dialog.getByTestId('issued-password').innerText()).trim();
    const loginName = (await dialog.getByTestId('issued-login').innerText()).trim();
    expect(password).toMatch(PASSWORD);
    expect(loginName).toMatch(/^[a-z][a-z0-9._]{3,23}$/);

    await dialog.getByRole('button', { name: uzAccess.reveal.copyPassword }).click();
    await expect(status).toHaveText(uzCommon.copied);
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: uzCommon.copied }).first()).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(password);
    await dialog.getByRole('button', { name: uzAccess.reveal.copyLogin }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(loginName);

    // Oyna tashqarisini bosish yopmaydi (bir martalik parol tasodifan yo'qolmasin); «Tayyor» yopadi.
    await page.mouse.click(5, 5);
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: uzAccess.reveal.done, exact: true }).click();
    await expect(dialog).toBeHidden();

    // Parol hech qayerda: sahifa, URL, storage, konsol.
    await expect(page.locator('body')).not.toContainText(password);
    expect(await storageDump(page)).not.toContain(password);
    expect(logs.join('\n')).not.toContain(password);

    // Karta holati: login, kim bergan, vaqtinchalik parol.
    await expect(main.getByTestId('credentials-login')).toHaveText(loginName);
    await expect(main.getByText(uzAccess.credentials.passwordState.temporary, { exact: true })).toBeVisible();
    await expect(main.getByText(uzAccess.credentials.passwordState.temporaryHint)).toBeVisible();
    await expect(main.getByText(uzAccess.credentials.neverLoggedIn)).toBeVisible();

    // Tiklash: «boshqa qurilmalardan chiqarish» standart yoqilgan va tushuntirilgan.
    await main.getByRole('button', { name: uzAccess.credentials.reset, exact: true }).click();
    await expect(dialog.getByRole('heading', { name: uzAccess.issueDialog.resetTitle })).toBeVisible();
    const signOut = dialog.getByRole('switch', { name: uzAccess.issueDialog.signOut });
    await expect(signOut).toHaveAttribute('aria-checked', 'true');
    await expect(dialog.getByText(uzAccess.issueDialog.signOutHint)).toBeVisible();
    await signOut.click();
    await expect(signOut).toHaveAttribute('aria-checked', 'false');
    await signOut.click();
    await expect(signOut).toHaveAttribute('aria-checked', 'true');
    await dialog.getByRole('button', { name: uzAccess.issueDialog.submitReset, exact: true }).click();

    const resetPassword = (await dialog.getByTestId('issued-password').innerText()).trim();
    expect(resetPassword).toMatch(PASSWORD);
    expect(resetPassword).not.toBe(password);
    await expect(dialog.getByTestId('issued-login')).toHaveText(loginName);

    // Escape ham yopadi; parol yana yo'q.
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(main.getByRole('button', { name: uzAccess.credentials.reset, exact: true })).toBeFocused();
    await expect(page.locator('body')).not.toContainText(resetPassword);
    const dump = await storageDump(page);
    expect(dump).not.toContain(resetPassword);
    expect(dump).not.toContain(password);
    expect(logs.join('\n')).not.toContain(resetPassword);

    // Audit: parolsiz.
    const audit = (await readDb(page)).tables as unknown as { audit: Array<{ action: string; summary: string }> };
    expect(audit.audit.filter((a) => a.action.startsWith('student.credential.')).map((a) => a.action)).toEqual(['student.credential.issue', 'student.credential.reset']);
    expect(JSON.stringify(audit.audit)).not.toContain(resetPassword);
    expect(errors).toEqual([]);
  });

  test('faqat klaviatura: Enter bilan ochiladi, matn kiritiladi, Enter bilan yuboriladi, Escape yopadi va fokus tugmaga qaytadi', async ({ page }) => {
    await login(page, 'admin', 'Admin2026');
    const student = await findStudent(page, 'linkedNoCredentials');
    await openAccessTab(page, student.id);
    const issue = page.getByRole('main').getByRole('button', { name: uzAccess.credentials.issue, exact: true });
    await issue.focus();
    await page.keyboard.press('Enter');

    const dialog = page.getByRole('dialog');
    const field = dialog.getByRole('textbox', { name: /Login/ });
    await expect(field).toBeFocused();
    await page.keyboard.type('klaviatura.7');
    await page.keyboard.press('Enter');
    await expect(dialog.getByTestId('issued-login')).toHaveText('klaviatura.7');
    // Fokus yangi mazmun sarlavhasida; keyingi Tab — birinchi nusxalash tugmasi.
    await expect(dialog.getByRole('heading', { name: uzAccess.reveal.title })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: uzAccess.reveal.copyLogin })).toBeFocused();

    // Tab aylanasi dialog ichida qoladi (fokus ushlagichi): bir necha tabdan keyin ham dialog ichida.
    for (let i = 0; i < 6; i++) await page.keyboard.press('Tab');
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    // «Berish» tugmasi yo'qoldi (karta tafsilotga o'tdi) — fokus faol tab paneliga qaytadi, `body` ga tushmaydi.
    await expect(page.getByRole('tabpanel')).toBeFocused();
  });

  test('band login: maydonda xato, oyna ochiq qoladi; yaroqsiz format; keyin yangi login qabul qilinadi', async ({ page }) => {
    await login(page, 'admin', 'Admin2026');
    const student = await findStudent(page, 'linkedNoCredentials');
    const taken = (await readDb(page)).tables.access.credentials[0]?.login ?? '';
    expect(taken).not.toBe('');
    await openAccessTab(page, student.id);
    await page.getByRole('main').getByRole('button', { name: uzAccess.credentials.issue, exact: true }).click();
    const dialog = page.getByRole('dialog');
    const field = dialog.getByRole('textbox', { name: /Login/ });
    const submit = dialog.getByRole('button', { name: uzAccess.issueDialog.submitIssue, exact: true });

    // Xato ikki joyda: ko'rinadigan matn (FormField) va ekran o'qish dasturi uchun darhol e'lon qilinadigan `alert`.
    const visibleError = dialog.locator('p.text-destructive');
    await field.fill('a b');
    await submit.click();
    await expect(visibleError).toHaveText(uzErrors.form.invalidLogin);
    await expect(dialog.getByRole('alert')).toHaveText(uzErrors.form.invalidLogin);
    await expect(field).toHaveAttribute('aria-invalid', 'true');

    await field.fill(taken.toUpperCase());
    await submit.click();
    await expect(visibleError).toHaveText(uzErrors.detail.LOGIN_TAKEN);
    await expect(dialog.getByRole('alert')).toHaveText(uzErrors.detail.LOGIN_TAKEN);
    await expect(dialog.getByRole('heading', { name: uzAccess.issueDialog.issueTitle })).toBeVisible();

    await field.fill('yangi.bola7');
    await expect(visibleError).toHaveCount(0);
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await submit.click();
    await expect(dialog.getByTestId('issued-login')).toHaveText('yangi.bola7');
  });

  test('chop etiladigan karta: login + parol + yo\'riqnoma; faqat karta chop etiladi; oyna yopilsa karta ham yo\'qoladi', async ({ page }) => {
    await stubPrint(page);
    await login(page, 'admin', 'Admin2026');
    const student = await findStudent(page, 'linkedNoCredentials');
    await openAccessTab(page, student.id);
    await page.getByRole('main').getByRole('button', { name: uzAccess.credentials.issue, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: uzAccess.issueDialog.submitIssue, exact: true }).click();
    const password = (await dialog.getByTestId('issued-password').innerText()).trim();
    const loginName = (await dialog.getByTestId('issued-login').innerText()).trim();

    // Chop etish tugmasidan oldin karta DOM'da yo'q (parol ortiqcha joyda turmaydi).
    await expect(page.getByTestId('credential-print-card')).toHaveCount(0);
    await dialog.getByRole('button', { name: uzAccess.reveal.print }).click();
    await expect.poll(() => printCalls(page)).toBe(1);

    await page.emulateMedia({ media: 'print' });
    const card = page.getByTestId('credential-print-card');
    await expect(card).toBeVisible();
    await expect(card).toContainText(SCHOOL_NAME);
    await expect(card).toContainText(student.name);
    await expect(card).toContainText(loginName);
    await expect(card).toContainText(password);
    await expect(card).toContainText(uzAccess.card.step3);
    await expect(card).toContainText('Birinchi kirishda yangi parol oʻrnatasan');
    // Chop etishda boshqa hech narsa: sahifa, menyu, oyna.
    await expect(page.getByRole('main')).toBeHidden();
    await expect(page.locator('aside')).toBeHidden();
    await expect(dialog).toBeHidden();

    await page.emulateMedia({ media: 'screen' });
    await expect(card).toBeHidden();
    await expect(dialog).toBeVisible();

    // Chop etish oynasi yopilgach sahifadagi keyingi bosishda karta DOM'dan olinadi.
    await page.mouse.click(5, 5);
    await expect(page.getByTestId('credential-print-card')).toHaveCount(0);

    // Oyna yopilgach parol hech qayerda yo'q.
    await dialog.getByRole('button', { name: uzAccess.reveal.done, exact: true }).click();
    await expect(page.locator('body')).not.toContainText(password);
  });

  test('bir martalik parol: oxirgi 20 soniyada ogohlantiriladi, «Ochiq qoldirish» muddatni uzaytiradi, 5 daqiqadan keyin oyna o\'zi yopiladi', async ({ page }) => {
    await page.clock.install();
    await login(page, 'admin', 'Admin2026');
    const student = await findStudent(page, 'linkedNoCredentials');
    await openAccessTab(page, student.id);
    await page.getByRole('main').getByRole('button', { name: uzAccess.credentials.issue, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: uzAccess.issueDialog.submitIssue, exact: true }).click();
    const password = (await dialog.getByTestId('issued-password').innerText()).trim();
    const warning = dialog.getByTestId('reveal-expiring');

    // 4:30 o'tdi (30 soniya qoldi): hali ochiq, ogohlantirish yo'q.
    await page.clock.fastForward('04:30');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId('issued-password')).toHaveText(password);
    await expect(warning).toHaveCount(0);

    // 4:45 (15 soniya qoldi): ogohlantirish (role=alert), fokus «Ochiq qoldirish» tugmasida — bitta tugma bilan uzaytiriladi.
    await page.clock.fastForward('00:15');
    await expect(warning).toBeVisible();
    await expect(warning).toHaveAttribute('role', 'alert');
    const keepOpen = dialog.getByRole('button', { name: uzAccess.reveal.keepOpen });
    await expect(keepOpen).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(warning).toHaveCount(0);
    await expect(dialog.getByTestId('dialog-status')).toHaveText(/yana 5 daqiqa ochiq turadi/);
    await expect(dialog.getByRole('heading', { name: uzAccess.reveal.title })).toBeFocused();

    // Uzaytirishdan 4:45 keyin yana ogohlantiradi, lekin hali ochiq; parol o'zgarmagan.
    await page.clock.fastForward('04:45');
    await expect(warning).toBeVisible();
    await expect(dialog.getByTestId('issued-password')).toHaveText(password);

    // Muddat tugadi: oyna yopiladi, parol hech qayerda yo'q.
    await page.clock.fastForward('00:30');
    await expect(dialog).toBeHidden();
    await expect(page.getByText(uzAccess.reveal.expired)).toBeVisible();
    await expect(page.locator('body')).not.toContainText(password);
    expect(await storageDump(page)).not.toContain(password);
  });

  test('keshdagi boshqa o\'quvchi kartasiga o\'tilganda (Orqaga/Oldinga) ochiq oyna va parol holati saqlanmaydi', async ({ page }) => {
    await login(page, 'admin', 'Admin2026');
    const first = await findStudent(page, 'linkedNoCredentials');
    const second = await findStudent(page, 'linkedWithCredentials');
    const push = (id: string) =>
      page.evaluate((href) => (window as unknown as { next: { router: { push: (to: string) => void } } }).next.router.push(href), `/students/view?id=${id}&tab=access`);

    // Ikkinchi o'quvchi keshga tushadi, keyin birinchisiga dastur ichida o'tamiz (sahifa qayta yuklanmaydi).
    await openAccessTab(page, second.id);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(second.name);
    await push(first.id);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(first.name);
    await page.getByRole('main').getByRole('button', { name: uzAccess.credentials.issue, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: uzAccess.issueDialog.submitIssue, exact: true }).click();
    const password = (await dialog.getByTestId('issued-password').innerText()).trim();
    await expect(dialog).toContainText(first.name);

    // Orqaga (kesh): oyna va parol boshqa o'quvchi nomi ostida qolib ketmasligi kerak.
    await push(second.id);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(second.name);
    await expect(dialog).toBeHidden();
    await expect(page.locator('body')).not.toContainText(password);
    await expect(page.getByRole('main').getByTestId('credentials-details')).toBeVisible();
  });

  test('ulanmagan o\'quvchi: sababi tushuntiriladi (ota-ona avval ulashi kerak), berish tugmasi yo\'q; taklif kodi bor', async ({ page }) => {
    await login(page, 'admin', 'Admin2026');
    const student = await findStudent(page, 'unlinked');
    await openAccessTab(page, student.id);
    const main = page.getByRole('main');
    const note = main.getByTestId('credentials-not-linked');
    await expect(note).toContainText(uzAccess.credentials.notLinked.title);
    // 3 qadamli yo'l: kod ota-onaga → Parvoz Parents'da bog'laydi → shu yerda login/parol.
    await expect(note.getByRole('listitem')).toHaveText([
      uzAccess.credentials.notLinked.step1,
      uzAccess.credentials.notLinked.step2,
      uzAccess.credentials.notLinked.step3,
    ]);
    await expect(main.getByRole('button', { name: uzAccess.credentials.issue })).toHaveCount(0);
    await expect(main.getByRole('button', { name: uzAccess.credentials.reset })).toHaveCount(0);
    await expect(main.getByRole('button', { name: uzAccess.invite.create })).toBeVisible();
  });

  test('eskirgan ko\'rinish: «Berish» oynasi ochiq turganda kirish ma\'lumoti allaqachon berilgan — tiklash bajariladi, lekin qurilmalardan CHIQARILMAYDI', async ({ page }) => {
    await login(page, 'admin', 'Admin2026');
    const student = await findStudent(page, 'linkedNoCredentials');
    await openAccessTab(page, student.id);
    await page.getByRole('main').getByRole('button', { name: uzAccess.credentials.issue, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: uzAccess.issueDialog.issueTitle })).toBeVisible();

    // Boshqa tabda ota-ona shu o'quvchiga kirish ma'lumotini berib bo'ldi.
    const other = await page.context().newPage();
    await other.goto(url('/dashboard'));
    await expect(other.locator('main h1').first()).toBeVisible();
    await other.evaluate((id) => {
      const key = 'parvoz-school:db:v1';
      const db = JSON.parse(localStorage.getItem(key) ?? '{}') as { tables: { access: { credentials: unknown[] } } };
      db.tables.access.credentials.push({ studentId: id, login: 'ota.ona7', issuedBy: 'PARENT', issuedAt: '2026-11-05T10:00:00', mustChangePassword: false, lastLoginAt: null });
      localStorage.setItem(key, JSON.stringify(db));
    }, student.id);
    await expect.poll(async () => (await readDb(page)).tables.access.credentials.some((c) => c.studentId === student.id)).toBe(true);
    await other.close();

    await dialog.getByRole('button', { name: uzAccess.issueDialog.submitIssue, exact: true }).click();
    await expect(dialog.getByTestId('issued-login')).toHaveText('ota.ona7');

    // Backend birinchi berishni tiklash deb hisobladi, ammo `signOutDevices: false` yuborilgani uchun hech kim chiqarib yuborilmadi
    // (standart `true` ota-ona juftlagan qurilmani ham uzib yuborardi): audit'da «chiqarildi» varianti yo'q.
    const audit = (await readDb(page)).tables as unknown as { audit: Array<{ action: string; params?: { variant?: string } }> };
    const entry = audit.audit.filter((a) => a.action.startsWith('student.credential.')).at(-1);
    expect(entry?.action).toBe('student.credential.reset');
    expect(entry?.params?.variant).toBeUndefined();
  });

  test('NOT_LINKED (oyna ochiq turganda boshqa xodim ulanishni uzdi, ko\'rinish eskirgan): toast, oyna yopiladi, karta «ulanmagan» holatida', async ({ page }) => {
    await login(page, 'admin', 'Admin2026');
    const student = await findStudent(page, 'linkedNoCredentials');
    await openAccessTab(page, student.id);
    const main = page.getByRole('main');
    await main.getByRole('button', { name: uzAccess.credentials.issue, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Boshqa tab (bir xil brauzer): shu o'quvchining ulanishi uziladi.
    const other = await page.context().newPage();
    await other.goto(url('/dashboard'));
    await expect(other.locator('main h1').first()).toBeVisible();
    await other.evaluate((id) => {
      const key = 'parvoz-school:db:v1';
      const db = JSON.parse(localStorage.getItem(key) ?? '{}') as { tables: { access: { linkedStudentIds: string[] } } };
      db.tables.access.linkedStudentIds = db.tables.access.linkedStudentIds.filter((x) => x !== id);
      localStorage.setItem(key, JSON.stringify(db));
    }, student.id);
    // Yozuv bu tabning localStorage'ida ko'ringach darhol yuboramiz — karta hali yangilanishga ulgurmagan (eskirgan ko'rinish):
    // holatni `NOT_LINKED` xatosi yangilashi shart.
    await expect.poll(async () => (await readDb(page)).tables.access.linkedStudentIds.includes(student.id)).toBe(false);
    await other.close();

    await dialog.getByRole('button', { name: uzAccess.issueDialog.submitIssue, exact: true }).click();
    await expect(page.getByText(uzErrors.detail.NOT_LINKED).first()).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(main.getByTestId('credentials-not-linked')).toBeVisible();
    await expect(main.getByRole('button', { name: uzAccess.credentials.issue })).toHaveCount(0);
  });
});

test.describe('Taklif kodi', () => {
  test('sinf rahbari: kod yaratadi (3+3, muddat sanog\'i, ikki o\'rin), chop etish ko\'rinishi, tasdiq bilan yangilaydi; kirish ma\'lumotlari kartasi yo\'q', async ({ page }) => {
    await stubPrint(page);
    const errors = trackErrors(page);
    await login(page, 'sinf7a', 'Sinf2026');
    const student = await findStudent(page, 'linkedNoCredentials', 'cls-7a');
    await openAccessTab(page, student.id);
    const main = page.getByRole('main');

    await expect(main.getByRole('heading', { name: uzAccess.invite.title })).toBeVisible();
    // Sinf rahbarida `students.manage` yo'q — kirish ma'lumotlari kartasi ham, tiklash so'rovlari ham ko'rinmaydi.
    await expect(main.getByRole('heading', { name: uzAccess.credentials.title })).toHaveCount(0);
    await expect(main.getByTestId('recovery-card')).toHaveCount(0);

    await expect(main.getByText(uzAccess.invite.none.title)).toBeVisible();
    await main.getByRole('button', { name: uzAccess.invite.create }).click();
    const code = main.getByTestId('invite-code');
    await expect(code).toHaveText(/^\d{3} \d{3}$/);
    // «Kod yaratish» tugmasi yo'qoldi — fokus yangi kod ustiga o'tadi (ekran o'qish dasturi kodni o'qiydi), `body` ga emas.
    await expect(main.getByTestId('invite-code-tile')).toBeFocused();
    const first = (await code.innerText()).trim();
    // Qolgan vaqt hech qachon 24 soatdan oshmaydi (eskirgan soat bilan «24 soat 4 daq» ko'rinardi) va soat sekin yurgan holatda ham to'g'ri.
    await expect(main.getByTestId('invite-expiry')).toContainText(/(24 soat|23 soat \d{1,2} daq) qoldi/);
    const slots = main.getByRole('list', { name: uzAccess.invite.slotsLabel });
    await expect(slots.getByRole('listitem')).toHaveCount(2);
    await expect(slots).toContainText(`${uzAccess.invite.slot.student}: ${uzAccess.invite.slotState.pending}`);
    await expect(slots).toContainText(`${uzAccess.invite.slot.parent}: ${uzAccess.invite.slotState.pending}`);
    // Ekran o'qish dasturi uchun raqamlar alohida o'qiladi.
    const spoken = [...first.replace(' ', '')].join(' ');
    await expect(main.locator('.sr-only').filter({ hasText: spoken.slice(0, 5) })).toHaveCount(1);

    // Chop etish ko'rinishi.
    await main.getByRole('button', { name: uzAccess.invite.print }).click();
    await expect.poll(() => printCalls(page)).toBe(1);
    await page.emulateMedia({ media: 'print' });
    const card = page.getByTestId('invite-print-card');
    await expect(card).toBeVisible();
    await expect(card).toContainText(SCHOOL_NAME);
    await expect(card).toContainText(first);
    await expect(card).toContainText(student.name);
    await expect(card).toContainText(uzAccess.inviteCard.childTitle);
    await expect(card).toContainText(uzAccess.inviteCard.parentText);
    await expect(page.getByRole('main')).toBeHidden();
    await page.emulateMedia({ media: 'screen' });
    await expect(card).toBeHidden();
    await page.mouse.click(5, 5);
    await expect(page.getByTestId('invite-print-card')).toHaveCount(0);

    // Yangilash: avval bekor qilish (kod o'zgarmaydi), keyin tasdiq (yangi kod).
    const regenerate = main.getByRole('button', { name: uzAccess.invite.regenerate });
    await regenerate.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(uzAccess.invite.confirmText);
    await dialog.getByRole('button', { name: 'Bekor qilish' }).click();
    await expect(dialog).toBeHidden();
    await expect(regenerate).toBeFocused();
    await expect(code).toHaveText(first);

    await regenerate.click();
    await dialog.getByRole('button', { name: uzAccess.invite.confirm, exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(code).not.toHaveText(first);
    await expect(code).toHaveText(/^\d{3} \d{3}$/);

    // Baza: bitta faol kod (oldingisi yopilgan), audit kodni o'zini yozmaydi.
    const db = await readDb(page);
    const mine = db.tables.access.inviteCodes.filter((c) => c.studentId === student.id);
    expect(mine).toHaveLength(2);
    expect(mine.filter((c) => c.closedAt === null)).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test('«Kod yaratish» ni tez-tez bosish bitta kod yaratadi (yaratilgunicha tugma o\'chiq, natija darhol keshga yoziladi)', async ({ page }) => {
    await login(page, 'sinf7a', 'Sinf2026');
    const student = await findStudent(page, 'linkedNoCredentials', 'cls-7a');
    await openAccessTab(page, student.id);
    const main = page.getByRole('main');
    await main.getByRole('button', { name: uzAccess.invite.create }).dblclick();
    await expect(main.getByTestId('invite-code')).toBeVisible();
    // Yaratilgandan keyin ham eski «yopiq/bo'sh» holat ko'rinmaydi: tugma yo'q, kod bitta.
    await expect(main.getByRole('button', { name: uzAccess.invite.create })).toHaveCount(0);
    await expect(main.getByTestId('invite-code')).toHaveCount(1);
    const mine = (await readDb(page)).tables.access.inviteCodes.filter((c) => c.studentId === student.id);
    expect(mine).toHaveLength(1);
  });

  test('sinf rahbari boshqa sinf o\'quvchisining kartasida ham kod ololmaydi (ruxsat yo\'q)', async ({ page }) => {
    await login(page, 'sinf7a', 'Sinf2026');
    const student = await findStudent(page, 'unlinked', 'cls-8b');
    await page.goto(url(`/students/view?id=${student.id}&tab=access`));
    // O'quvchi kartasi o'zi doiradan tashqari — xato holati, kod tugmasi yo'q.
    await expect(page.getByRole('button', { name: uzAccess.invite.create })).toHaveCount(0);
    await expect(page.getByRole('main')).toContainText(uzErrors.FORBIDDEN);
  });

  test('tekshiruv kutayotgan o\'quvchi: kodda «Oʻquvchi: tekshiruvda», «Ota-ona: kutilmoqda» va so\'rovlar sahifasiga havola', async ({ page }) => {
    await login(page, 'admin', 'Admin2026');
    const { tables } = await readDb(page);
    // Ota-ona o'rni ham ishlatilgan kod yopiladi (kontrakt) — faol kod faqat ota-ona o'rni bo'sh bo'lganda.
    const open = tables.access.inviteCodes.find((c) => c.closedAt === null && c.studentUsedAt && tables.access.linkRequests.some((r) => r.studentId === c.studentId));
    expect(open).toBeTruthy();
    await openAccessTab(page, open?.studentId ?? '');
    const main = page.getByRole('main');
    const slots = main.getByRole('list', { name: uzAccess.invite.slotsLabel });
    await expect(slots).toContainText(`${uzAccess.invite.slot.student}: ${uzAccess.invite.slotState.review}`);
    await expect(slots).toContainText(`${uzAccess.invite.slot.parent}: ${uzAccess.invite.slotState.pending}`);
    await expect(main.getByTestId('invite-slot-student')).toHaveAttribute('data-state', 'review');
    await expect(main.getByTestId('invite-under-review')).toContainText(uzAccess.invite.underReview);
    await expect(main.getByRole('link', { name: uzAccess.invite.openRequests })).toHaveAttribute('href', /\/students\/link-requests\/?$/);
  });

  test('o\'quvchi o\'rni uch holatli: kutilmoqda → tekshiruvda → (xodim tasdiqlaydi) → tasdiqlandi; kod hali faol, ota-ona o\'rni bo\'sh', async ({ page }) => {
    await login(page, 'admin', 'Admin2026');
    const { tables } = await readDb(page);
    const open = tables.access.inviteCodes.find((c) => c.closedAt === null && c.studentUsedAt && !c.studentConfirmedAt && tables.access.linkRequests.some((r) => r.studentId === c.studentId && r.status === 'OPEN'));
    expect(open).toBeTruthy();
    const studentId = open?.studentId ?? '';
    await openAccessTab(page, studentId);
    const main = page.getByRole('main');
    await expect(main.getByTestId('invite-slot-student')).toHaveAttribute('data-state', 'review');

    // Havola orqali so'rovlar sahifasiga o'tib, aynan shu o'quvchining so'rovini tasdiqlaymiz.
    await main.getByRole('link', { name: uzAccess.invite.openRequests }).click();
    await expect(page).toHaveURL(/\/students\/link-requests\/?$/);
    const card = page.getByTestId('link-request').filter({ has: page.locator(`a[href$="id=${studentId}"]`) });
    await expect(card).toHaveCount(1);
    await card.getByRole('button', { name: uzLink.review.confirm, exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: uzLink.review.confirm, exact: true }).click();
    await expect(page.getByText(uzLink.toast.confirmed).first()).toBeVisible();
    await expect(card).toHaveCount(0);

    await openAccessTab(page, studentId);
    await expect(main.getByTestId('invite-slot-student')).toHaveAttribute('data-state', 'confirmed');
    await expect(main.getByRole('list', { name: uzAccess.invite.slotsLabel })).toContainText(`${uzAccess.invite.slot.student}: ${uzAccess.invite.slotState.confirmed}`);
    await expect(main.getByTestId('invite-slot-parent')).toHaveAttribute('data-state', 'pending');
    await expect(main.getByTestId('invite-under-review')).toHaveCount(0);
  });
});

test.describe('Arxivdagi o\'quvchi (K1: STUDENT_ARCHIVED, K2: arxivda kod yaratib bo\'lmaydi)', () => {
  test('arxivga olinsa: yangi kod va kirish ma\'lumotlari tugmalari yo\'qoladi, izoh ko\'rinadi; mavjud kod va login o\'qiladi', async ({ page }) => {
    await login(page, 'admin', 'Admin2026');
    const student = await findStudent(page, 'linkedWithCredentials');
    await openAccessTab(page, student.id);
    const main = page.getByRole('main');
    await main.getByRole('button', { name: uzAccess.invite.create, exact: true }).click();
    await expect(main.getByTestId('invite-code')).toBeVisible();
    const code = (await main.getByTestId('invite-code').innerText()).trim();
    await expect(main.getByRole('button', { name: uzAccess.invite.regenerate, exact: true })).toBeVisible();
    await expect(main.getByRole('button', { name: uzAccess.credentials.reset, exact: true })).toBeVisible();

    await archiveStudentInOtherTab(page, url('/dashboard'), student.id);

    await expect(main.getByRole('button', { name: uzAccess.invite.regenerate, exact: true })).toHaveCount(0);
    await expect(main.getByRole('button', { name: uzAccess.credentials.reset, exact: true })).toHaveCount(0);
    await expect(main.getByTestId('invite-archived')).toHaveText(uzAccess.archived.invite);
    await expect(main.getByTestId('credentials-archived')).toHaveText(uzAccess.archived.credentials);
    // O'qish mumkin (K1 §2, K2 §2): kod va login ko'rinadi.
    await expect(main.getByTestId('invite-code')).toHaveText(code);
    await expect(main.getByTestId('credentials-login')).toBeVisible();
  });

  test('STUDENT_ARCHIVED (kirish ma\'lumotlari oynasi ochiq turganda boshqa xodim arxivladi): toast, oyna yopiladi, tugmalar yo\'qoladi', async ({ page }) => {
    await login(page, 'admin', 'Admin2026');
    const student = await findStudent(page, 'linkedNoCredentials');
    await openAccessTab(page, student.id);
    const main = page.getByRole('main');
    await main.getByRole('button', { name: uzAccess.credentials.issue, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: uzAccess.issueDialog.issueTitle })).toBeVisible();

    await archiveStudentInOtherTab(page, url('/dashboard'), student.id);
    await dialog.getByRole('button', { name: uzAccess.issueDialog.submitIssue, exact: true }).click();

    await expect(page.getByText(uzErrors.detail.STUDENT_ARCHIVED).first()).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(main.getByRole('button', { name: uzAccess.credentials.issue, exact: true })).toHaveCount(0);
    await expect(main.getByTestId('credentials-not-linked')).toHaveCount(0);
    expect((await readDb(page)).tables.access.credentials.some((c) => c.studentId === student.id)).toBe(false);
  });

  test('STUDENT_ARCHIVED (yangi kod tasdig\'i ochiq turganda arxivlandi): toast, eski kod o\'z joyida, "Yangi kod" tugmasi yo\'qoladi', async ({ page }) => {
    await login(page, 'admin', 'Admin2026');
    const student = await findStudent(page, 'linkedNoCredentials');
    await openAccessTab(page, student.id);
    const main = page.getByRole('main');
    await main.getByRole('button', { name: uzAccess.invite.create, exact: true }).click();
    await expect(main.getByTestId('invite-code')).toBeVisible();
    const code = (await main.getByTestId('invite-code').innerText()).trim();
    await main.getByRole('button', { name: uzAccess.invite.regenerate, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: uzAccess.invite.confirmTitle })).toBeVisible();

    await archiveStudentInOtherTab(page, url('/dashboard'), student.id);
    await dialog.getByRole('button', { name: uzAccess.invite.confirm, exact: true }).click();

    await expect(page.getByText(uzErrors.detail.STUDENT_ARCHIVED).first()).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(main.getByTestId('invite-code')).toHaveText(code);
    await expect(main.getByRole('button', { name: uzAccess.invite.regenerate, exact: true })).toHaveCount(0);
    const mine = (await readDb(page)).tables.access.inviteCodes.filter((c) => c.studentId === student.id);
    expect(mine).toHaveLength(1);
  });
});

test.describe('Audit jurnali (K1 / K2 amallari)', () => {
  test('kod yaratish va kirish ma\'lumotlarini berish: o\'zbekcha va ruscha matn, amal kaliti; kod va parol yozilmaydi', async ({ page }) => {
    await login(page, 'admin', 'Admin2026');
    const student = await findStudent(page, 'linkedNoCredentials');
    await openAccessTab(page, student.id);
    const main = page.getByRole('main');
    await main.getByRole('button', { name: uzAccess.invite.create, exact: true }).click();
    await expect(main.getByTestId('invite-code')).toBeVisible();
    const code = (await main.getByTestId('invite-code').innerText()).replace(/\s+/g, '');
    await main.getByRole('button', { name: uzAccess.credentials.issue, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: uzAccess.issueDialog.submitIssue, exact: true }).click();
    const password = (await dialog.getByTestId('issued-password').innerText()).trim();
    await dialog.getByRole('button', { name: uzAccess.reveal.done, exact: true }).click();

    await page.goto(url('/audit'));
    const audit = page.getByRole('main');
    await expect(audit.getByText(`${student.name}: oʻquvchi kodi yaratildi`)).toBeVisible();
    await expect(audit.getByText(`${student.name}: Parvoz kirish maʼlumotlari berildi`)).toBeVisible();
    await expect(audit.locator('code', { hasText: /^student\.inviteCode$/ }).first()).toBeVisible();
    await expect(audit.locator('code', { hasText: /^student\.credential\.issue$/ }).first()).toBeVisible();
    await expect(audit).not.toContainText(password);
    await expect(audit).not.toContainText(code);

    await page.getByRole('button', { name: 'RU', exact: true }).click();
    await expect(audit.getByText(`${student.name}: создан код ученика`)).toBeVisible();
    await expect(audit.getByText(`${student.name}: выданы данные для входа в Parvoz`)).toBeVisible();
  });
});

test.describe('Parol tiklash so\'rovlari', () => {
  test('rad etish: tasdiq oynasi, so\'rov yo\'qoladi, parol/login o\'zgarmaydi', async ({ page }) => {
    const errors = trackErrors(page);
    await login(page, 'admin', 'Admin2026');
    const student = await findStudent(page, 'openRecovery');
    const before = (await readDb(page)).tables.access.credentials.find((c) => c.studentId === student.id);
    await openAccessTab(page, student.id);
    const main = page.getByRole('main');
    const card = main.getByTestId('recovery-card');
    await expect(card).toBeVisible();
    await expect(card.getByRole('heading', { name: new RegExp(uzAccess.recovery.title) })).toBeVisible();
    await expect(card.getByTestId('recovery-request')).toHaveCount(1);
    await expect(card.getByTestId('recovery-request')).toContainText(/Soʻrov: .+/);
    // Bir xil nomli tugmalar qaysi so'rovga tegishli ekanini ekran o'qish dasturi ham biladi (aria-describedby).
    for (const name of [uzAccess.recovery.reject, uzAccess.recovery.reset]) {
      await expect(card.getByRole('button', { name, exact: true })).toHaveAccessibleDescription(/Soʻrov: .+/);
    }
    // Yaroqli HTML: nishon (div) abzats yoki sarlavha ichida emas.
    expect(await card.evaluate((el) => el.querySelectorAll('p div, h2 div').length)).toBe(0);

    await card.getByRole('button', { name: uzAccess.recovery.reject, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: uzAccess.recovery.rejectTitle })).toBeVisible();
    await expect(dialog).toContainText(uzAccess.recovery.rejectText);
    await dialog.getByRole('button', { name: uzAccess.recovery.reject, exact: true }).click();

    await expect(page.getByText(uzAccess.recovery.rejected).first()).toBeVisible();
    await expect(card).toHaveCount(0);
    const after = (await readDb(page)).tables.access;
    expect(after.recoveryRequests.find((r) => r.studentId === student.id)?.status).toBe('REJECTED');
    expect(after.credentials.find((c) => c.studentId === student.id)).toEqual(before);
    expect(errors).toEqual([]);
  });

  test('«Parolni tiklash»: tiklash oynasi ochiladi, bajarilgach so\'rov hal bo\'ladi (RESTORED)', async ({ page }) => {
    await login(page, 'direktor', 'Direktor2026');
    // Direktorda `students.manage` bor — tiklash so'rovi kartada ko'rinadi (bildirishnoma esa kontraktga ko'ra adminga boradi).
    const student = await findStudent(page, 'openRecovery');
    await openAccessTab(page, student.id);
    const main = page.getByRole('main');
    const card = main.getByTestId('recovery-card');
    await card.getByRole('button', { name: uzAccess.recovery.reset, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: uzAccess.issueDialog.resetTitle })).toBeVisible();
    await dialog.getByRole('button', { name: uzAccess.issueDialog.submitReset, exact: true }).click();
    await expect(dialog.getByTestId('issued-password')).toHaveText(PASSWORD);
    await dialog.getByRole('button', { name: uzAccess.reveal.done, exact: true }).click();
    await expect(card).toHaveCount(0);
    expect((await readDb(page)).tables.access.recoveryRequests.find((r) => r.studentId === student.id)?.status).toBe('RESTORED');
  });
});

test.describe('Chuqur havola', () => {
  test('sahifa allaqachon ochiq: /students ichida ?search= ga o\'tilsa filtr yangilanadi, parametr olib tashlansa tozalanadi', async ({ page }) => {
    await login(page, 'admin', 'Admin2026');
    const student = await findStudent(page, 'openRecovery');
    const push = (href: string) => page.evaluate((to) => (window as unknown as { next: { router: { push: (to: string) => void } } }).next.router.push(to), href);

    await page.goto(url('/students'));
    const search = page.getByRole('textbox', { name: 'Qidirish' });
    await expect(search).toHaveValue('');
    await expect(page.getByRole('main').getByText(student.name, { exact: true })).toHaveCount(0);

    // Bildirishnomadan (backend `href` bermaganda) shu sahifaning o'ziga o'tish.
    await push(`/students?search=${encodeURIComponent(student.name)}`);
    await expect(search).toHaveValue(student.name);
    await expect(page.getByRole('main').getByText(student.name, { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('main').getByRole('row')).toHaveCount(2);

    await push('/students');
    await expect(search).toHaveValue('');
    expect(await page.getByRole('main').getByRole('row').count()).toBeGreaterThan(5);
  });

  test('/students?search=… qidiruvni oldindan to\'ldiradi (parol tiklash bildirishnomasidan o\'tish)', async ({ page }) => {
    await login(page, 'admin', 'Admin2026');
    const student = await findStudent(page, 'openRecovery');
    await page.goto(url(`/students?search=${encodeURIComponent(student.name)}`));
    await expect(page.getByRole('textbox', { name: 'Qidirish' })).toHaveValue(student.name);
    await expect(page.getByRole('main').getByText(student.name, { exact: true }).first()).toBeVisible();
  });
});

test.describe('Rollar va til', () => {
  test('psixolog «Kirish» tabini ko\'rmaydi; ?tab=access profilga qaytadi', async ({ page }) => {
    await login(page, 'psixolog', 'Psixolog2026');
    const { tables } = await readDb(page);
    const id = tables.students[0]?.id ?? '';
    await page.goto(url(`/students/view?id=${id}&tab=access`));
    await expect(page.getByRole('tab', { name: 'Profil' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab', { name: 'Kirish' })).toHaveCount(0);
  });

  test('ruscha interfeys: sarlavhalar, tugmalar va kod kartasi tarjima qilingan', async ({ page }) => {
    await login(page, 'admin', 'Admin2026');
    const student = await findStudent(page, 'linkedNoCredentials');
    await openAccessTab(page, student.id);
    await page.getByRole('button', { name: 'RU', exact: true }).click();
    const main = page.getByRole('main');
    await expect(page.getByRole('tab', { name: 'Вход' })).toHaveAttribute('aria-selected', 'true');
    await expect(main.getByRole('heading', { name: ruAccess.credentials.title })).toBeVisible();
    await expect(main.getByRole('heading', { name: ruAccess.invite.title })).toBeVisible();
    await main.getByRole('button', { name: ruAccess.invite.create }).click();
    await expect(main.getByTestId('invite-expiry')).toContainText(/Осталось (24 ч|23 ч \d{1,2} мин)/);
    await expect(main.getByRole('list', { name: ruAccess.invite.slotsLabel })).toContainText(`${ruAccess.invite.slot.parent}: ${ruAccess.invite.slotState.pending}`);
    await main.getByRole('button', { name: ruAccess.credentials.issue, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: ruAccess.issueDialog.issueTitle })).toBeVisible();
    await dialog.getByRole('button', { name: ruAccess.issueDialog.submitIssue, exact: true }).click();
    await expect(dialog.getByRole('heading', { name: ruAccess.reveal.title })).toBeVisible();
    await expect(dialog.getByRole('note')).toContainText('окно закроется само через 5 мин');
    await expect(dialog.getByRole('heading', { name: ruAccess.reveal.title })).toBeFocused();
  });
});

test.describe('390px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('«Kirish» tabi ekranga sig\'adi: tiklash so\'rovi, taklif kodi va kirish ma\'lumotlari', async ({ page }) => {
    await login(page, 'admin', 'Admin2026');
    const student = await findStudent(page, 'openRecovery');
    await openAccessTab(page, student.id);
    const main = page.getByRole('main');
    const recovery = main.getByTestId('recovery-card');
    await expect(recovery).toBeVisible();
    await main.getByRole('button', { name: uzAccess.invite.create }).click();
    await expect(main.getByTestId('invite-code')).toBeVisible();
    await expect(main.getByTestId('credentials-details')).toBeVisible();
    for (const name of [uzAccess.recovery.reject, uzAccess.recovery.reset]) {
      const box = await recovery.getByRole('button', { name, exact: true }).boundingBox();
      expect(box, name).not.toBeNull();
      expect((box?.x ?? 0) + (box?.width ?? 0), name).toBeLessThanOrEqual(390);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});
