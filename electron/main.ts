import {
  app,
  BrowserWindow,
  clipboard,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  session,
  shell,
  Tray,
} from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { spawn, type ChildProcess } from 'node:child_process';
import { uIOhook, UiohookKey } from 'uiohook-napi';
import { startExileTraderServer } from '../server/standalone';
import { setTradeSessionCookie, travelToHideout, verifyTradeLogin } from '../server/trade';
import type { TradeAuthState } from '../src/core/types';
import { ClientLogWatcher, type LogStatus } from './clientLog';

interface HostMacro {
  id: string;
  hotkey?: string;
  text: string;
}

interface HostConfig {
  overlayKey: string;
  priceCheckKey: string;
  lookupKey: string;
  hideoutKey: string;
  macros: HostMacro[];
  clientLogPath: string;
  autoDetectLog: boolean;
  closeOverlayOnBlur: boolean;
}

const DEFAULT_CONFIG: HostConfig = {
  overlayKey: 'Shift+Space',
  priceCheckKey: 'Ctrl+D',
  lookupKey: 'Ctrl+Q',
  hideoutKey: 'F5',
  macros: [],
  clientLogPath: '',
  autoDetectLog: true,
  closeOverlayOnBlur: true,
};

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let overlayWindow: BrowserWindow | null = null;
let overlayVisible = false;
let overlayShownOverGame = false;
let overlayLoaded = false;
let hostConfig: HostConfig = { ...DEFAULT_CONFIG };
let configPath = '';
let embeddedServer: { close: () => Promise<void> } | null = null;
let embeddedServerUrl: string | null = null;
let logWatcher: ClientLogWatcher | null = null;
let logStatus: LogStatus = { found: false, logPath: null, files: [] };
let gameActive = false;
let gameRunning = false;
let gameWatcherProc: ChildProcess | null = null;
let quitting = false;
let registeredAccelerators: string[] = [];
let chatQueue: Promise<unknown> = Promise.resolve();
let tradeAuth: TradeAuthState = { loggedIn: false };
let tradeLoginWindow: BrowserWindow | null = null;
const extraInfo: Record<string, unknown> = { logPath: null, logFound: false };
const POE_TRADE_PARTITION = 'persist:poe-trade';
const TRADE_LOGIN_TITLE = 'Sign in to pathofexile.com — Exile Trader';

const VITE_DEV_URL = process.env.VITE_DEV_SERVER_URL || '';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ───────────────────────────── Config ─────────────────────────────

function loadConfig(): void {
  try {
    configPath = path.join(app.getPath('userData'), 'host-config.json');
    if (fs.existsSync(configPath)) {
      const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Partial<HostConfig>;
      hostConfig = {
        ...DEFAULT_CONFIG,
        ...raw,
        macros: Array.isArray(raw.macros) ? raw.macros : [],
      };
    }
  } catch {
    hostConfig = { ...DEFAULT_CONFIG };
  }
}

function saveConfig(): void {
  try {
    if (!configPath) return;
    fs.mkdirSync(path.dirname(configPath), { recursive: true });
    fs.writeFileSync(configPath, JSON.stringify(hostConfig, null, 2), 'utf8');
  } catch (error) {
    console.error('[config] failed to save', error);
  }
}

// ───────────────────────────── Hotkeys ─────────────────────────────

function toAccelerator(input: string): string | null {
  const parts = input
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length) return null;
  const mods: string[] = [];
  let key = '';
  for (const part of parts) {
    const lower = part.toLowerCase();
    if (['ctrl', 'control'].includes(lower)) mods.push('Control');
    else if (['shift'].includes(lower)) mods.push('Shift');
    else if (['alt', 'option'].includes(lower)) mods.push('Alt');
    else if (['cmd', 'command', 'meta', 'super'].includes(lower)) mods.push('Super');
    else key = part;
  }
  if (!key) return null;
  let electronKey: string;
  if (/^f([1-9]|1\d|2[0-4])$/i.test(key)) electronKey = key.toUpperCase();
  else if (key.length === 1) electronKey = key.toUpperCase();
  else {
    const named: Record<string, string> = {
      space: 'Space',
      enter: 'Return',
      return: 'Return',
      tab: 'Tab',
      escape: 'Escape',
      esc: 'Escape',
      backspace: 'Backspace',
      delete: 'Delete',
      insert: 'Insert',
      home: 'Home',
      end: 'End',
      pageup: 'PageUp',
      pagedown: 'PageDown',
      up: 'Up',
      down: 'Down',
      left: 'Left',
      right: 'Right',
    };
    electronKey = named[key.toLowerCase()] ?? key;
  }
  const dedupedMods = [...new Set(mods)];
  return [...dedupedMods, electronKey].join('+');
}

function shouldRegisterShortcuts(): boolean {
  return gameActive || overlayVisible;
}

function syncShortcuts(): void {
  for (const accelerator of registeredAccelerators) {
    try {
      globalShortcut.unregister(accelerator);
    } catch {
      // ignore
    }
  }
  registeredAccelerators = [];
  if (!shouldRegisterShortcuts()) return;

  const seen = new Set<string>();
  const register = (accelerator: string | null, callback: () => void, label: string) => {
    if (!accelerator || seen.has(accelerator)) return;
    if (['Ctrl+C', 'Control+C', 'Control+V', 'Ctrl+V', 'Control+A', 'Ctrl+A', 'Return', 'Enter', 'Escape', 'Tab', 'Delete', 'Up', 'Down', 'Left', 'Right', 'Home', 'End'].includes(accelerator)) {
      console.warn(`[hotkeys] "${label}" uses reserved key ${accelerator}; skipped.`);
      return;
    }
    try {
      const ok = globalShortcut.register(accelerator, () => {
        void Promise.resolve(callback()).catch((error) => console.error(`[hotkeys] ${label} failed`, error));
      });
      if (ok) {
        registeredAccelerators.push(accelerator);
        seen.add(accelerator);
      } else {
        console.warn(`[hotkeys] Could not register ${accelerator} for ${label} (already in use).`);
      }
    } catch (error) {
      console.warn(`[hotkeys] Invalid accelerator for ${label}: ${accelerator}`, error);
    }
  };

  register(toAccelerator(hostConfig.overlayKey), () => toggleOverlay(), 'overlay toggle');
  register(toAccelerator(hostConfig.priceCheckKey), () => priceCheckHotkey(), 'price check');
  register(toAccelerator(hostConfig.lookupKey), () => lookupHotkey(), 'item lookup');
  register(toAccelerator(hostConfig.hideoutKey), () => hideoutHotkey(), 'hideout teleport');
  for (const macro of hostConfig.macros) {
    if (!macro.hotkey || !macro.text) continue;
    register(toAccelerator(macro.hotkey), () => sendChatText(macro.text, { fromHotkey: true, macroId: macro.id }), `macro ${macro.id}`);
  }
}

// ───────────────────────────── Key simulation ─────────────────────────────

function releaseModifiers(includeCtrl = true): void {
  try {
    if (includeCtrl) uIOhook.keyToggle(UiohookKey.Ctrl, 'up');
    uIOhook.keyToggle(UiohookKey.Shift, 'up');
    uIOhook.keyToggle(UiohookKey.Alt, 'up');
  } catch {
    // uiohook may be unavailable in some environments
  }
}

/**
 * Send the game's "Copy Item (Advanced Descriptions)" shortcut, Ctrl+Alt+C.
 * The advanced text carries tiers, affix names and roll ranges, which both
 * improves matching and is what Craft of Exile's importer requires.
 */
async function simulateCopyItem(): Promise<void> {
  try {
    releaseModifiers(false);
    uIOhook.keyToggle(UiohookKey.Ctrl, 'down');
    uIOhook.keyToggle(UiohookKey.Alt, 'down');
    await sleep(25);
    uIOhook.keyToggle(UiohookKey.C, 'down');
    await sleep(35);
    uIOhook.keyToggle(UiohookKey.C, 'up');
    await sleep(25);
    uIOhook.keyToggle(UiohookKey.Alt, 'up');
    uIOhook.keyToggle(UiohookKey.Ctrl, 'up');
  } catch (error) {
    console.warn('[keys] Could not simulate Ctrl+Alt+C:', error);
  } finally {
    try {
      uIOhook.keyToggle(UiohookKey.Alt, 'up');
      uIOhook.keyToggle(UiohookKey.Ctrl, 'up');
    } catch {
      // ignore modifier cleanup failures
    }
  }
}

async function copyHoveredItemText(): Promise<string> {
  await simulateCopyItem();
  await sleep(180);
  return readClipboardSafe();
}

async function waitForGameFocus(timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (gameActive) return true;
    await sleep(60);
  }
  return gameActive;
}

async function sendChatText(
  text: string,
  opts?: { fromHotkey?: boolean; macroId?: string },
): Promise<'sent' | 'copied' | 'failed'> {
  const run = async (): Promise<'sent' | 'copied' | 'failed'> => {
    try {
      let needFocusCheck = false;
      if (overlayVisible) {
        // Only hide the overlay and type into the game when the overlay was
        // opened on top of the game. If it was opened from the dashboard or a
        // browser, copying to the clipboard is the only safe action.
        const openedOverGame = overlayShownOverGame;
        hideOverlay();
        if (!openedOverGame || !gameRunning) {
          clipboard.writeText(text);
          return 'copied';
        }
        // Wait for Windows to hand focus back to the game underneath.
        needFocusCheck = true;
      } else if (!gameActive || !gameRunning) {
        // Never inject keys into a browser, the dashboard or another app.
        clipboard.writeText(text);
        return 'copied';
      }
      if (needFocusCheck && !(await waitForGameFocus(1200))) {
        clipboard.writeText(text);
        return 'copied';
      }
      if (opts?.fromHotkey) releaseModifiers(true);
      clipboard.writeText(text);
      await sleep(35);
      uIOhook.keyToggle(UiohookKey.Enter, 'down');
      await sleep(35);
      uIOhook.keyToggle(UiohookKey.Enter, 'up');
      await sleep(110);
      uIOhook.keyToggle(UiohookKey.Ctrl, 'down');
      await sleep(25);
      uIOhook.keyToggle(UiohookKey.V, 'down');
      await sleep(35);
      uIOhook.keyToggle(UiohookKey.V, 'up');
      await sleep(25);
      uIOhook.keyToggle(UiohookKey.Ctrl, 'up');
      await sleep(130);
      uIOhook.keyToggle(UiohookKey.Enter, 'down');
      await sleep(35);
      uIOhook.keyToggle(UiohookKey.Enter, 'up');
      await sleep(60);
      if (opts?.macroId) {
        mainWindow?.webContents.send('macro:trigger', { id: opts.macroId, text });
      }
      return 'sent';
    } catch (error) {
      console.warn('[keys] Could not send chat text:', error);
      try {
        clipboard.writeText(text);
        return 'copied';
      } catch {
        return 'failed';
      }
    }
  };
  const next = chatQueue.then(run, run);
  chatQueue = next.catch(() => undefined);
  return next;
}

async function readClipboardSafe(): Promise<string> {
  try {
    return await clipboard.readText();
  } catch {
    return '';
  }
}

async function priceCheckHotkey(): Promise<void> {
  // Copy the hovered item (advanced Ctrl+Alt+C) while the game still has
  // focus, then show the overlay.
  const text = gameActive ? await copyHoveredItemText() : await readClipboardSafe();
  showOverlay();
  await waitForOverlayReady(2500);
  overlayWindow?.webContents.send('overlay:clipboard-item', { text, pinned: true, at: Date.now() });
}

/**
 * Ctrl + Q: open the wiki / PoE2DB (or PoEDB) chooser for the hovered item's
 * type. When the game is focused the hovered item is copied first, exactly like
 * the price-check hotkey, but no trade search is started.
 */
async function lookupHotkey(): Promise<void> {
  const overlayWasVisible = overlayVisible;
  const fromGame = gameActive && !overlayWasVisible;
  const text = fromGame ? await copyHoveredItemText() : await readClipboardSafe();
  if (!overlayWasVisible) showOverlay();
  await waitForOverlayReady(2500);
  overlayWindow?.webContents.send('overlay:lookup-item', {
    text,
    fromGame,
    overlayWasVisible,
    at: Date.now(),
  });
}

/** Built-in hideout teleport (/hideout) — does not depend on Toolbox macros. */
function hideoutHotkey(): void {
  void sendChatText('/hideout', { fromHotkey: true });
}

// ───────────────────────────── Overlay window ─────────────────────────────

function waitForOverlayReady(timeoutMs: number): Promise<void> {
  if (overlayLoaded || !overlayWindow) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, timeoutMs);
    overlayWindow?.webContents.once('did-finish-load', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

function overlayUrl(): string {
  const base = VITE_DEV_URL || embeddedServerUrl || 'http://127.0.0.1:4173';
  return `${base.replace(/\/+$/, '')}/?overlay=1`;
}

function dashboardUrl(): string {
  const base = VITE_DEV_URL || embeddedServerUrl || 'http://127.0.0.1:4173';
  return `${base.replace(/\/+$/, '')}/?desktop=1`;
}

function positionOverlay(): void {
  if (!overlayWindow) return;
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const area = display.workArea;
  const width = Math.min(580, area.width - 16);
  const height = area.height;
  overlayWindow.setBounds({
    x: area.x + area.width - width,
    y: area.y,
    width,
    height,
  });
}

function createOverlayWindow(): void {
  overlayWindow = new BrowserWindow({
    width: 580,
    height: 800,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: true,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });
  overlayWindow.setAlwaysOnTop(true, 'screen-saver');
  overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlayWindow.setMenu(null);
  overlayWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });
  overlayWindow.webContents.on('did-finish-load', () => {
    overlayLoaded = true;
  });
  overlayWindow.on('blur', () => {
    if (!overlayVisible) return;
    setTimeout(() => {
      if (overlayVisible && overlayWindow && !overlayWindow.isFocused() && hostConfig.closeOverlayOnBlur) {
        hideOverlay();
      }
    }, 160);
  });
  overlayWindow.on('close', (event) => {
    if (!quitting) {
      event.preventDefault();
      hideOverlay();
    }
  });
  overlayWindow.on('closed', () => {
    overlayWindow = null;
    overlayLoaded = false;
  });
  void overlayWindow.loadURL(overlayUrl());
}

function showOverlay(): void {
  if (!overlayWindow) return;
  overlayShownOverGame = gameActive;
  positionOverlay();
  overlayVisible = true;
  overlayWindow.show();
  overlayWindow.focus();
  overlayWindow.webContents.send('overlay:visibility', true);
  syncShortcuts();
}

function hideOverlay(): void {
  if (!overlayWindow) return;
  overlayWindow.hide();
  overlayVisible = false;
  overlayShownOverGame = false;
  overlayWindow.webContents.send('overlay:visibility', false);
  syncShortcuts();
}

function toggleOverlay(): void {
  if (overlayVisible) hideOverlay();
  else showOverlay();
}

// ───────────────────────────── Game detection ─────────────────────────────

const IS_GAME_TITLE = /Path of Exile/i;
const IS_OUR_TITLE = /Exile Trader/i;

/**
 * Watches the real Windows foreground window and running game windows through a
 * single long-lived PowerShell helper. This is what lets hotkeys stay dormant
 * while you browse or work in other apps and become active only when Path of
 * Exile (or the overlay itself) has focus.
 */
function startGameWatcher(): void {
  if (process.platform !== 'win32') {
    // Window-title APIs differ on Linux/macOS; keep hotkeys available there.
    gameRunning = true;
    setGameActive(true);
    return;
  }
  const parentPid = process.pid;
  const script = `
$sig = @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class ExileTraderForeground {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  public static string Title() {
    IntPtr h = GetForegroundWindow();
    StringBuilder sb = new StringBuilder(512);
    GetWindowText(h, sb, sb.Capacity);
    return sb.ToString();
  }
}
"@
Add-Type -TypeDefinition $sig
while (Get-Process -Id ${parentPid} -ErrorAction SilentlyContinue) {
  try {
    $fg = [ExileTraderForeground]::Title()
    $titles = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -match 'Path of Exile' -and $_.MainWindowTitle -notmatch 'Exile Trader' } | ForEach-Object { $_.MainWindowTitle })
    $payload = @{ fg = $fg; titles = $titles } | ConvertTo-Json -Compress
    [Console]::Out.WriteLine($payload)
  } catch {
    [Console]::Out.WriteLine('{"fg":"","titles":[]}')
  }
  Start-Sleep -Milliseconds 850
}
`;
  try {
    gameWatcherProc = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-NoLogo', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] },
    );
  } catch (error) {
    console.warn('[game-watcher] Could not start PowerShell foreground watcher:', error);
    return;
  }
  let buffer = '';
  gameWatcherProc.stdout?.on('data', (chunk: Buffer) => {
    buffer += chunk.toString('utf8');
    let newline = buffer.indexOf('\n');
    while (newline >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf('\n');
      if (!line || !line.startsWith('{')) continue;
      try {
        const data = JSON.parse(line) as { fg?: string; titles?: string | string[] };
        const titles = Array.isArray(data.titles) ? data.titles : data.titles ? [data.titles] : [];
        gameRunning = titles.some((t) => IS_GAME_TITLE.test(t) && !IS_OUR_TITLE.test(t));
        const fg = String(data.fg ?? '');
        setGameActive(IS_GAME_TITLE.test(fg) && !IS_OUR_TITLE.test(fg));
      } catch {
        // Ignore partial/non-JSON lines from the helper.
      }
    }
  });
  gameWatcherProc.on('exit', () => {
    gameWatcherProc = null;
    if (!quitting) {
      setTimeout(() => {
        if (!quitting && !gameWatcherProc) startGameWatcher();
      }, 5000);
    }
  });
  gameWatcherProc.on('error', (error) => {
    console.warn('[game-watcher] Helper error:', error);
  });
}

function setGameActive(active: boolean): void {
  if (gameActive === active) return;
  gameActive = active;
  syncShortcuts();
}

// ───────────────────────────── Path of Exile account session ─────────────────────────────

function poeTradeSession() {
  return session.fromPartition(POE_TRADE_PARTITION);
}

async function readPoeSessionCookie(): Promise<string | null> {
  try {
    const cookies = await poeTradeSession().cookies.get({ name: 'POESESSID' });
    const hit = cookies.find((cookie) => (cookie.domain ?? '').includes('pathofexile.com'));
    return hit?.value ?? null;
  } catch {
    return null;
  }
}

/**
 * Confirm the stored pathofexile.com cookie against /api/profile and hand it
 * to the trade module only when the login is genuine. Never exposes the cookie
 * value to renderer processes.
 */
async function refreshTradeAuth(broadcast = true): Promise<TradeAuthState> {
  const cookie = await readPoeSessionCookie();
  if (!cookie) {
    setTradeSessionCookie(null);
    tradeAuth = { loggedIn: false };
  } else {
    const checked = await verifyTradeLogin(cookie);
    if (checked.loggedIn) {
      setTradeSessionCookie(cookie);
      tradeAuth = { loggedIn: true, accountName: checked.accountName };
    } else {
      setTradeSessionCookie(null);
      tradeAuth = { loggedIn: false, ...(checked.error ? { error: checked.error } : {}) };
    }
  }
  if (broadcast) sendToAll('trade-auth', tradeAuth);
  return tradeAuth;
}

/**
 * Open the official pathofexile.com login page in a dedicated persistent
 * session partition. The window title deliberately contains "Exile Trader" so
 * the game-window watcher never mistakes it for the game.
 */
function openTradeLogin(): Promise<TradeAuthState> {
  if (tradeLoginWindow && !tradeLoginWindow.isDestroyed()) {
    tradeLoginWindow.show();
    tradeLoginWindow.focus();
    return Promise.resolve(tradeAuth);
  }
  return new Promise((resolve) => {
    let settled = false;
    let poll: NodeJS.Timeout | null = null;
    const win = new BrowserWindow({
      width: 940,
      height: 780,
      show: true,
      title: TRADE_LOGIN_TITLE,
      autoHideMenuBar: true,
      backgroundColor: '#0b0c11',
      webPreferences: {
        partition: POE_TRADE_PARTITION,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        spellcheck: false,
      },
    });
    tradeLoginWindow = win;
    const keepTitle = () => {
      try {
        if (!win.isDestroyed()) win.setTitle(TRADE_LOGIN_TITLE);
      } catch {
        // ignore
      }
    };
    win.on('page-title-updated', (event) => {
      event.preventDefault();
      keepTitle();
    });
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
      return { action: 'deny' };
    });
    const closeIfLoggedIn = async () => {
      if (win.isDestroyed()) return;
      try {
        const url = win.webContents.getURL();
        if (!url || !/^https?:\/\//i.test(url)) return;
        const parsed = new URL(url);
        const onLoginPage = /\/login\b/i.test(parsed.pathname);
        if (!/pathofexile\.com$/i.test(parsed.hostname) || onLoginPage) return;
        const cookie = await readPoeSessionCookie();
        if (cookie && !win.isDestroyed()) win.close();
      } catch {
        // ignore navigation races
      }
    };
    win.webContents.on('did-navigate', () => {
      keepTitle();
      void closeIfLoggedIn();
    });
    win.webContents.on('did-navigate-in-page', () => keepTitle());
    win.webContents.on('did-finish-load', () => {
      keepTitle();
      void closeIfLoggedIn();
    });
    poll = setInterval(() => void closeIfLoggedIn(), 900);
    poll.unref?.();
    win.on('closed', () => {
      if (poll) clearInterval(poll);
      tradeLoginWindow = null;
      if (settled) return;
      settled = true;
      void refreshTradeAuth(true)
        .then(resolve)
        .catch(() => resolve(tradeAuth));
    });
    void win.loadURL('https://www.pathofexile.com/login').catch((error) => {
      console.warn('[trade-auth] Could not open pathofexile.com login:', error);
    });
  });
}

async function logoutTradeSite(): Promise<TradeAuthState> {
  try {
    await poeTradeSession().clearStorageData({ storages: ['cookies'] });
  } catch {
    // ignore
  }
  setTradeSessionCookie(null);
  tradeAuth = { loggedIn: false };
  sendToAll('trade-auth', tradeAuth);
  return tradeAuth;
}

// ───────────────────────────── IPC ─────────────────────────────

function setupIpc(): void {
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    desktop: true,
    platform: process.platform,
    logPath: logStatus.logPath,
    logPaths: logStatus.files.map((file) => file.path),
    logFound: logStatus.found,
  }));

  ipcMain.handle('overlay:show', () => {
    showOverlay();
    return true;
  });
  ipcMain.handle('overlay:hide', () => {
    hideOverlay();
    return true;
  });
  ipcMain.handle('dashboard:show', () => {
    showMainWindow();
    return true;
  });
  ipcMain.handle('clipboard:copy', (_event, text: unknown) => {
    clipboard.writeText(String(text ?? ''));
    return true;
  });
  ipcMain.handle('shell:open-external', (_event, url: unknown) => {
    const target = String(url ?? '');
    if (!/^https?:\/\//i.test(target)) return false;
    void shell.openExternal(target);
    return true;
  });
  ipcMain.handle('clipboard:read', () => clipboard.readText());
  ipcMain.handle('chat:send', (_event, text: unknown) => sendChatText(String(text ?? '')));
  ipcMain.handle('host:configure', (_event, input: unknown) => {
    const patch = (input && typeof input === 'object' ? input : {}) as Partial<HostConfig>;
    const beforeLogPath = hostConfig.clientLogPath;
    const beforeAuto = hostConfig.autoDetectLog;
    if (typeof patch.overlayKey === 'string' && patch.overlayKey.trim()) hostConfig.overlayKey = patch.overlayKey.trim();
    if (typeof patch.priceCheckKey === 'string' && patch.priceCheckKey.trim()) hostConfig.priceCheckKey = patch.priceCheckKey.trim();
    if (typeof patch.lookupKey === 'string' && patch.lookupKey.trim()) hostConfig.lookupKey = patch.lookupKey.trim();
    if (typeof patch.hideoutKey === 'string' && patch.hideoutKey.trim()) hostConfig.hideoutKey = patch.hideoutKey.trim();
    if (Array.isArray(patch.macros)) {
      hostConfig.macros = patch.macros
        .filter((m): m is HostMacro => Boolean(m) && typeof m === 'object' && typeof (m as HostMacro).id === 'string' && typeof (m as HostMacro).text === 'string')
        .map((m) => ({ id: m.id, text: m.text, hotkey: typeof m.hotkey === 'string' ? m.hotkey : '' }));
    }
    if (typeof patch.clientLogPath === 'string') hostConfig.clientLogPath = patch.clientLogPath.trim();
    if (typeof patch.autoDetectLog === 'boolean') hostConfig.autoDetectLog = patch.autoDetectLog;
    if (typeof patch.closeOverlayOnBlur === 'boolean') hostConfig.closeOverlayOnBlur = patch.closeOverlayOnBlur;
    saveConfig();
    syncShortcuts();
    if (logWatcher && (beforeLogPath !== hostConfig.clientLogPath || beforeAuto !== hostConfig.autoDetectLog)) {
      logWatcher.start({ clientLogPath: hostConfig.clientLogPath, autoDetectLog: hostConfig.autoDetectLog });
    }
    return { ok: true, logPath: logStatus.logPath, logFound: logStatus.found };
  });
  ipcMain.handle('app:log', (_event, message: unknown) => {
    console.log(`[renderer] ${String(message ?? '')}`);
    return true;
  });

  ipcMain.handle('trade:auth', async () => tradeAuth);
  ipcMain.handle('trade:refresh-auth', async () => refreshTradeAuth(true));
  ipcMain.handle('trade:login', async () => openTradeLogin());
  ipcMain.handle('trade:logout', async () => logoutTradeSite());
  ipcMain.handle('trade:travel', async (_event, game: unknown, listingId: unknown) => {
    if (!tradeAuth.loggedIn) {
      return {
        status: 'not-signed-in',
        message: 'Sign in to pathofexile.com in Settings to travel directly from Instant Buyout listings.',
      };
    }
    const result = await travelToHideout(game, listingId);
    if (result.status === 'failed' && /session expired|sign in again|session was rejected/i.test(result.message ?? '')) {
      void refreshTradeAuth(true);
    }
    return result;
  });
}

function sendToAll(channel: string, payload: unknown): void {
  try {
    mainWindow?.webContents.send(channel, payload);
  } catch {
    // ignore destroyed window
  }
  try {
    overlayWindow?.webContents.send(channel, payload);
  } catch {
    // ignore destroyed window
  }
}

// ───────────────────────────── Window, tray & icon ─────────────────────────────

function resolveIconPath(): string | undefined {
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'icon.png') : '',
    path.join(__dirname, '..', 'build', 'icon.png'),
    path.join(__dirname, '..', 'dist', 'icon.png'),
  ].filter(Boolean) as string[];
  return candidates.find((candidate) => {
    try {
      return fs.existsSync(candidate);
    } catch {
      return false;
    }
  });
}

function createAppIcon(size?: number) {
  const iconPath = resolveIconPath();
  if (!iconPath) return undefined;
  try {
    let image = nativeImage.createFromPath(iconPath);
    if (image.isEmpty()) return undefined;
    if (size) image = image.resize({ width: size, height: size, quality: 'best' });
    return image;
  } catch {
    return undefined;
  }
}

function createMainWindow(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    showMainWindow();
    return;
  }
  const icon = resolveIconPath();
  mainWindow = new BrowserWindow({
    width: 1460,
    height: 940,
    minWidth: 1040,
    minHeight: 680,
    show: false,
    title: 'Exile Trader',
    icon,
    backgroundColor: '#0b0c11',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  mainWindow.once('ready-to-show', () => {
    if (!mainWindow) return;
    mainWindow.show();
    mainWindow.focus();
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  // Closing the dashboard hides it to the tray instead of leaving a headless
  // process with no taskbar or tray icon. Quit from the tray menu.
  mainWindow.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    mainWindow?.hide();
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  void mainWindow.loadURL(dashboardUrl());
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function createTray(): void {
  if (tray) return;
  try {
    const icon = createAppIcon(32);
    if (!icon) {
      console.warn('[tray] icon.png not found; tray icon will be unavailable.');
      return;
    }
    tray = new Tray(icon);
    tray.setToolTip('Exile Trader — PoE 1 & 2 trade overlay');
    const menu = Menu.buildFromTemplate([
      {
        label: 'Open Exile Trader',
        click: () => showMainWindow(),
      },
      {
        label: 'Toggle overlay',
        click: () => toggleOverlay(),
      },
      { type: 'separator' },
      {
        label: 'Quit Exile Trader',
        click: () => {
          quitting = true;
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(menu);
    tray.on('click', () => showMainWindow());
    tray.on('double-click', () => showMainWindow());
  } catch (error) {
    console.warn('[tray] Could not create tray icon:', error);
    tray = null;
  }
}

// ───────────────────────────── Startup ─────────────────────────────

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });

  app.whenReady().then(async () => {
    app.setAppUserModelId('dev.exiletrader.app');
    loadConfig();
    setupIpc();

    if (!VITE_DEV_URL) {
      try {
        const started = await startExileTraderServer({
          staticDir: path.join(__dirname, '..', 'dist'),
          desktop: true,
          platform: process.platform,
          extraInfo,
        });
        embeddedServer = started;
        embeddedServerUrl = started.url;
      } catch (error) {
        console.error('[server] Failed to start embedded server:', error);
      }
    }

    createMainWindow();
    createTray();
    createOverlayWindow();

    // Restore a previously signed-in pathofexile.com session (if any).
    void refreshTradeAuth(true);

    logWatcher = new ClientLogWatcher(
      (line, game) => sendToAll('log:whisper', { line, game, at: Date.now() }),
      (status) => {
        logStatus = status;
        extraInfo.logPath = status.logPath;
        extraInfo.logFound = status.found;
        extraInfo.logPaths = status.files.map((file) => file.path);
      },
    );
    logWatcher.start({ clientLogPath: hostConfig.clientLogPath, autoDetectLog: hostConfig.autoDetectLog });
    const initial = logWatcher.status();
    logStatus = initial;
    extraInfo.logPath = initial.logPath;
    extraInfo.logFound = initial.found;
    extraInfo.logPaths = initial.files.map((file) => file.path);

    try {
      uIOhook.start();
    } catch (error) {
      console.warn('[keys] uiohook failed to start; macros will fall back to clipboard copy.', error);
    }

    startGameWatcher();
    syncShortcuts();
  });

  app.on('before-quit', () => {
    quitting = true;
    try {
      tray?.destroy();
      tray = null;
    } catch {
      // ignore
    }
    try {
      gameWatcherProc?.kill();
    } catch {
      // ignore
    }
    try {
      globalShortcut.unregisterAll();
    } catch {
      // ignore
    }
    try {
      uIOhook.stop();
    } catch {
      // ignore
    }
    logWatcher?.stop();
    if (embeddedServer) void embeddedServer.close();
  });

  app.on('window-all-closed', () => {
    // With a tray icon the app keeps running in the background; without one
    // (tray creation failed) fall back to normal quit-on-close behaviour.
    if (!tray) app.quit();
  });
}
