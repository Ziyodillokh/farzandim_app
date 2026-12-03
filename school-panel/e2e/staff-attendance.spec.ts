import { readFileSync } from 'node:fs';

import { expect, type Page, test } from '@playwright/test';

import { STAFF_PRINT_HEADERS } from '../src/features/staff-time/print';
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

test('xodim kartalari partiyasi: raqam berish, bosmaxona fayli va ketma-ket biriktirish', async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, 'direktor', 'Direktor2026');
  await page.goto(url('/staff-attendance'));
  await page.getByRole('tab', { name: 'Kartalar' }).click();
  await expect(page.getByRole('heading', { name: 'Chop etish navbati (bosmaxona)' })).toBeVisible();

  await page.getByRole('button', { name: 'Raqam berish', exact: true }).click();
  const reserve = page.getByRole('dialog');
  await expect(reserve.getByText('Hammasini tanlash')).toBeVisible();
  const run = reserve.getByRole('button', { name: /^Raqam berish \(\d+\)$/ });
  const count = Number((await run.innerText()).match(/\d+/)![0]);
  expect(count).toBeGreaterThan(0);
  await run.click();
  await expect(reserve).toBeHidden();
  await expect(page.getByText(`Navbatda: ${count} ta`)).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/staff-batch.png` });

  await page.getByRole('button', { name: 'Bosmaxona uchun fayl' }).click();
  const print = page.getByRole('dialog');
  await expect(print.getByText("Navbatdagi xodimlarda rasm yo'q")).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/staff-batch-print.png` });
  const [download] = await Promise.all([page.waitForEvent('download'), print.getByRole('button', { name: 'Yuklab olish' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^bosmaxona-xodimlar-\d{4}-\d{2}-\d{2}\.xlsx$/);
  const rows = await readXlsxRows(readFileSync(await download.path()));
  expect(rows[0]).toEqual([...STAFF_PRINT_HEADERS]);
  expect(rows.length).toBe(count + 1);
  expect(rows[1]?.[1]).toMatch(/^\d{10}$/);
  expect(rows[1]?.[6]).toMatch(/^\d{2}\.\d{2}\.\d{4}$/);

  await page.getByRole('button', { name: 'Ketma-ket biriktirish' }).click();
  const station = page.getByRole('dialog');
  const number = (await station.getByTestId('station-current').locator('p.font-mono').innerText()).trim();
  expect(number).toMatch(/^\d{5} \d{5}$/);
  await wedgeTap(page, 'B1B2B3B4');
  await expect(station.getByRole('status')).toContainText(`karta ${number} bog'landi`);
  await expect(station.getByText(new RegExp(`1 / ${count} bog'landi`))).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/staff-batch-station.png` });
  expect(errors).toEqual([]);
});
