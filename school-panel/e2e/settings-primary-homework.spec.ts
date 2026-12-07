import { expect, test } from '@playwright/test';

import { settings as uz } from '../src/i18n/uz/settings';
import { login, trackErrors, url } from './helpers';

const copy = uz.primaryHomework;

test("Sozlamalar → boshlang'ich sinflarda uy ishi (P20c): direktor yoqadi va o'chiradi, sahifa yangilansa ham saqlanadi", async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, 'direktor', 'Direktor2026');
  await page.goto(url('/settings'));
  const toggle = () => page.getByRole('switch', { name: copy.label });
  await expect(page.getByText(copy.hint)).toBeVisible();
  await expect(toggle()).not.toBeChecked();

  await toggle().click();
  await expect(page.getByText(copy.enabled)).toBeVisible();
  await expect(toggle()).toBeChecked();
  await page.reload();
  await expect(toggle()).toBeChecked();

  await toggle().click();
  await expect(page.getByText(copy.disabled)).toBeVisible();
  await expect(toggle()).not.toBeChecked();
  expect(errors).toEqual([]);
});

test("Sozlamalar → boshlang'ich sinflarda uy ishi: settings.manage yo'q (ma'muriyat) — karta ko'rinmaydi", async ({ page }) => {
  await login(page, 'admin', 'Admin2026');
  await page.goto(url('/settings'));
  await expect(page.locator('main h1').first()).toBeVisible();
  await expect(page.getByText(copy.title)).toHaveCount(0);
});
