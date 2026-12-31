import { app, clipboard, ipcMain, shell } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { uIOhook } from 'uiohook-napi';
import { startPoeMirrorTraderServer } from '../server/standalone';
import type { GameId } from '../src/core/types';
import { ClientLogWatcher, type LogStatus } from './clientLog';
import { createGameWatcher, focusGameWindow } from './gameWatcher';
import {
  createInputService,
  createShortcutManager,
  readClipboardSafe,
  type HostMacro,
  type ShortcutManager,
} from './hotkeys';
import { createTradeAuthService } from './tradeAuth';
import { createWindowManager } from './windows';

interface HostConfig {
  overlayKey: string;
  priceCheckKey: string;
  lookupKey: string;
  hideoutKey: string;
  macros: HostMacro[];
  clientLogPath: string;
  autoDetectLog: boolean;
  closeOverlayOnBlur: boolean;
  tradeOverlayBounds?: { x: number; y: number };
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

let hostConfig: HostConfig = { ...DEFAULT_CONFIG };
let configPath = '';
let embeddedServer: { close: () => Promise<void> } | null = null;
let embeddedServerUrl: string | null = null;
let logWatcher: ClientLogWatcher | null = null;
let logStatus: LogStatus = { found: false, logPath: null, files: [] };
let gameActive = false;
let gameRunning = false;
let activeGame: GameId | null = null;
let quitting = false;
const extraInfo: Record<string, unknown> = { logPath: null, logFound: false };
const VITE_DEV_URL = process.env.VITE_DEV_SERVER_URL || '';

// ───────────────────────────── Config ─────────────────────────────

const LEGACY_USER_DATA_NAME = 'exile-trader';

/**
 * Preserve settings, hotkeys, Client.txt configuration and renderer storage
 * from the pre-rename profile the first time PoE Mirror Trader starts.
 */
function migrateLegacyUserData(): void {
  try {
    const current = app.getPath('userData');
    const defaultCurrent = path.join(app.getPath('appData'), app.getName());
    // Only migrate the real profile, never a custom --user-data-dir (tests,
    // portable test launches or development sandboxes).
    if (path.resolve(current).toLowerCase() !== path.resolve(defaultCurrent).toLowerCase()) return;
    const legacy = path.join(app.getPath('appData'), LEGACY_USER_DATA_NAME);
    if (current === legacy || !fs.existsSync(legacy)) return;
    const currentEmpty = !fs.existsSync(current) || fs.readdirSync(current).length === 0;
    if (!currentEmpty) return;
    fs.mkdirSync(path.dirname(current), { recursive: true });
    fs.cpSync(legacy, current, { recursive: true });
    console.log(`[config] Migrated legacy app data from ${legacy} to ${current}`);
  } catch (error) {
    console.warn('[config] Could not migrate legacy app data:', error);
  }
}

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

// ───────────────────────────── Services ─────────────────────────────

function baseUrl(): string {
  return VITE_DEV_URL || embeddedServerUrl || 'http://127.0.0.1:4173';
}

let shortcuts: ShortcutManager | null = null;

const windows = createWindowManager({
  baseUrl,
  isQuitting: () => quitting,
  getGameState: () => ({ gameActive, gameRunning }),
  shouldHideOverlayOnBlur: () => hostConfig.closeOverlayOnBlur,
  broadcast: (channel, payload) => sendToAll(channel, payload),
  onShortcutsChanged: () => shortcuts?.sync(),
  onQuitRequested: () => {
    quitting = true;
    app.quit();
  },
  onSessionEnd: () => {
    if (quitting) return;
    // Windows logoff/shutdown does not emit before-quit first. Mark quitting
    // and close normally so close-to-tray handlers cannot stall the session.
    quitting = true;
    app.quit();
  },
  getTradeOverlayBounds: () => hostConfig.tradeOverlayBounds ?? null,
  saveTradeOverlayBounds: (bounds) => {
    hostConfig.tradeOverlayBounds = { x: Math.round(bounds.x), y: Math.round(bounds.y) };
    saveConfig();
  },
});

const input = createInputService({
  getGameState: () => ({ gameActive, gameRunning }),
  isOverlayVisible: () => windows.isOverlayVisible(),
  isOverlayShownOverGame: () => windows.isOverlayShownOverGame(),
  fadeOverlayForChat: (faded) => windows.fadeOverlayForChat(faded),
  isTradeOverlayVisible: () => windows.isTradeOverlayVisible(),
  fadeTradeOverlayForChat: (faded) => windows.fadeTradeOverlayForChat(faded),
  focusGameWindow,
  onMacroTrigger: (id, text) => {
    try {
      windows.getMainWindow()?.webContents.send('macro:trigger', { id, text });
    } catch {
      // ignore destroyed window
    }
  },
});

const tradeAuth = createTradeAuthService((channel, payload) => sendToAll(channel, payload));

const gameWatcher = createGameWatcher({
  isQuitting: () => quitting,
  onChange: (state) => {
    gameRunning = state.gameRunning;
    activeGame = state.gameActive ? state.activeGame : null;
    if (gameActive !== state.gameActive) {
      gameActive = state.gameActive;
      shortcuts?.sync();
    }
  },
});

shortcuts = createShortcutManager({
  getConfig: () => hostConfig,
  shouldRegister: () => gameActive || windows.isOverlayVisible(),
  toggleOverlay: () => windows.toggleOverlay(),
  priceCheck: () => void priceCheckHotkey(),
  lookup: () => void lookupHotkey(),
  hideout: () => hideoutHotkey(),
  sendMacro: (macro) => void input.sendChatText(macro.text, { fromHotkey: true, macroId: macro.id }),
});

// ───────────────────────────── Hotkey actions ─────────────────────────────

let priceCheckBusy = false;
async function priceCheckHotkey(): Promise<void> {
  if (priceCheckBusy) return;
  priceCheckBusy = true;
  try {
    // If the overlay is still visible while returning to the game, the window
    // watcher may not have reported the game as foreground yet. Wait briefly
    // before deciding whether to copy a hovered item or read the clipboard, so
    // a fast Ctrl+D cannot re-open the previously checked item.
    const copyFromGame =
      gameActive || (gameRunning && windows.isOverlayVisible() && (await input.waitForGameFocus(600)));
    // Copy the hovered item (advanced Ctrl+Alt+C) while the game still has
    // focus, then show the overlay.
    const text = copyFromGame ? await input.copyHoveredItemText() : await readClipboardSafe();
    windows.showOverlay();
    await windows.waitForOverlayReady(2500);
    windows.getOverlayWindow()?.webContents.send('overlay:clipboard-item', {
      text,
      pinned: true,
      at: Date.now(),
      game: copyFromGame ? (activeGame ?? undefined) : undefined,
    });
  } finally {
    priceCheckBusy = false;
  }
}

/**
 * Ctrl + Q: open the wiki / PoE2DB (or PoEDB) chooser for the hovered item's
 * type. When the game is focused the hovered item is copied first, exactly like
 * the price-check hotkey, but no trade search is started.
 */
let lookupBusy = false;
async function lookupHotkey(): Promise<void> {
  if (lookupBusy) return;
  lookupBusy = true;
  try {
    const overlayWasVisible = windows.isOverlayVisible();
    const fromGame = gameActive && !overlayWasVisible;
    const text = fromGame ? await input.copyHoveredItemText() : await readClipboardSafe();
    if (!overlayWasVisible) windows.showOverlay();
    await windows.waitForOverlayReady(2500);
    windows.getOverlayWindow()?.webContents.send('overlay:lookup-item', {
      text,
      fromGame,
      overlayWasVisible,
      at: Date.now(),
      game: fromGame ? (activeGame ?? undefined) : undefined,
    });
  } finally {
    lookupBusy = false;
  }
}

/** Built-in hideout teleport (/hideout) — does not depend on Toolbox macros. */
function hideoutHotkey(): void {
  void input.sendChatText('/hideout', { fromHotkey: true });
}

// ───────────────────────────── IPC ─────────────────────────────

function sendToAll(channel: string, payload: unknown): void {
  try {
    windows.getMainWindow()?.webContents.send(channel, payload);
  } catch {
    // ignore destroyed window
  }
  try {
    windows.getOverlayWindow()?.webContents.send(channel, payload);
  } catch {
    // ignore destroyed window
  }
  try {
    windows.getTradeOverlayWindow()?.webContents.send(channel, payload);
  } catch {
    // ignore destroyed window
  }
}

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
    windows.showOverlay();
    return true;
  });
  ipcMain.handle('overlay:hide', () => {
    windows.hideOverlay();
    return true;
  });
  ipcMain.handle('overlay:lock', (_event, locked: unknown) => {
    windows.setOverlayLocked(Boolean(locked));
    return true;
  });
  ipcMain.handle('trade-overlay:show', () => {
    windows.showTradeOverlay();
    return true;
  });
  ipcMain.handle('trade-overlay:show-inactive', () => {
    windows.showTradeOverlayInactive();
    return true;
  });
  ipcMain.handle('trade-overlay:hide', () => {
    windows.hideTradeOverlay();
    return true;
  });
  ipcMain.handle('trade-overlay:toggle', () => {
    windows.toggleTradeOverlay();
    return true;
  });
  ipcMain.handle('trade-overlay:lock', (_event, locked: unknown) => {
    windows.setTradeOverlayLocked(Boolean(locked));
    return true;
  });
  ipcMain.handle('trade-overlay:resize', (_event, width: unknown, height: unknown) => {
    windows.resizeTradeOverlay(Number(width), Number(height));
    return true;
  });
  ipcMain.handle('dashboard:show', () => {
    windows.showMainWindow();
    return true;
  });
  ipcMain.handle('settings:open', (_event, section: unknown) => {
    windows.showMainWindow();
    const main = windows.getMainWindow();
    if (main) {
      const payload = {
        view: 'settings',
        section: section === 'trading' || section === 'overlay' || section === 'controls' ? section : 'overlay',
      };
      const send = () => {
        if (!main.isDestroyed()) main.webContents.send('app:open-view', payload);
      };
      if (main.webContents.isLoading()) main.webContents.once('did-finish-load', send);
      else send();
    }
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
  ipcMain.handle('chat:send', (_event, text: unknown) => input.sendChatText(String(text ?? '')));
  ipcMain.handle('host:configure', (_event, inputPayload: unknown) => {
    const patch = (inputPayload && typeof inputPayload === 'object' ? inputPayload : {}) as Partial<HostConfig>;
    const beforeLogPath = hostConfig.clientLogPath;
    const beforeAuto = hostConfig.autoDetectLog;
    if (typeof patch.overlayKey === 'string' && patch.overlayKey.trim())
      hostConfig.overlayKey = patch.overlayKey.trim();
    if (typeof patch.priceCheckKey === 'string' && patch.priceCheckKey.trim())
      hostConfig.priceCheckKey = patch.priceCheckKey.trim();
    if (typeof patch.lookupKey === 'string' && patch.lookupKey.trim()) hostConfig.lookupKey = patch.lookupKey.trim();
    if (typeof patch.hideoutKey === 'string' && patch.hideoutKey.trim())
      hostConfig.hideoutKey = patch.hideoutKey.trim();
    if (Array.isArray(patch.macros)) {
      hostConfig.macros = patch.macros
        .filter(
          (m): m is HostMacro =>
            Boolean(m) &&
            typeof m === 'object' &&
            typeof (m as HostMacro).id === 'string' &&
            typeof (m as HostMacro).text === 'string',
        )
        .map((m) => ({ id: m.id, text: m.text, hotkey: typeof m.hotkey === 'string' ? m.hotkey : '' }));
    }
    if (typeof patch.clientLogPath === 'string') hostConfig.clientLogPath = patch.clientLogPath.trim();
    if (typeof patch.autoDetectLog === 'boolean') hostConfig.autoDetectLog = patch.autoDetectLog;
    if (typeof patch.closeOverlayOnBlur === 'boolean') hostConfig.closeOverlayOnBlur = patch.closeOverlayOnBlur;
    saveConfig();
    shortcuts?.sync();
    if (logWatcher && (beforeLogPath !== hostConfig.clientLogPath || beforeAuto !== hostConfig.autoDetectLog)) {
      logWatcher.start({ clientLogPath: hostConfig.clientLogPath, autoDetectLog: hostConfig.autoDetectLog });
    }
    return { ok: true, logPath: logStatus.logPath, logFound: logStatus.found };
  });
  ipcMain.handle('app:log', (_event, message: unknown) => {
    console.log(`[renderer] ${String(message ?? '')}`);
    return true;
  });

  ipcMain.handle('trade:auth', async () => tradeAuth.getState());
  ipcMain.handle('trade:refresh-auth', async () => tradeAuth.refresh(true));
  ipcMain.handle('trade:login', async () => tradeAuth.login());
  ipcMain.handle('trade:logout', async () => tradeAuth.logout());
  ipcMain.handle('trade:travel', async (_event, game: unknown, listingId: unknown) =>
    tradeAuth.travel(game, listingId),
  );
}

// ───────────────────────────── Startup ─────────────────────────────

migrateLegacyUserData();
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    windows.showMainWindow();
  });

  app.whenReady().then(async () => {
    app.setAppUserModelId('dev.poemirrortrader.app');
    loadConfig();
    setupIpc();

    if (!VITE_DEV_URL) {
      try {
        const started = await startPoeMirrorTraderServer({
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

    windows.createMainWindow();
    windows.createTray();
    windows.createOverlayWindow();
    windows.createTradeOverlayWindow();

    // Restore a previously signed-in pathofexile.com session (if any).
    void tradeAuth.refresh(true);

    logWatcher = new ClientLogWatcher(
      (line, game) => sendToAll('log:whisper', { line, game, at: Date.now() }),
      (status) => {
        logStatus = status;
        extraInfo.logPath = status.logPath;
        extraInfo.logFound = status.found;
        extraInfo.logPaths = status.files.map((file) => file.path);
      },
      (line, game) => sendToAll('log:game-event', { line, game, at: Date.now() }),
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

    gameWatcher.start();
    shortcuts?.sync();
  });

  app.on('before-quit', () => {
    quitting = true;
    windows.destroyTray();
    gameWatcher.stop();
    shortcuts?.dispose();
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
    if (!windows.hasTray()) app.quit();
  });
}
