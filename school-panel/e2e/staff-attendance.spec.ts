import { readFileSync } from 'node:fs';

import { expect, type Page, test } from '@playwright/test';

import { readXlsxRows } from '../src/lib/xlsx-read';
import { login, trackErrors, url } from './helpers';

const SHOTS = process.env.SHOTS_DIR;
/** USB o'qigich (klaviatura rejimi) — 4 baytli UID hex ko'rinishda. */
const STAFF_UID = 'C1D2E3F4';

async function wedgeTap(page: Page, uid: string): Promise<void> {
  await page.evaluate((value) => {
    const fire = (key: string, code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true }));
    for (const ch of value) fire(ch, /\d/.test(ch) ? `Digit${ch}` : `Key${ch}`);
    fire('Enter', 'Enter');
  }, uid);
}

async function logout(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Hisob menyusi' }).first().click();
  await page.getByRole('menuitem', { name: 'Chiqish' }).click();
  await page.waitForURL(/\/school\/login\/?/);
}

test('xodimlar davomati: kunlik holat, tabel (Excel), karta biriktirish va kioskda xodim', async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, 'direktor', 'Direktor2026');
  await page.goto(url('/staff-attendance'));
  await expect(page.getByRole('heading', { name: 'Xodimlar davomati' })).toBeVisible();
  await expect(page.getByText(/smena boshlanishidan \d+ daqiqa oldin/)).toBeVisible();
  await expect(page.locator('tbody tr').first()).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/staff-day.png` });

  await page.getByRole('tab', { name: 'Tabel' }).click();
  await expect(page.getByRole('button', { name: "Excel'ga yuklash" })).toBeEnabled();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/staff-month.png` });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: "Excel'ga yuklash" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^parvoz-tabel-\d{4}-\d{2}\.xlsx$/);
  const rows = await readXlsxRows(readFileSync(await download.path()));
  expect(rows[0]?.slice(0, 4)).toEqual(['№', 'F.I.Sh.', 'Lavozim', '1']);
  expect(rows.length).toBeGreaterThan(3);

  await page.getByRole('tab', { name: 'Kartalar' }).click();
  await page.getByRole('button', { name: 'Karta biriktirish' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox', { name: 'Xodim' }).click();
  const option = page.getByRole('option').first();
  const staffName = (await option.innerText()).split(' · ')[0]!.trim();
  await option.click();
  await wedgeTap(page, STAFF_UID);
  await expect(dialog.getByLabel('Karta seriya raqami (UID)')).toHaveValue(STAFF_UID);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/staff-card-assign.png` });
  await dialog.getByRole('button', { name: 'Biriktirish' }).click();
  await expect(page.getByText(/Karta \d{5} \d{5} biriktirildi/)).toBeVisible();
  await expect(page.getByText(staffName).first()).toBeVisible();

  await logout(page);
  await login(page, 'navbatchi', 'Navbatchi2026');
  await page.goto(url('/kiosk'));
  await expect(page.getByText(/NFC karta|Kartani o'qigichga tegizing/)).toBeVisible();
  await wedgeTap(page, STAFF_UID);
  const result = page.getByRole('alertdialog');
  await expect(result).toContainText(staffName);
  await expect(result).toContainText('Xodim');
  await expect(result).toContainText(/Xush kelibsiz|Xayr|Allaqachon/);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/staff-kiosk.png` });
  expect(errors).toEqual([]);
});
