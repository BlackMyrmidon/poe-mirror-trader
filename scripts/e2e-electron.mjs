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

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poe-mirror-trader-e2e-'));
const env = { ...process.env };
delete env.VITE_DEV_SERVER_URL;
let app;
const stderr = [];
try {
  app = await electron.launch({
    args: ['.', `--user-data-dir=${userDataDir}`],
    cwd: root,
    env,
    timeout: 60000,
  });
  app.process().stderr?.on('data', (chunk) => stderr.push(String(chunk).trim()));

  let dash;
  for (let i = 0; i < 40 && !dash; i++) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    dash = app.windows().find((p) => p.url().includes('desktop=1'));
  }
  assert(Boolean(dash), 'dashboard window opens');
  await dash.waitForLoadState('domcontentloaded');
  await dash.waitForTimeout(900);

  const auth = await dash.evaluate(() => window.poeMirrorTrader.getTradeAuth());
  assert(auth.loggedIn === false, 'fresh profile starts signed out');

  const travel = await dash.evaluate(() => window.poeMirrorTrader.travelToHideout('poe2', 'listing-x'));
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
    titles.every((t) => !(/Path of Exile/i.test(t) && !/PoE Mirror Trader/i.test(t))),
    'no window title can be mistaken for the game',
  );
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows().find((x) => /Sign in to pathofexile/.test(x.getTitle()));
    if (w) w.close();
  });
  await dash.waitForTimeout(900);
  const after = await dash.evaluate(() => window.poeMirrorTrader.getTradeAuth());
  assert(after.loggedIn === false, 'closing the login window without signing in keeps the app signed out');

  await dash.getByRole('tab', { name: /^Hotkeys$/ }).click();
  await dash.waitForTimeout(250);
  const hotkeysPanel = await dash.evaluate(() => {
    const el = [...document.querySelectorAll('.settings-panel')].find((s) =>
      /Hotkeys & shortcuts/.test(s.textContent || ''),
    );
    return {
      found: Boolean(el),
      rows: [...(el?.querySelectorAll('.hotkey-table__row') ?? [])].map((r) => r.textContent || ''),
      inputs: [...(el?.querySelectorAll('input[aria-label$="hotkey"]') ?? [])].map((i) => i.value),
    };
  });
  assert(hotkeysPanel.found, 'Settings shows the Hotkeys & shortcuts panel');
  assert(
    hotkeysPanel.inputs.join('|') === 'Shift+Space|Ctrl+D|Ctrl+Q|F5',
    'hotkey recorder shows the four default desktop hotkeys',
  );
  const hotkeyRowsText = hotkeysPanel.rows.join('\n');
  assert(
    /Price check the hovered item/.test(hotkeyRowsText) &&
      /Copy Item \(Advanced Descriptions\)/.test(hotkeyRowsText) &&
      /\/exit/.test(hotkeyRowsText),
    'all hotkeys are listed with their actions including default macros',
  );

  const lookupInput = dash.getByLabel('Item lookup hotkey');
  await lookupInput.click();
  await dash.keyboard.press('Control+D');
  await dash.waitForTimeout(150);
  const duplicateError = (await dash.locator('.hotkey-error').textContent()) || '';
  assert(/already used by Price check/i.test(duplicateError), 'duplicate hotkeys are rejected before applying');
  const applyHotkeys = dash.getByRole('button', { name: /Apply hotkeys/ });
  assert(await applyHotkeys.isDisabled(), 'Apply hotkeys is disabled while a binding is invalid');

  await dash.getByRole('button', { name: /Reset defaults/ }).click();
  await dash.waitForTimeout(100);
  const overlayInput = dash.getByLabel('Overlay toggle hotkey');
  await overlayInput.click();
  await dash.keyboard.press('Control+Alt+9');
  await dash.waitForTimeout(100);
  assert(
    (await overlayInput.inputValue()) === 'Ctrl+Alt+9',
    'recording a combination updates the overlay hotkey field',
  );
  await applyHotkeys.click();
  await dash.waitForTimeout(300);
  // Shortcuts are registered while the game is active or the overlay is open.
  await dash.evaluate(() => window.poeMirrorTrader.openOverlay());
  await dash.waitForTimeout(300);
  const registered = await app.evaluate(({ globalShortcut }) => ({
    custom: globalShortcut.isRegistered('Control+Alt+9'),
    old: globalShortcut.isRegistered('Shift+Space'),
  }));
  assert(registered.custom && !registered.old, 'applying the hotkey updates the registered desktop shortcut');
  const overlayPage = app.windows().find((p) => p.url().includes('overlay=1'));
  assert(Boolean(overlayPage), 'overlay window is available for interaction');
  if (overlayPage) {
    await overlayPage.waitForLoadState('domcontentloaded').catch(() => undefined);
    await overlayPage.getByRole('button', { name: 'Lock overlay' }).click();
    await dash.waitForTimeout(250);
    assert((await overlayPage.locator('.hud-locked').count()) === 1, 'lock button shows the locked-open banner');
    // Focusing the dashboard simulates clicking elsewhere while the overlay is locked open.
    await app.evaluate(({ BrowserWindow }) => {
      const main = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('desktop=1'));
      main?.focus();
    });
    await dash.waitForTimeout(350);
    const lockedVisible = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('overlay=1'));
      return Boolean(win?.isVisible());
    });
    assert(lockedVisible, 'a locked overlay stays visible when focus moves to another window');
    await dash.evaluate(() => window.poeMirrorTrader.hideOverlay());
    await dash.waitForTimeout(250);
    await dash.evaluate(() => window.poeMirrorTrader.openOverlay());
    await dash.waitForTimeout(500);
    assert(
      (await overlayPage.locator('.hud-locked').count()) === 1,
      'locking the overlay is remembered across hide and reopen',
    );
    await overlayPage.getByRole('button', { name: 'Unlock overlay' }).click();
    await dash.waitForTimeout(200);
    assert(
      (await overlayPage.locator('.hud-locked').count()) === 0,
      'clicking the lock button again unlocks the overlay',
    );
  }
  await dash.evaluate(() => window.poeMirrorTrader.hideOverlay());
  await app.evaluate(({ BrowserWindow }) => {
    const main = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('desktop=1'));
    main?.focus();
  });
  await dash.waitForTimeout(250);
  await dash.evaluate(() => window.poeMirrorTrader.openOverlay({ activate: false }));
  await dash.waitForTimeout(500);
  const inactiveOverlay = await app.evaluate(({ BrowserWindow }) => {
    const main = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('desktop=1'));
    const overlay = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('overlay=1'));
    return {
      visible: Boolean(overlay?.isVisible()),
      overlayFocused: Boolean(overlay?.isFocused()),
      mainFocused: Boolean(main?.isFocused()),
    };
  });
  assert(
    inactiveOverlay.visible && !inactiveOverlay.overlayFocused && inactiveOverlay.mainFocused,
    'an overlay opened from the game can stay visible without taking focus from the foreground window',
  );
  await dash.evaluate(() => window.poeMirrorTrader.hideOverlay());
  await dash.waitForTimeout(300);

  await dash.evaluate(() => window.poeMirrorTrader.openTradeOverlay());
  await dash.waitForTimeout(600);
  const tradePage = app.windows().find((p) => p.url().includes('tradeOverlay=1'));
  assert(Boolean(tradePage), 'trade overlay window is created and available');
  if (tradePage) {
    await tradePage.waitForLoadState('domcontentloaded').catch(() => undefined);
    await tradePage.waitForTimeout(500);
    const tradeVisible = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('tradeOverlay=1'));
      return Boolean(win?.isVisible());
    });
    assert(tradeVisible, 'trade overlay window opens from the desktop bridge');
    const dotWindow = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('tradeOverlay=1'));
      const b = win?.getBounds();
      return { width: b?.width ?? 0, height: b?.height ?? 0 };
    });
    const dotButton = await tradePage.locator('.trade-overlay__dot').count();
    assert(
      dotButton === 1 && dotWindow.width <= 50 && dotWindow.height <= 50,
      'empty trade overlay opens as a compact dot window by default',
    );
    await tradePage.locator('.trade-overlay__dot').click();
    await dash.waitForTimeout(500);
    const expandedWindow = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('tradeOverlay=1'));
      const b = win?.getBounds();
      return { width: b?.width ?? 0, height: b?.height ?? 0 };
    });
    assert(
      expandedWindow.width >= 380 && (await tradePage.locator('.trade-overlay__card').count()) === 1,
      'clicking the dot expands the full trade overlay window',
    );
    await tradePage.getByRole('button', { name: 'Lock trade overlay position' }).click();
    await dash.waitForTimeout(350);
    const tradeLocked = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('tradeOverlay=1'));
      return { movable: win?.isMovable(), visible: win?.isVisible() };
    });
    const tradeLockSetting = await tradePage.evaluate(
      () => JSON.parse(localStorage.getItem('exileTrader.v1.settings') || '{}').tradeOverlayLocked,
    );
    assert(
      tradeLocked.visible && tradeLocked.movable === false && tradeLockSetting === true,
      'locking the trade overlay prevents moving the window while keeping it visible',
    );
    await tradePage.getByRole('button', { name: 'Unlock trade overlay position' }).click();
    await dash.waitForTimeout(350);
    const tradeUnlocked = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('tradeOverlay=1'));
      return win?.isMovable();
    });
    assert(tradeUnlocked === true, 'unlocking the trade overlay re-enables window movement');
    await dash.evaluate(() => window.poeMirrorTrader.hideTradeOverlay());
    await dash.waitForTimeout(300);
    const tradeHidden = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('tradeOverlay=1'));
      return Boolean(win?.isVisible());
    });
    assert(tradeHidden === false, 'hideTradeOverlay hides the trade overlay window');

    await app.evaluate(({ BrowserWindow }) => {
      const line =
        '2026/12/29 10:00:00 [INFO Client 1] @To SellerDirect: Hi, I would like to buy your Doom Loop Sapphire Ring listed for 12 divine in Conquerors of Wraeclast';
      for (const win of BrowserWindow.getAllWindows()) {
        win.webContents.send('log:whisper', { line, game: 'poe2', at: Date.now() });
      }
    });
    await dash.waitForTimeout(900);
    const autoShown = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('tradeOverlay=1'));
      return Boolean(win?.isVisible());
    });
    const outgoingVisible = await tradePage
      .locator('.trade-request')
      .filter({ hasText: 'SellerDirect' })
      .count()
      .catch(() => 0);
    assert(
      autoShown && outgoingVisible === 1,
      'a new outgoing trade whisper auto-opens the trade overlay with the outgoing request',
    );
    await tradePage
      .locator('.trade-request')
      .filter({ hasText: 'SellerDirect' })
      .getByRole('button', { name: /^Cancel$/ })
      .click();
    await dash.waitForTimeout(700);
    const toastLayout = await tradePage.evaluate(() => {
      const card = document.querySelector('.trade-overlay__card')?.getBoundingClientRect();
      const host = document.querySelector('.trade-overlay__stack > .toast-host')?.getBoundingClientRect();
      if (!card || !host) return null;
      return {
        toasts: document.querySelectorAll('.trade-overlay__stack > .toast-host .toast').length,
        cardBottom: card.bottom,
        hostTop: host.top,
        hostBottom: host.bottom,
        viewportHeight: window.innerHeight,
      };
    });
    assert(
      Boolean(toastLayout) &&
        toastLayout.toasts > 0 &&
        toastLayout.hostTop >= toastLayout.cardBottom &&
        toastLayout.hostBottom <= toastLayout.viewportHeight,
      'the trade overlay window grows so action notifications sit below the card without covering buttons',
    );

    await dash.getByRole('button', { name: 'Trade Tracker' }).click();
    await dash.waitForTimeout(400);
    await app.evaluate(({ BrowserWindow }) => {
      const line =
        '2026/12/29 10:01:00 [INFO Client 1] @From WraeclastBuyer: Hi, I would like to buy your Mageblood Heavy Belt listed for 180 divine in Covens';
      for (const win of BrowserWindow.getAllWindows()) {
        win.webContents.send('log:whisper', { line, game: 'poe1', at: Date.now() });
      }
    });
    await dash.waitForTimeout(1200);
    const workspace = await dash.evaluate(() => ({
      game: [...document.querySelectorAll('.game-switch__btn')]
        .find((b) => b.getAttribute('aria-selected') === 'true')
        ?.textContent?.trim(),
      league: document.querySelector('.league-select select')?.value,
      pipeline: document.querySelector('.tracker-view')?.textContent || '',
    }));
    assert(
      workspace.game === 'PoE 1' && workspace.league === 'Covens' && /WraeclastBuyer/.test(workspace.pipeline),
      'a new PoE 1 trade whisper switches the Trade Tracker workspace and league to the offer game',
    );
  }

  const appLogPrefix = /^\[(?:tray|hotkeys|server|trade-auth|game-watcher|config|keys|renderer)\]/i;
  const stderrLines = stderr.flatMap((chunk) =>
    chunk
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean),
  );
  // The optional pathofexile.com login page is an external network request. In
  // offline CI or when the test closes the login window mid-load, Electron
  // rejects that load; ignore only that network warning.
  const expectedLoginNetwork = /^\[trade-auth\] Could not open pathofexile\.com login: \[Error: ERR_/;
  const relevantWarnings = stderrLines.filter(
    (line) => (/uncaught|unhandled/i.test(line) || appLogPrefix.test(line)) && !expectedLoginNetwork.test(line),
  );
  assert(
    relevantWarnings.length === 0,
    `no unexpected main-process errors${relevantWarnings.length ? `: ${relevantWarnings.join(' | ')}` : ''}`,
  );

  console.log(`\nElectron E2E: ${passed} assertions passed.`);
} catch (error) {
  console.error('\nElectron E2E failed:', error instanceof Error ? error.message : error);
  if (stderr.length) console.error('Main-process stderr:', stderr.join('\n'));
  process.exitCode = 1;
} finally {
  await app?.close().catch(() => undefined);
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  } catch {
    // best-effort temp cleanup
  }
}
