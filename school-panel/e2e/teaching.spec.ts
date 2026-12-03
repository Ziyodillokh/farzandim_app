import { expect, type Page, test } from '@playwright/test';

import { auth as uzAuth } from '../src/i18n/uz/auth';
import { common as uzCommon } from '../src/i18n/uz/common';
import { errors as uzErrors } from '../src/i18n/uz/errors';
import { staff as uzStaff } from '../src/i18n/uz/staff';
import { teaching as uz } from '../src/i18n/uz/teaching';
import { login, trackErrors, url } from './helpers';

const SHOTS = process.env.SHOTS_DIR;

/** «Yuklama qo'shish» oynasi: o'qituvchi, sinf, fan va ixtiyoriy guruh. */
async function fillAssignment(page: Page, teacher: string, className: string, subject: string, group?: string): Promise<void> {
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: uz.form.createTitle })).toBeVisible();
  await dialog.getByRole('combobox', { name: uz.form.teacher }).click();
  await page.getByRole('option', { name: teacher }).click();
  await dialog.getByRole('combobox', { name: uz.form.class }).click();
  await page.getByRole('option', { name: className, exact: true }).click();
  await dialog.getByRole('combobox', { name: uz.form.subject }).click();
  await page.getByRole('option', { name: subject, exact: true }).click();
  if (group) await dialog.getByLabel(uz.form.group).fill(group);
  await dialog.getByRole('button', { name: uz.form.submit, exact: true }).click();
}

const rowOf = (page: Page, ...texts: string[]) => texts.reduce((rows, text) => rows.filter({ hasText: text }), page.getByRole('row'));

test('direktor: «Dars yuklamasi» — qo\'shish, takror, fanni belgilash va yakunlash', async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, 'direktor', 'Direktor2026');
  await page.getByRole('navigation', { name: 'main' }).getByRole('link', { name: uz.title, exact: true }).click();
  await page.waitForURL(/\/school\/teaching\/?$/);
  await expect(page.getByRole('heading', { name: uz.title })).toBeVisible();
  await expect(page.getByText(uz.subtitle)).toBeVisible();

  // Seed: 7-A rahbari 7-B da matematika o'qitadi.
  const seeded = rowOf(page, 'Rasulova Malika', '7-B');
  await expect(seeded).toContainText('Matematika');
  await expect(seeded).toContainText(uz.homeroomHint);
  await expect(seeded).toContainText(uz.status.active);

  // Qo'shish: birinchi fan o'qituvchisi (sinf rahbari emas) → 8-A, Fizika, 1-guruh.
  await page.getByRole('button', { name: uz.add }).first().click();
  await page.getByRole('dialog').getByRole('combobox', { name: uz.form.teacher }).click();
  const teacher = (await page.getByRole('option').filter({ hasNotText: uz.homeroomHint }).first().innerText()).trim();
  await page.keyboard.press('Escape');
  await fillAssignment(page, teacher, '8-A', 'Fizika', '1-guruh');
  await expect(page.getByText(uz.toast.created)).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();
  const added = rowOf(page, teacher, '8-A');
  await expect(added).toContainText('Fizika');
  await expect(added).toContainText('1-guruh');
  await expect(added).toContainText(uz.status.active);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/teaching-list.png` });

  // Takror (katta-kichik harfsiz guruh) — 409, aniq xabar; oyna ochiq qoladi.
  await page.getByRole('button', { name: uz.add }).first().click();
  await fillAssignment(page, teacher, '8-A', 'Fizika', '1-GURUH');
  await expect(page.getByText(uzErrors.detail.TEACHING_DUPLICATE)).toBeVisible();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: uzCommon.cancel }).click();
  await expect(page.getByRole('dialog')).toBeHidden();

  // «Fan belgilanmagan» qator — xodim formasida sinf qo'shilganda (o'tish qoidasi). Forma sinflari yuklamadan (8-A bor).
  await page.goto(url('/staff'));
  await page.getByRole('textbox', { name: uzCommon.search }).fill(teacher);
  const staffRow = rowOf(page, teacher);
  await expect(staffRow).toHaveCount(1);
  await expect(staffRow).toContainText('8-A');
  await staffRow.getByRole('button', { name: uzStaff.actions.menu }).click();
  await page.getByRole('menuitem', { name: uzCommon.edit }).click();
  const form = page.getByRole('dialog');
  const classes = form.getByRole('group', { name: uzStaff.form.classes });
  await expect(classes.getByRole('button', { name: '8-A', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await classes.getByRole('button', { name: '9-A', exact: true }).click();
  await form.getByRole('button', { name: uzCommon.save, exact: true }).click();
  await expect(form).toBeHidden();

  await page.goto(url('/teaching'));
  const blank = rowOf(page, teacher, '9-A');
  await expect(blank).toContainText(uz.noSubject);
  await expect(page.getByRole('status').filter({ hasText: /fan belgilanmagan/ })).toBeVisible();
  // Formani saqlash sahifadagi 8-A yuklamasini o'chirmadi.
  await expect(added).toContainText(uz.status.active);

  await blank.getByRole('button', { name: uz.columns.actions }).click();
  await page.getByRole('menuitem', { name: uz.actions.setSubject }).click();
  const edit = page.getByRole('dialog');
  await expect(edit.getByRole('heading', { name: uz.form.setSubjectTitle })).toBeVisible();
  await edit.getByRole('button', { name: uzCommon.save, exact: true }).click();
  await expect(edit.getByText(uzErrors.form.required)).toBeVisible();
  await edit.getByRole('combobox', { name: uz.form.subject }).click();
  await page.getByRole('option', { name: 'Kimyo', exact: true }).click();
  await edit.getByRole('button', { name: uzCommon.save, exact: true }).click();
  await expect(page.getByText(uz.toast.updated)).toBeVisible();
  await expect(blank).toContainText('Kimyo');
  await expect(blank).not.toContainText(uz.noSubject);

  // Yakunlash: tasdiqlash → oxirgi kun kecha, standart ro'yxatdan chiqadi.
  const end = async (row: ReturnType<typeof rowOf>, who: string) => {
    await row.getByRole('button', { name: uz.columns.actions }).click();
    await page.getByRole('menuitem', { name: uz.actions.end }).click();
    const confirm = page.getByRole('dialog');
    await expect(confirm.getByRole('heading', { name: uz.end.title })).toBeVisible();
    await expect(confirm).toContainText(who);
    await confirm.getByRole('button', { name: uz.end.confirm, exact: true }).click();
    await expect(confirm).toBeHidden();
    await expect(row).toHaveCount(0);
  };
  // O'quv yili boshidan amaldagi yuklama → «Tugagan <kecha>»; bugun qo'shilgani → boshlanmasdan «Bekor qilingan».
  await end(seeded, 'Rasulova Malika');
  await expect(page.getByText(uz.toast.ended).first()).toBeVisible();
  await end(added, teacher);

  await page.getByRole('switch', { name: uz.filters.showEnded }).click();
  const ended = rowOf(page, 'Rasulova Malika', '7-B');
  await expect(ended).toContainText(/Tugagan \d{2}\.\d{2}\.\d{4}/);
  await expect(ended.getByRole('button', { name: uz.columns.actions })).toHaveCount(0);
  const cancelled = rowOf(page, teacher, '8-A');
  await expect(cancelled).toContainText(uz.status.cancelled);
  await expect(cancelled.getByRole('button', { name: uz.columns.actions })).toHaveCount(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/teaching-ended.png` });

  // Filtr: faqat 9-A.
  await page.getByRole('combobox', { name: uz.filters.class }).click();
  await page.getByRole('option', { name: '9-A', exact: true }).click();
  await expect(rowOf(page, teacher, '9-A')).toBeVisible();
  // Filtrdan keyin faqat 9-A qatorlari (demo'da 9-A da dars beradigan boshqa o'qituvchilar ham bor).
  for (const row of await page.locator('tbody tr').all()) await expect(row).toContainText('9-A');
  expect(errors).toEqual([]);
});

test('sinf rahbari (sinf7a): menyuda «Dars yuklamasi» yo\'q, /teaching — «Ruxsat yo\'q»', async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, 'sinf7a', 'Sinf2026');
  const nav = page.getByRole('navigation', { name: 'main' });
  await expect(nav.getByRole('link', { name: 'Dars jadvali', exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: uz.title, exact: true })).toHaveCount(0);
  await page.goto(url('/teaching'));
  await expect(page.locator('main h1').first()).toHaveText(uzAuth.forbiddenTitle);
  await expect(page.getByRole('button', { name: uz.add })).toHaveCount(0);
  expect(errors).toEqual([]);
});
