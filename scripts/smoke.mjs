// Optional end-to-end smoke test. Starts a local Vite server, drives the app with
// Playwright using installed Edge/Chrome, and prints a summary. Requires network
// access to the official trade API for the live price-check/Market steps.
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.VITE_CONFIG_NATIVE_IGNORE_WARNING = 'true';
const { createServer } = await import('vite');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

const port = 5175;
const vite = await createServer({ server: { port, strictPort: true, host: '127.0.0.1' }, logLevel: 'error' });
await vite.listen();
const base = process.env.POE_MIRROR_TRADER_URL || process.env.EXILE_TRADER_URL || `http://127.0.0.1:${port}`;

let browser;
try {
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', headless: true });
} catch {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
}

const context = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
const page = await context.newPage();
const pageErrors = [];
const consoleErrors = [];
page.on('pageerror', (e) => pageErrors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error' && !/status of 429/.test(m.text())) consoleErrors.push(m.text());
});

try {
  await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
  // Price check sample search (best effort if the trade API is rate limiting).
  await page.waitForTimeout(8000);
  const priceResult = await page.locator('.estimate-panel').innerText();
  const listingCount = await page.locator('.listing-card').count();
  console.log(
    `Price Check: ${listingCount} listing card(s) loaded. ${priceResult.split('\n').slice(0, 3).join(' | ').slice(0, 140)}`,
  );

  const views = ['Market', 'Exchange', 'Stash', 'Trade Tracker', 'Campaign', 'Map Check', 'Toolbox', 'Settings'];
  for (const name of views) {
    await page.getByRole('button', { name, exact: true }).first().click();
    await page.waitForTimeout(1300);
    const headings = await page.locator('h2').allInnerTexts();
    console.log(`View ${name}: ${headings.slice(0, 4).join(' / ') || 'no headings'}`);
  }

  // Stash sample + tracker pipeline + map check + overlay preview.
  await page.getByRole('button', { name: 'Stash', exact: true }).first().click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Load sample stash' }).first().click();
  await page.waitForTimeout(600);
  console.log(`Stash sample: ${await page.locator('.stash-row').count()} tracked rows`);

  await page.getByRole('button', { name: 'Trade Tracker', exact: true }).first().click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Try a sample whisper' }).click();
  await page.waitForTimeout(500);
  console.log(`Trade Tracker: ${await page.locator('.offer-card').count()} active offer card(s)`);

  await page.getByRole('button', { name: 'Map Check', exact: true }).first().click();
  await page.waitForTimeout(800);
  console.log(
    `Map Check: ${await page
      .locator('.map-verdict__text h2')
      .innerText()
      .catch(() => 'none')}`,
  );

  await page.getByRole('button', { name: 'Campaign', exact: true }).first().click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: /Preview overlay/ }).click();
  await page.waitForTimeout(7000);
  console.log(`Overlay preview: ${(await page.locator('.hud__tab').allInnerTexts()).join(', ')}`);
  await page.getByRole('button', { name: 'Close preview' }).click();

  console.log(`Page errors: ${pageErrors.length}; console errors (excluding 429): ${consoleErrors.length}`);
  for (const err of [...pageErrors, ...consoleErrors].slice(0, 10)) console.log(`  - ${err}`);
  if (pageErrors.length > 0) process.exitCode = 1;
} finally {
  await browser.close();
  await vite.close();
}
