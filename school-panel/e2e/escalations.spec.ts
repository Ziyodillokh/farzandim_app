import { expect, type Page, test } from '@playwright/test';

import { login, trackErrors, url } from './helpers';

/** «Rahbariyatga bildirish» (TZ U16, U55): ustoz bitta suhbatni direktor bilan ulashadi; direktor javob beradi va hal qiladi. */

const DIRECTOR = 'Yusupova Nodira Azimovna';
const REPLY = 'Assalomu alaykum! Direktor sifatida nazoratga oldim, ertaga siz bilan uchrashamiz.';

async function logout(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Hisob menyusi' }).first().click();
  await page.getByRole('menuitem', { name: 'Chiqish' }).click();
  await page.waitForURL(/\/school\/login\/?/);
}

/** Demo bazadagi xodim ismi (seed tasodifiy ism beradi — testga qattiq yozilmaydi). */
async function staffName(page: Page, staffId: string): Promise<string> {
  const name = await page.evaluate((id) => {
    const db = JSON.parse(localStorage.getItem('parvoz-school:db:v1') ?? '{}') as { tables?: { staff?: Array<{ id: string; fullName: string }> } };
    return db.tables?.staff?.find((s) => s.id === id)?.fullName ?? '';
  }, staffId);
  expect(name).not.toBe('');
  return name;
}

const row = (page: Page, threadId: string) => page.locator(`[data-testid="inbox-row"][data-thread="${threadId}"]`);

test('ustoz bildiradi → direktor «Rahbariyatga bildirilgan»da javob yozadi va hal qiladi → ustoz rahbariyat javobini ko\'radi', async ({ page }) => {
  const errors = trackErrors(page);

  // 1) Sinf rahbari: o'z suhbatini rahbariyatga bildiradi (tasdiqlash oynasi nima ochilishini aytadi).
  await login(page, 'sinf7a', 'Sinf2026');
  const teacher = await staffName(page, 'stf-homeroom-7a');
  await page.goto(url('/inbox'));
  await expect(page.getByTestId('inbox-view-escalations')).toHaveCount(0);
  const first = page.getByTestId('inbox-row').first();
  const threadId = (await first.getAttribute('data-thread')) ?? '';
  expect(threadId).not.toBe('');
  await first.click();
  const thread = page.getByTestId('inbox-thread');
  await expect(thread.getByTestId('inbox-escalated')).toHaveCount(0);
  await thread.getByTestId('inbox-escalate').click();
  const dialog = page.getByRole('dialog', { name: 'Suhbatni rahbariyatga bildirasizmi?' });
  await expect(dialog).toContainText('Faqat shu bitta suhbat');
  await expect(dialog).toContainText('Boshqa suhbatlaringiz avvalgidek faqat sizda qoladi');
  await dialog.getByRole('button', { name: 'Bildirish', exact: true }).click();
  await expect(page.getByText('Suhbat rahbariyatga bildirildi')).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(thread.getByTestId('inbox-escalated')).toContainText('Rahbariyatga bildirilgan');
  await expect(thread.getByTestId('inbox-escalate')).toHaveCount(0);
  await logout(page);

  // 2) Direktor: o'z suhbatida bildirish tugmasi yo'q; «Rahbariyatga bildirilgan» — ochiqlari soni bilan.
  await login(page, 'direktor', 'Direktor2026');
  await page.goto(url('/inbox'));
  await page.getByTestId('inbox-row').first().click();
  await expect(page.getByTestId('inbox-thread')).toBeVisible();
  await expect(page.getByTestId('inbox-escalate')).toHaveCount(0);
  await expect(page.getByTestId('escalations-open-count')).toHaveText('2');

  await page.getByTestId('inbox-view-escalations').click();
  await expect(page).toHaveURL(/[?&]view=escalations/);
  const escalated = row(page, threadId);
  await expect(escalated.getByTestId('inbox-row-teacher')).toHaveText(`Ustoz: ${teacher}`);
  await escalated.click();
  await expect(page).toHaveURL(new RegExp(`thread=${threadId}`));
  const leader = page.getByTestId('inbox-thread');
  await expect(leader.getByTestId('inbox-addressee')).toHaveText(`Adresat: ${teacher}`);
  // Rahbar ko'rinishida qayta ochish, holat almashtirish va bildirish yo'q.
  await expect(leader.getByTestId('inbox-status')).toHaveCount(0);
  await expect(leader.getByTestId('inbox-escalate')).toHaveCount(0);

  await page.getByLabel('Javob', { exact: true }).fill(REPLY);
  await leader.getByTestId('inbox-send').click();
  await expect(page.getByText('Javob yuborildi — ota-ona va ustoz ko\'radi')).toBeVisible();
  const sent = leader.getByTestId('inbox-message').last();
  await expect(sent).toContainText(REPLY);
  await expect(sent.getByTestId('inbox-message-author')).toHaveText(`${DIRECTOR} (rahbariyat)`);

  await leader.getByTestId('leader-resolve').click();
  await expect(page.getByText('Murojaat hal qilindi deb belgilandi')).toBeVisible();
  await expect(leader.getByTestId('leader-resolve')).toHaveCount(0);
  await expect(leader).toContainText('Kerak bo\'lsa, ustoz uni o\'z qutisida qayta ochadi');
  await expect(page.getByTestId('escalations-open-count')).toHaveText('1');

  // Havola ko'rinish va suhbatni saqlaydi; «orqaga» — o'z qutisiga.
  await page.goto(url(`/inbox?view=escalations&thread=${threadId}`));
  await expect(page.getByTestId('inbox-addressee')).toHaveText(`Adresat: ${teacher}`);
  await page.getByTestId('inbox-view-own').click();
  await expect(page).not.toHaveURL(/view=escalations/);
  await page.goBack();
  await expect(page).toHaveURL(/view=escalations/);
  await logout(page);

  // 3) Ustoz: direktor javobi yangi (o'qilmagan), muallif — «… (rahbariyat)»; hal qilingan — ustoz qayta ocha oladi.
  await login(page, 'sinf7a', 'Sinf2026');
  await page.goto(url('/inbox'));
  await page.getByRole('tab', { name: 'Hal qilingan' }).click();
  const mine = row(page, threadId);
  await expect(mine.getByTestId('inbox-row-unread')).toHaveText('1');
  await mine.click();
  const own = page.getByTestId('inbox-thread');
  const last = own.getByTestId('inbox-message').last();
  await expect(last).toHaveAttribute('data-leader', 'true');
  await expect(last.getByTestId('inbox-message-author')).toHaveText(`${DIRECTOR} (rahbariyat)`);
  await expect(own.getByTestId('inbox-escalated')).toBeVisible();
  await expect(own.getByTestId('inbox-status')).toHaveText(/Qayta ochish/);
  expect(errors).toEqual([]);
});

test('boshqa xodim (admin) «Rahbariyatga bildirilgan»ni ko\'rmaydi — havola bo\'lsa ham o\'z qutisi ochiladi', async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, 'admin', 'Admin2026');
  await page.goto(url('/inbox?view=escalations'));
  await expect(page.getByTestId('inbox-list')).toBeVisible();
  await expect(page.getByTestId('inbox-view-escalations')).toHaveCount(0);
  await expect(page.getByTestId('escalation-list')).toHaveCount(0);
  // Admin seed suhbati allaqachon bildirilgan: tugma o'rnida belgi.
  await page.getByRole('tab', { name: 'Barchasi' }).click();
  await page.getByTestId('inbox-row').filter({ has: page.getByLabel('Rahbariyatga bildirilgan') }).first().click();
  await expect(page.getByTestId('inbox-escalated')).toBeVisible();
  await expect(page.getByTestId('inbox-escalate')).toHaveCount(0);
  expect(errors).toEqual([]);
});
