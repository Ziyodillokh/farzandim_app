import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { buildXlsx } from '../src/lib/xlsx';
import { readXlsxRows } from '../src/lib/xlsx-read';
import { login, trackErrors, url } from './helpers';

const SHOTS = process.env.SHOTS_DIR;
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

test('xodimlar: namunani yuklab olish, Excel\'ni tekshirish va qo\'shish', async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, 'direktor', 'Direktor2026');
  await page.goto(url('/staff'));
  await page.getByRole('button', { name: "Excel'dan yuklash" }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: "Xodimlarni Excel'dan yuklash" })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/staff-import-empty.png` });

  // Namuna: 1-varaq — sarlavha + 4 ta misol qatori (soxta telefonlar).
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Namunani yuklab olish' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('parvoz-xodimlar-namuna.xlsx');
  const template = await readXlsxRows(readFileSync(await download.path()));
  expect(template[0]).toEqual(['F.I.Sh.', 'Telefon', 'Rol', 'Fan', 'Sinflar', 'Lavozim', 'Email']);
  expect(template).toHaveLength(5);

  // Misollar o'chirilmay qolgan fayl + bitta yaroqli va bitta xato qator.
  const file = buildXlsx({
    name: 'Xodimlar',
    header: template[0]!,
    rows: [
      ...template.slice(1),
      ['Ergasheva Lola Rustamovna', '+998 91 555 44 33', "O'qituvchi", 'Ingliz tili', '', '', ''],
      ['Qodirov Anvar', '915554432', "O'qituvchi", '', '99-Z', '', ''],
    ],
  });
  await dialog.locator('input[type=file]').setInputFiles({ name: 'xodimlar.xlsx', mimeType: XLSX_TYPE, buffer: Buffer.from(file) });

  await expect(dialog).toContainText("1 ta xodim qo'shishga tayyor");
  await expect(dialog).toContainText("5 ta qator qo'shilmaydi");
  await expect(dialog).toContainText('Ergasheva Lola Rustamovna');
  await expect(dialog.getByText('7-qator')).toBeVisible();
  await expect(dialog).toContainText('Sinf topilmadi: 99-Z');
  await expect(dialog).toContainText("Namuna qatori — o'tkazib yuborildi");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/staff-import-check.png` });

  await dialog.getByRole('button', { name: "1 ta xodimni qo'shish" }).click();
  await expect(page.getByText("1 ta xodim qo'shildi")).toBeVisible();
  await expect(dialog).toBeHidden();
  await page.getByPlaceholder('Ism, lavozim, telefon yoki sinf').fill('Ergasheva');
  await expect(page.getByText('Ergasheva Lola Rustamovna')).toBeVisible();
  await expect(page.getByText("Ingliz tili o'qituvchisi")).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/staff-import-done.png` });
  expect(errors).toEqual([]);
});
