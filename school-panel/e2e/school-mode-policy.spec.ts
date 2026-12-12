import { expect, type Page, test } from '@playwright/test';

import { login, trackErrors, url } from './helpers';

const SHOTS = process.env.SHOTS_DIR;
const CAMERA = 'Dars vaqtida kamerani bloklash';

async function logout(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Hisob menyusi' }).first().click();
  await page.getByRole('menuitem', { name: 'Chiqish' }).click();
  await page.waitForURL(/\/school\/login\/?/);
}

test("cheklov siyosati: kamerani bloklash — direktor yoqadi, saqlanadi, sinf rahbari faqat ko'radi", async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, 'direktor', 'Direktor2026');
  await page.goto(url('/school-mode/policies'));

  const camera = page.getByRole('switch', { name: CAMERA });
  await expect(camera).toBeVisible();
  await expect(camera).not.toBeChecked();
  // Platforma cheklovi ochiq aytiladi: Android ishlaydi, iPhone'da Apple ruxsat bermaydi.
  await expect(page.getByText('Ishlaydi — bola telefonida', { exact: false })).toBeVisible();
  await expect(page.getByText('Ishlamaydi — Apple ilovalarga kamerani cheklashga ruxsat bermaydi.')).toBeVisible();

  await camera.click();
  await expect(page.getByText('Siyosat saqlandi').first()).toBeVisible();
  await expect(camera).toBeChecked();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/policy-camera.png`, fullPage: true });

  await page.reload();
  await expect(page.getByRole('switch', { name: CAMERA })).toBeChecked();

  await logout(page);
  await login(page, 'sinf7a', 'Sinf2026');
  await page.goto(url('/school-mode/policies'));
  const readOnly = page.getByRole('switch', { name: CAMERA });
  await expect(readOnly).toBeChecked();
  await expect(readOnly).toBeDisabled();

  expect(errors).toEqual([]);
});
