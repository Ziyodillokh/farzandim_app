import { expect, type Page, test } from '@playwright/test';

import { login, trackErrors, url } from './helpers';

const SHOTS = process.env.SHOTS_DIR;
const TITLE = 'Kirish nuqtalari';

const navLink = (page: Page) => page.getByRole('navigation', { name: 'main' }).getByRole('link', { name: TITLE });

test("kirish nuqtalari: direktor demo qurilmani ko'radi, yangisini qo'shib kod oladi va o'chiradi", async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, 'direktor', 'Direktor2026');
  await navLink(page).click();
  await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible();
  const guide = page.getByRole('link', { name: "O'rnatish yo'riqnomasi" });
  await expect(guide).toHaveAttribute('href', 'https://farzandimedu.uz/gate/');
  await expect(guide).toHaveAttribute('target', '_blank');

  const seeded = page.getByRole('article', { name: 'Asosiy kirish' });
  await expect(seeded).toContainText('Onlayn');
  await expect(seeded.getByText("1-o'qigich")).toBeVisible();
  await expect(seeded.getByText("2-o'qigich")).toBeVisible();
  await expect(seeded).toContainText('v1.0.0');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/gates-list.png` });

  await page.getByRole('button', { name: "Qurilma qo'shish" }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Qurilma nomi')).toHaveValue('2-kirish');
  await dialog.getByRole('button', { name: "Qo'shish va kod olish" }).click();

  const code = (await dialog.getByTestId('gate-pair-code').innerText()).trim();
  expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  await expect(dialog.getByTestId('gate-install-command')).toHaveText(`wget -nv -O- https://farzandimedu.uz/gate/install.sh | sudo sh -s -- ${code}`);
  await expect(dialog.getByText(/^(30|29) daqiqa amal qiladi$/)).toBeVisible();
  await expect(dialog.getByRole('listitem')).toHaveCount(3);
  await expect(dialog.getByText('Qurilma ulanishi kutilmoqda…')).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/gates-pairing.png` });
  await dialog.getByRole('button', { name: 'Tayyor' }).click();
  await expect(dialog).toBeHidden();

  const added = page.getByRole('article', { name: '2-kirish' });
  await expect(added).toContainText('Ulanish kutilmoqda');
  await added.getByRole('button', { name: 'Amallar: 2-kirish' }).click();
  await page.getByRole('menuitem', { name: "O'chirish" }).click();
  const confirm = page.getByRole('dialog');
  await expect(confirm).toContainText("darhol kartalarni qayd etishni to'xtatadi");
  await confirm.getByRole('button', { name: "O'chirish" }).click();
  await expect(page.getByText("Qurilma o'chirildi")).toBeVisible();
  await expect(added).toHaveCount(0);
  await expect(seeded).toBeVisible();
  expect(errors).toEqual([]);
});

test('kirish nuqtalari: administrator ham ochadi', async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, 'admin', 'Admin2026');
  await navLink(page).click();
  await expect(page.getByRole('article', { name: 'Asosiy kirish' })).toContainText('Onlayn');
  await expect(page.getByRole('button', { name: "Qurilma qo'shish" })).toBeEnabled();
  expect(errors).toEqual([]);
});

for (const account of [
  { username: 'navbatchi', password: 'Navbatchi2026' },
  { username: 'ustoz', password: 'Ustoz2026' },
]) {
  test(`kirish nuqtalari: ${account.username} menyuda ko'rmaydi, sahifa — «Ruxsat yo'q»`, async ({ page }) => {
    await login(page, account.username, account.password);
    await expect(page.getByRole('navigation', { name: 'main' }).getByRole('link').first()).toBeVisible();
    await expect(navLink(page)).toHaveCount(0);
    await page.goto(url('/gates'));
    await expect(page.locator('main h1').first()).toHaveText("Ruxsat yo'q");
  });
}
