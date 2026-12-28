// Desktop-shell regression suite (Playwright + built Electron app).
// Requires `npm run build`. Covers the signed-out trade-account state, the
// Settings panel, the safe login window title and signed-out travel rejection.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (
  !fs.existsSync(path.join(root, 'dist', 'index.html')) ||
  !fs.existsSync(path.join(root, 'dist-electron', 'main.cjs'))
) {
  console.error('Run "npm run build" before the Electron E2E suite.');
  process.exit(1);
}

let passed = 0;
function assert(condition, message) {
  if (!condition) throw new Error(message);
  passed++;
  console.log(`  ok  ${message}`);
}

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exile-trader-e2e-'));
const env = { ...process.env };
delete env.VITE_DEV_SERVER_URL;
let app;
try {
  app = await electron.launch({
    args: ['.', `--user-data-dir=${userDataDir}`],
    cwd: root,
    env,
    timeout: 60000,
  });
  const stderr = [];
  app.process().stderr?.on('data', (chunk) => stderr.push(String(chunk).trim()));

  let dash;
  for (let i = 0; i < 40 && !dash; i++) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    dash = app.windows().find((p) => p.url().includes('desktop=1'));
  }
  assert(Boolean(dash), 'dashboard window opens');
  await dash.waitForLoadState('domcontentloaded');
  await dash.waitForTimeout(900);

  const auth = await dash.evaluate(() => window.exileTrader.getTradeAuth());
  assert(auth.loggedIn === false, 'fresh profile starts signed out');

  const travel = await dash.evaluate(() => window.exileTrader.travelToHideout('poe2', 'listing-x'));
  assert(
    travel.status === 'not-signed-in' && /sign in/i.test(travel.message || ''),
    'Travel is rejected with a sign-in message when signed out',
  );

  await dash.getByRole('button', { name: /Settings/ }).click();
  await dash.waitForTimeout(400);
  const panel = await dash.evaluate(() => {
    const el = [...document.querySelectorAll('.settings-panel')].find((s) =>
      /Path of Exile account/.test(s.textContent || ''),
    );
    return {
      found: Boolean(el),
      buttons: [...(el?.querySelectorAll('button') ?? [])].map((b) => b.textContent?.trim()),
      mentionsTravel: /Travel to Hideout/.test(el?.textContent || ''),
    };
  });
  assert(panel.found && panel.mentionsTravel, 'Settings shows the Path of Exile account panel');
  assert(panel.buttons.includes('Sign in'), 'Sign in button is shown when signed out');

  await dash.getByRole('button', { name: /^Sign in$/ }).click();
  let loginTitle = '';
  for (let i = 0; i < 25 && !loginTitle; i++) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    const titles = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.getTitle()));
    loginTitle = titles.find((t) => /Sign in to pathofexile/.test(t)) || '';
  }
  assert(Boolean(loginTitle), 'Sign in opens the login window');
  const titles = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.getTitle()));
  assert(
    titles.every((t) => !(/Path of Exile/i.test(t) && !/Exile Trader/i.test(t))),
    'no window title can be mistaken for the game',
  );
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows().find((x) => /Sign in to pathofexile/.test(x.getTitle()));
    if (w) w.close();
  });
  await dash.waitForTimeout(900);
  const after = await dash.evaluate(() => window.exileTrader.getTradeAuth());
  assert(after.loggedIn === false, 'closing the login window without signing in keeps the app signed out');

  const relevantWarnings = stderr.filter(
    (line) => /uncaught|tray|error/i.test(line) && !/DevTools|Debugger|Autofill|gpu|net::|ERR_/i.test(line),
  );
  assert(relevantWarnings.length === 0, 'no unexpected main-process errors');

  console.log(`\nElectron E2E: ${passed} assertions passed.`);
} catch (error) {
  console.error('\nElectron E2E failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await app?.close().catch(() => undefined);
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  } catch {
    // best-effort temp cleanup
  }
}
