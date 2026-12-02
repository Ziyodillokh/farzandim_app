// Kanvas skrinshotlari: node design/ustoz/shoot.mjs qism-1  →  design/ustoz/shots/qism-1/*.png
// Playwright school-panel'ning node_modules'idan olinadi (PW_PATH bilan almashtirsa bo'ladi).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const part = process.argv[2] ?? 'qism-1';
const require = createRequire(process.env.PW_PATH ?? join(here, '../../school-panel/package.json'));
const { chromium } = require('@playwright/test');

const out = join(here, 'shots', part);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1800, height: 1200 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(join(here, `${part}.html`)).href);
await page.evaluate(() => document.fonts.ready);
for (const board of await page.$$('.board')) {
  const id = (await board.getAttribute('id')).replace(/[^A-Za-z0-9-]+/g, '-');
  await (await board.$('.artboard')).screenshot({ path: join(out, `${id}.png`) });
}
await page.setViewportSize({ width: 1800, height: 1200 });
await page.screenshot({ path: join(out, '_kanvas.png'), fullPage: true, scale: 'css' });
await browser.close();
console.log(`skrinshotlar: ${out}`);
