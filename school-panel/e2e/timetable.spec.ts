import { expect, test } from '@playwright/test';

import { login, trackErrors, url } from './helpers';

/** 7-A (1-smena): shanba kuni 5-dars — bu katak jadvalning chekkasida, nusxalashdan keyin ham bor. */
const EMPTY_CELL = '[data-cell="6:5"]';

test('sinf rahbari: dars jadvalini tahrirlaydi, nusxalaydi, saqlaydi; chiqishda ogohlantiriladi', async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, 'sinf7a', 'Sinf2026');
  await page.goto(url('/timetable'));

  const grid = page.getByRole('grid');
  await expect(grid).toBeVisible();
  await expect(page.getByText('Hammasi saqlangan')).toBeVisible();

  // Klaviatura: strelka bilan qo'shni katakka o'tadi.
  await page.locator('[data-cell="1:1"]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-cell="2:1"]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[data-cell="2:2"]')).toBeFocused();

  // Dushanbani boshqa kunlarga nusxalash: Chorshanba 1-dars fani Dushanbanikidek bo'ladi. (O'qituvchi qatori farq qilishi
  // mumkin: saqlangan katakda — aniqlangan o'qituvchi, nusxada — jadvaldagi ism, saqlangandan keyin aniqlanadi.)
  const mondayFirst = (await page.locator('[data-cell="1:1"]').getAttribute('aria-label')) ?? '';
  const mondayContent = mondayFirst.slice(mondayFirst.indexOf('): ') + 3);
  const mondaySubject = mondayContent.split(',')[0] ?? '';
  await page.getByRole('button', { name: 'Kunni nusxalash' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Nusxalash' }).click();
  await expect(page.locator('[data-cell="3:1"]')).toHaveAttribute('aria-label', new RegExp(`\\): ${mondaySubject.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(,|$)`));

  // Ro'yxat ostidagi «Yangi fan qo'shish» — maktab fani qo'shiladi va katakda darhol tanlanadi; + xona.
  await page.locator(EMPTY_CELL).click();
  const dialog = page.getByRole('dialog').filter({ has: page.getByLabel(/Xona/) });
  await dialog.getByRole('combobox', { name: 'Fan' }).click();
  await page.getByRole('option', { name: /Yangi fan qo/ }).click();
  const newSubject = page.getByRole('dialog', { name: 'Yangi fan', exact: true });
  await newSubject.getByLabel('Fan nomi').fill('Shaxmat toʻgaragi');
  await newSubject.getByRole('button', { name: /^Qo.shish$/ }).click();
  await expect(newSubject).toBeHidden();
  await expect(dialog.getByRole('combobox', { name: 'Fan' })).toContainText('Shaxmat');
  await dialog.getByLabel(/Xona/).fill('Kab. 12');
  await dialog.getByRole('button', { name: /Qo.llash/ }).click();
  await expect(page.locator(EMPTY_CELL)).toContainText('Shaxmat');
  await expect(page.getByText(/Saqlanmagan o.zgarishlar bor/)).toBeVisible();

  // Menyu orqali chiqish — tasdiq so'raladi; «Bekor qilish» sahifada qoldiradi.
  await page.getByRole('link', { name: 'Sinflar', exact: true }).click();
  const leave = page.getByRole('dialog');
  await expect(leave.getByRole('heading', { name: /Saqlanmagan/ })).toBeVisible();
  await leave.getByRole('button', { name: 'Bekor qilish' }).click();
  await expect(page).toHaveURL(/\/school\/timetable\/?$/);
  await expect(page.locator(EMPTY_CELL)).toContainText('Shaxmat');

  // Saqlash va qayta yuklaganda saqlanib qolishi.
  await page.getByRole('button', { name: 'Saqlash' }).click();
  await expect(page.getByText('Dars jadvali saqlandi')).toBeVisible();
  await expect(page.getByText('Hammasi saqlangan')).toBeVisible();
  await page.reload();
  await expect(page.locator(EMPTY_CELL)).toContainText('Shaxmat');
  await expect(page.locator('[data-cell="3:1"]')).toContainText(mondaySubject);
  expect(errors).toEqual([]);
});

test('direktor: har qanday sinfni tanlaydi; o\'zgarmagan jadvalda chiqish ogohlantirmaydi', async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, 'direktor', 'Direktor2026');
  await page.goto(url('/timetable'));
  await expect(page.getByRole('grid')).toBeVisible();
  await page.getByRole('combobox', { name: 'Sinf' }).click();
  await page.getByRole('option', { name: '9-B' }).click();
  await expect(page.getByRole('grid')).toHaveAttribute('aria-label', /9-B/);
  await page.getByRole('link', { name: 'Sinflar', exact: true }).click();
  await expect(page).toHaveURL(/\/school\/classes\/?$/);
  expect(errors).toEqual([]);
});

test("direktor: fan tanlansa — shu fan o'qituvchilari; boshqa o'qituvchi tanlansa, saqlashda «Dars yuklamasi»ga o'zi qo'shiladi", async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, 'direktor', 'Direktor2026');
  await page.goto(url('/timetable'));
  await page.getByRole('combobox', { name: 'Sinf' }).click();
  await page.getByRole('option', { name: '9-B' }).click();
  await expect(page.getByRole('grid')).toHaveAttribute('aria-label', /9-B/);

  await page.locator('[data-cell="1:1"]').click();
  const dialog = page.getByRole('dialog').filter({ has: page.getByLabel(/Xona/) });
  await dialog.getByRole('combobox', { name: 'Fan' }).click();
  await page.getByRole('option', { name: 'Fizika', exact: true }).click();
  await expect(dialog.getByText(/Dars yuklamasi.+o.zi qo.shiladi/)).toBeVisible();

  const teacherSelect = dialog.getByRole('combobox', { name: /O.qituvchi/ });
  await teacherSelect.click();
  await expect(page.getByRole('group').filter({ hasText: /Shu fan o.qituvchilari/ })).toBeVisible();
  await page.getByRole('group').filter({ hasText: /Boshqa o.qituvchilar/ }).getByRole('option').first().click();
  const teacher = (await teacherSelect.innerText()).trim();
  expect(teacher.length).toBeGreaterThan(3);
  await dialog.getByRole('button', { name: /Qo.llash/ }).click();
  await expect(page.locator('[data-cell="1:1"]')).toContainText('Fizika');

  await page.getByRole('button', { name: 'Saqlash' }).click();
  await expect(page.getByText(/Dars yuklamasi yangilandi: 1 ta qo.shildi/)).toBeVisible();
  await expect(page.getByText('Hammasi saqlangan')).toBeVisible();
  await expect(page.locator('[data-cell="1:1"]')).toContainText(teacher.split(' ')[0] ?? teacher);

  await page.goto(url('/teaching'));
  const row = page.getByRole('row').filter({ hasText: teacher }).filter({ hasText: '9-B' });
  await expect(row).toContainText('Fizika');
  expect(errors).toEqual([]);
});

test("direktor: boshqa sinf jadvalini 1:1 ko'chiradi (fan, xona, o'qituvchi) va saqlaydi", async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, 'direktor', 'Direktor2026');
  await page.goto(url('/timetable'));
  await page.getByRole('combobox', { name: 'Sinf' }).click();
  await page.getByRole('option', { name: '7-A', exact: true }).click();
  await expect(page.getByRole('grid')).toHaveAttribute('aria-label', /7-A/);
  const sourceCells = await page.locator('[data-cell]').evaluateAll((cells) => cells.map((c) => [c.getAttribute('data-cell'), c.getAttribute('aria-label')?.replace(/^[^)]*\)/, '')]));

  await page.getByRole('combobox', { name: 'Sinf' }).click();
  await page.getByRole('option', { name: '7-B', exact: true }).click();
  await expect(page.getByRole('grid')).toHaveAttribute('aria-label', /7-B/);
  await page.getByRole('button', { name: 'Sinfdan nusxalash' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox', { name: 'Qaysi sinfdan' }).click();
  await page.getByRole('option', { name: '7-A', exact: true }).click();
  await expect(dialog.getByText(/7-A: \d+ ta dars ko.chiriladi/)).toBeVisible();
  await dialog.getByRole('button', { name: /^Ko.chirish$/ }).click();
  await expect(page.getByText(/7-A jadvali ko.chirildi/)).toBeVisible();

  const copied = await page.locator('[data-cell]').evaluateAll((cells) => cells.map((c) => [c.getAttribute('data-cell'), c.getAttribute('aria-label')?.replace(/^[^)]*\)/, '')]));
  expect(copied).toEqual(sourceCells);
  await page.getByRole('button', { name: 'Saqlash' }).click();
  await expect(page.getByText('Dars jadvali saqlandi')).toBeVisible();
  await expect(page.getByText('Hammasi saqlangan')).toBeVisible();
  expect(errors).toEqual([]);
});
