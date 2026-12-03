import { expect, test } from '@playwright/test';

import { login, trackErrors, url } from './helpers';

test('sinf rahbari: yozma vazifa beradi (tekshiruv xatolari bilan)', async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, 'sinf7a', 'Sinf2026');
  await page.goto(url('/learning'));
  await page.getByRole('tab', { name: 'Topshiriqlar' }).click();
  await page.getByRole('button', { name: 'Topshiriq berish' }).click();

  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Yozma vazifa' }).click();
  // Doira — rahbarlik sinfi (7-A) va dars yuklamasi sinfi (7-B, matematika): ikkalasi oldindan tanlangan; bu vazifa faqat 7-A ga.
  await expect(dialog.getByRole('checkbox', { name: '7-A' })).toBeChecked();
  await dialog.getByRole('checkbox', { name: '7-B' }).click();
  await expect(dialog.getByRole('checkbox', { name: '7-B' })).not.toBeChecked();
  // Sarlavhasiz yuborib bo'lmaydi; vaqt 1–240 oralig'ida.
  await dialog.getByLabel(/Taxminiy vaqt/).fill('241');
  await dialog.getByRole('button', { name: 'Topshiriq berish' }).click();
  await expect(dialog.getByText('Majburiy maydon')).toBeVisible();
  await expect(dialog.getByText(/Vaqt 1 dan 240/).first()).toBeVisible();

  await dialog.getByLabel('Vazifa nomi').fill('Tabiat: kuzgi o\'zgarishlar kuzatuvi');
  await dialog.getByLabel(/Ko.rsatma/).fill('Daftarga 5 ta gap yozing va suratga oling.');
  await dialog.getByLabel(/Taxminiy vaqt/).fill('20');
  await dialog.getByRole('button', { name: 'Topshiriq berish' }).click();
  await expect(page.getByText('Topshiriq berildi')).toBeVisible();

  const row = page.getByRole('row').filter({ hasText: 'Tabiat: kuzgi' });
  await expect(row).toContainText('Yozma vazifa');
  await expect(row).toContainText('~20 daq');
  await expect(row).toContainText('/ 27 topshirdi');
  expect(errors).toEqual([]);
});

test('sinf rahbari: topshirilgan ishni ko\'radi, rasmlarni kattalashtiradi, qaytaradi va qabul qiladi', async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, 'sinf7a', 'Sinf2026');
  await page.goto(url('/learning'));
  await page.getByRole('tab', { name: 'Topshiriqlar' }).click();
  await page.getByRole('button', { name: /Topshiriqlar: Ona tili/ }).click();

  const sheet = page.getByRole('dialog').first();
  await expect(sheet.getByRole('heading', { name: /Mening Vatanim/ })).toBeVisible();
  // Ma'lumot yuklanmaguncha («Jami» 0) kutamiz — keyin sanoqlarni o'qiymiz.
  await expect(sheet.getByText('Jami', { exact: true }).locator('xpath=following-sibling::dd')).not.toHaveText('0');
  const pendingBefore = Number(await sheet.getByText('Tekshirilmagan', { exact: true }).locator('xpath=following-sibling::dd').innerText());
  expect(pendingBefore).toBeGreaterThan(1);

  // Faqat «Yuborildi» holatidagilar; ≥ 2 rasmi borini tanlaymiz.
  await sheet.getByRole('button', { name: 'Yuborildi', exact: true }).click();
  const target = sheet.getByRole('row').filter({ hasText: /[23] ta rasm/ }).first();
  const studentName = (await target.getByRole('cell').first().innerText()).trim();
  await target.getByRole('button', { name: /Ochish/ }).click();

  const drawer = page.getByRole('dialog').last();
  await expect(drawer.getByRole('heading', { name: studentName })).toBeVisible();

  // Rasmni kattalashtirish va strelka bilan almashtirish; Esc yopadi.
  await drawer.getByRole('button', { name: /Rasmni kattalashtirish: 1/ }).click();
  const lightbox = page.getByRole('dialog').last();
  await expect(lightbox.getByRole('heading', { name: /1 \/ [23]-rasm/ })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(lightbox.getByRole('heading', { name: /2 \/ [23]-rasm/ })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(lightbox.getByRole('heading', { name: /1 \/ [23]-rasm/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: /-rasm/ })).toHaveCount(0);

  // Izohsiz qaytarib bo'lmaydi.
  await drawer.getByRole('button', { name: 'Qaytarish' }).click();
  await expect(drawer.getByRole('alert')).toContainText('Qaytarish uchun izoh yozing');
  await expect(drawer.getByRole('button', { name: 'Qabul qilish' })).toBeEnabled();

  // Izoh bilan qaytarish — holat darhol yangilanadi.
  await drawer.getByRole('textbox', { name: 'Izoh', exact: true }).fill('Rasm xira, qayta suratga oling.');
  await drawer.getByRole('button', { name: 'Qaytarish' }).click();
  await expect(page.getByText('Ish qaytarildi')).toBeVisible();
  await expect(drawer.getByText('Qaytarildi', { exact: true })).toBeVisible();

  // Qabul qilish ham mumkin (qayta tekshirish) — tekshirilmaganlar soni kamayadi.
  await drawer.getByRole('button', { name: 'Qabul qilish' }).click();
  await expect(page.getByText('Ish qabul qilindi')).toBeVisible();
  await expect(drawer.getByText('Qabul qilindi', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet.getByText('Tekshirilmagan', { exact: true }).locator('xpath=following-sibling::dd')).toHaveText(String(pendingBefore - 1));
  expect(errors).toEqual([]);
});

test('direktor: barcha sinflar topshiriqlarini ko\'radi va tekshira oladi', async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, 'direktor', 'Direktor2026');
  await page.goto(url('/learning'));
  await page.getByRole('tab', { name: 'Topshiriqlar' }).click();
  await page.getByRole('button', { name: /Topshiriqlar: Matematika: 34-mashq/ }).click();
  const sheet = page.getByRole('dialog').first();
  // Ikki sinf (7-A va 7-B) o'quvchilari.
  await expect(sheet.getByRole('cell', { name: '7-B' }).first()).toBeVisible();
  await sheet.getByRole('button', { name: 'Yuborildi', exact: true }).click();
  await sheet.getByRole('button', { name: /Ochish/ }).first().click();
  const drawer = page.getByRole('dialog').last();
  // Direktorda ham `learning.assign` bor (2026-11-10): qabul / qaytarish tugmalari ko'rinadi.
  await expect(drawer.getByRole('button', { name: 'Qabul qilish' })).toBeVisible();
  await expect(drawer.getByText(/tekshirish uchun ruxsatingiz yo.q/)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("sinf rahbarida topshiriqlarni o'tkazish tugmasi yo'q (faqat direktor / admin)", async ({ page }) => {
  await login(page, 'sinf7a', 'Sinf2026');
  await page.goto(url('/learning'));
  await page.getByRole('tab', { name: 'Topshiriqlar' }).click();
  await expect(page.getByRole('button', { name: 'Topshiriq berish' })).toBeVisible();
  await expect(page.getByRole('button', { name: "Topshiriqlarni o'tkazish" })).toHaveCount(0);
});

test("direktor: ketayotgan xodimning topshiriqlarini boshqa o'qituvchiga o'tkazadi", async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, 'direktor', 'Direktor2026');
  await page.goto(url('/learning'));
  await page.getByRole('tab', { name: 'Topshiriqlar' }).click();
  await page.getByRole('button', { name: "Topshiriqlarni o'tkazish" }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: "O'tkazish" })).toBeDisabled();
  await dialog.getByLabel('Kimdan').click();
  await page.getByRole('option', { name: /Toshmatov Sardor/ }).click();
  await dialog.getByLabel('Kimga').click();
  await page.getByRole('option', { name: /Rasulova Malika/ }).click();
  await dialog.getByRole('button', { name: "O'tkazish" }).click();
  await expect(dialog).toBeHidden();
  // Admin topshiriqlari boshqa sinflarni ham qamraydi — 7-A dan tashqaridagilari qoladi.
  await expect(page.getByText(/dars bermaydi/)).toBeVisible();
  expect(errors).toEqual([]);
});
