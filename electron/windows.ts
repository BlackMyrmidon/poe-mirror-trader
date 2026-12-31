import { BrowserWindow, Menu, nativeImage, screen, shell, Tray } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

/** Width of the transparent overlay strip on the right edge of the display. */
const OVERLAY_WIDTH = 620;
/** Width of the separate, movable in-person trade requests overlay. */
const TRADE_OVERLAY_WIDTH = 392;
const TRADE_OVERLAY_DEFAULT_HEIGHT = 360;
const TRADE_OVERLAY_DOT_SIZE = 42;
/** Window opacity while a chat command is being handed to the game. */
const CHAT_FADE_OPACITY = 0.45;
const CHAT_FADE_MS = 120;

export interface WindowManagerDeps {
  /** Base URL of the local UI (Vite dev server or embedded server). */
  baseUrl: () => string;
  isQuitting: () => boolean;
  getGameState: () => { gameActive: boolean; gameRunning: boolean };
  shouldHideOverlayOnBlur: () => boolean;
  broadcast: (channel: string, payload: unknown) => void;
  onShortcutsChanged: () => void;
  onQuitRequested: () => void;
  /** Windows shutdown/restart/logoff: allow windows to close instead of hiding to tray. */
  onSessionEnd?: () => void;
  /** Previously saved x/y position for the trade requests overlay. */
  getTradeOverlayBounds?: () => { x: number; y: number } | null;
  /** Persist the trade requests overlay position after the user drags it. */
  saveTradeOverlayBounds?: (bounds: { x: number; y: number }) => void;
}

export interface WindowManager {
  createMainWindow: () => void;
  showMainWindow: () => void;
  createTray: () => void;
  createOverlayWindow: () => void;
  showOverlay: () => void;
  hideOverlay: () => void;
  toggleOverlay: () => void;
  setOverlayLocked: (locked: boolean) => void;
  fadeOverlayForChat: (faded: boolean) => void;
  waitForOverlayReady: (timeoutMs: number) => Promise<void>;
  getMainWindow: () => BrowserWindow | null;
  getOverlayWindow: () => BrowserWindow | null;
  isOverlayVisible: () => boolean;
  isOverlayShownOverGame: () => boolean;
  isOverlayLoaded: () => boolean;
  createTradeOverlayWindow: () => void;
  showTradeOverlay: () => void;
  showTradeOverlayInactive: () => void;
  hideTradeOverlay: () => void;
  toggleTradeOverlay: () => void;
  setTradeOverlayLocked: (locked: boolean) => void;
  fadeTradeOverlayForChat: (faded: boolean) => void;
  resizeTradeOverlay: (width: number, height: number) => void;
  getTradeOverlayWindow: () => BrowserWindow | null;
  isTradeOverlayVisible: () => boolean;
  hasTray: () => boolean;
  destroyTray: () => void;
}

/** Owns the dashboard window, transparent overlays and system tray. */
export function createWindowManager(deps: WindowManagerDeps): WindowManager {
  let mainWindow: BrowserWindow | null = null;
  let tray: Tray | null = null;
  let overlayWindow: BrowserWindow | null = null;
  let overlayVisible = false;
  let overlayShownOverGame = false;
  let overlayLoaded = false;
  let overlayLocked = false;
  let overlayChatFade = false;
  let tradeOverlayWindow: BrowserWindow | null = null;
  let tradeOverlayVisible = false;
  const opacityTimers = new WeakMap<BrowserWindow, ReturnType<typeof setInterval>>();

  function cancelOpacityTimer(win: BrowserWindow): void {
    const timer = opacityTimers.get(win);
    if (timer) {
      clearInterval(timer);
      opacityTimers.delete(win);
    }
  }

  function setWindowOpacityNow(win: BrowserWindow, opacity: number): void {
    cancelOpacityTimer(win);
    try {
      if (!win.isDestroyed()) win.setOpacity(Math.max(0, Math.min(1, opacity)));
    } catch {
      // Opacity is a visual nicety; never let it break window management.
    }
  }

  function fadeWindowOpacity(win: BrowserWindow, target: number, durationMs = CHAT_FADE_MS): void {
    if (win.isDestroyed()) return;
    cancelOpacityTimer(win);
    let start = 1;
    try {
      start = win.getOpacity();
    } catch {
      start = 1;
    }
    const clamped = Math.max(0, Math.min(1, target));
    if (Math.abs(start - clamped) < 0.01 || durationMs <= 0) {
      setWindowOpacityNow(win, clamped);
      return;
    }
    const startedAt = Date.now();
    const tick = () => {
      if (win.isDestroyed()) {
        cancelOpacityTimer(win);
        return;
      }
      const progress = Math.min(1, (Date.now() - startedAt) / durationMs);
      try {
        win.setOpacity(start + (clamped - start) * progress);
      } catch {
        cancelOpacityTimer(win);
        return;
      }
      if (progress >= 1) cancelOpacityTimer(win);
    };
    const timer = setInterval(tick, 16);
    opacityTimers.set(win, timer);
    tick();
  }

  function fadeOverlayForChat(faded: boolean): void {
    overlayChatFade = faded;
    if (!overlayWindow || overlayWindow.isDestroyed()) return;
    fadeWindowOpacity(overlayWindow, faded ? CHAT_FADE_OPACITY : 1);
  }

  function fadeTradeOverlayForChat(faded: boolean): void {
    if (!tradeOverlayWindow || tradeOverlayWindow.isDestroyed()) return;
    fadeWindowOpacity(tradeOverlayWindow, faded ? CHAT_FADE_OPACITY : 1);
  }

  function overlayUrl(): string {
    return `${deps.baseUrl().replace(/\/+$/, '')}/?overlay=1`;
  }

  function tradeOverlayUrl(): string {
    return `${deps.baseUrl().replace(/\/+$/, '')}/?tradeOverlay=1`;
  }

  function dashboardUrl(): string {
    return `${deps.baseUrl().replace(/\/+$/, '')}/?desktop=1`;
  }

  function awaitOverlayReady(timeoutMs: number): Promise<void> {
    if (overlayLoaded || !overlayWindow) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, timeoutMs);
      overlayWindow?.webContents.once('did-finish-load', () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  function bindSessionEnd(win: BrowserWindow): void {
    const handle = () => deps.onSessionEnd?.();
    win.on('query-session-end', handle);
    win.on('session-end', handle);
  }

  function positionOverlay(): void {
    if (!overlayWindow) return;
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const area = display.workArea;
    const width = Math.min(OVERLAY_WIDTH, area.width - 16);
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
      width: OVERLAY_WIDTH,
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
    bindSessionEnd(overlayWindow);
    overlayWindow.webContents.setWindowOpenHandler(({ url }) => {
      void shell.openExternal(url);
      return { action: 'deny' };
    });
    overlayWindow.webContents.on('did-finish-load', () => {
      overlayLoaded = true;
    });
    overlayWindow.on('blur', () => {
      // While a chat command is being handed to the game the HUD only fades;
      // do not queue a hide-on-blur for it.
      if (!overlayVisible || overlayChatFade) return;
      setTimeout(() => {
        if (
          overlayVisible &&
          !overlayLocked &&
          !overlayChatFade &&
          overlayWindow &&
          !overlayWindow.isFocused() &&
          deps.shouldHideOverlayOnBlur()
        ) {
          hideOverlay();
        }
      }, 160);
    });
    overlayWindow.on('close', (event) => {
      if (!deps.isQuitting()) {
        event.preventDefault();
        hideOverlay();
      }
    });
    overlayWindow.on('closed', () => {
      overlayWindow = null;
      overlayLoaded = false;
      overlayLocked = false;
    });
    void overlayWindow.loadURL(overlayUrl());
  }

  function applyOverlayLock(locked: boolean): void {
    overlayLocked = locked;
    deps.broadcast('overlay:locked', locked);
  }

  function setOverlayLocked(locked: boolean): void {
    if (overlayLocked === locked) return;
    applyOverlayLock(locked);
  }

  function showOverlay(): void {
    if (!overlayWindow) return;
    overlayShownOverGame = deps.getGameState().gameActive;
    positionOverlay();
    overlayVisible = true;
    overlayChatFade = false;
    setWindowOpacityNow(overlayWindow, 1);
    if (overlayLocked) applyOverlayLock(false);
    overlayWindow.show();
    overlayWindow.focus();
    deps.broadcast('overlay:visibility', true);
    deps.onShortcutsChanged();
  }

  function hideOverlay(): void {
    if (!overlayWindow) return;
    overlayChatFade = false;
    setWindowOpacityNow(overlayWindow, 1);
    overlayWindow.hide();
    overlayVisible = false;
    overlayShownOverGame = false;
    if (overlayLocked) applyOverlayLock(false);
    deps.broadcast('overlay:visibility', false);
    deps.onShortcutsChanged();
  }

  function toggleOverlay(): void {
    if (overlayVisible) hideOverlay();
    else showOverlay();
  }

  function defaultTradeOverlayBounds(): { x: number; y: number; width: number; height: number } {
    const area = screen.getPrimaryDisplay().workArea;
    const width = Math.min(TRADE_OVERLAY_WIDTH, area.width - 16);
    const height = Math.min(TRADE_OVERLAY_DEFAULT_HEIGHT, area.height - 32);
    return {
      x: area.x + area.width - width - 24,
      y: area.y + Math.max(24, Math.round((area.height - height) / 2) - 60),
      width,
      height,
    };
  }

  function initialTradeOverlayBounds(): { x: number; y: number; width: number; height: number } {
    const saved = deps.getTradeOverlayBounds?.();
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      const width = TRADE_OVERLAY_WIDTH;
      const height = TRADE_OVERLAY_DEFAULT_HEIGHT;
      const display = screen.getDisplayMatching({ x: saved.x, y: saved.y, width, height });
      const area = display.workArea;
      const onScreen =
        saved.x + width > area.x + 40 &&
        saved.x < area.x + area.width - 40 &&
        saved.y + 36 > area.y &&
        saved.y < area.y + area.height - 36;
      if (onScreen) {
        return {
          x: Math.min(Math.max(saved.x, area.x), area.x + Math.max(0, area.width - width)),
          y: Math.min(Math.max(saved.y, area.y), area.y + Math.max(0, area.height - height)),
          width,
          height,
        };
      }
    }
    return defaultTradeOverlayBounds();
  }

  function createTradeOverlayWindow(): void {
    if (tradeOverlayWindow && !tradeOverlayWindow.isDestroyed()) return;
    const bounds = initialTradeOverlayBounds();
    tradeOverlayWindow = new BrowserWindow({
      ...bounds,
      show: false,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      resizable: false,
      movable: true,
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
    tradeOverlayWindow.setBackgroundColor('#00000000');
    tradeOverlayWindow.setAlwaysOnTop(true, 'screen-saver');
    tradeOverlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    tradeOverlayWindow.setMenu(null);
    bindSessionEnd(tradeOverlayWindow);
    tradeOverlayWindow.webContents.setWindowOpenHandler(({ url }) => {
      void shell.openExternal(url);
      return { action: 'deny' };
    });
    tradeOverlayWindow.on('focus', () => deps.broadcast('trade-overlay:focus', true));
    tradeOverlayWindow.on('blur', () => deps.broadcast('trade-overlay:focus', false));
    tradeOverlayWindow.on('moved', () => {
      if (!tradeOverlayWindow || tradeOverlayWindow.isDestroyed()) return;
      const [x, y] = tradeOverlayWindow.getPosition();
      deps.saveTradeOverlayBounds?.({ x, y });
    });
    tradeOverlayWindow.on('close', (event) => {
      if (!deps.isQuitting()) {
        event.preventDefault();
        hideTradeOverlay();
      }
    });
    tradeOverlayWindow.on('closed', () => {
      tradeOverlayWindow = null;
      tradeOverlayVisible = false;
    });
    void tradeOverlayWindow.loadURL(tradeOverlayUrl());
  }

  function showTradeOverlay(): void {
    if (!tradeOverlayWindow || tradeOverlayWindow.isDestroyed()) createTradeOverlayWindow();
    if (!tradeOverlayWindow) return;
    tradeOverlayVisible = true;
    setWindowOpacityNow(tradeOverlayWindow, 1);
    tradeOverlayWindow.show();
    tradeOverlayWindow.focus();
    deps.broadcast('trade-overlay:visibility', true);
  }

  function showTradeOverlayInactive(): void {
    if (!tradeOverlayWindow || tradeOverlayWindow.isDestroyed()) createTradeOverlayWindow();
    if (!tradeOverlayWindow) return;
    tradeOverlayVisible = true;
    // Already visible: leave focus exactly as it is (do not pull it away from
    // the game or from a user who is clicking the overlay).
    if (tradeOverlayWindow.isVisible()) return;
    setWindowOpacityNow(tradeOverlayWindow, 1);
    tradeOverlayWindow.showInactive();
    deps.broadcast('trade-overlay:visibility', true);
  }

  function hideTradeOverlay(): void {
    if (!tradeOverlayWindow || tradeOverlayWindow.isDestroyed()) return;
    setWindowOpacityNow(tradeOverlayWindow, 1);
    tradeOverlayWindow.hide();
    tradeOverlayVisible = false;
    deps.broadcast('trade-overlay:visibility', false);
  }

  function toggleTradeOverlay(): void {
    if (tradeOverlayVisible) hideTradeOverlay();
    else showTradeOverlay();
  }

  function setTradeOverlayLocked(locked: boolean): void {
    try {
      tradeOverlayWindow?.setMovable(!locked);
    } catch {
      // ignore destroyed window
    }
    deps.broadcast('trade-overlay:locked', locked);
  }

  function resizeTradeOverlay(width: number, height: number): void {
    if (
      !tradeOverlayWindow ||
      tradeOverlayWindow.isDestroyed() ||
      !Number.isFinite(width) ||
      !Number.isFinite(height)
    ) {
      return;
    }
    const bounds = tradeOverlayWindow.getBounds();
    const display = screen.getDisplayMatching(bounds);
    const area = display.workArea;
    const maxWidth = Math.max(TRADE_OVERLAY_DOT_SIZE, area.width - 16);
    const maxHeight = Math.max(TRADE_OVERLAY_DOT_SIZE, area.height - 16);
    const nextWidth = Math.max(TRADE_OVERLAY_DOT_SIZE, Math.min(maxWidth, Math.round(width)));
    const nextHeight = Math.max(TRADE_OVERLAY_DOT_SIZE, Math.min(maxHeight, Math.round(height)));
    const nextX = Math.max(area.x, Math.min(bounds.x, area.x + area.width - nextWidth));
    const nextY = Math.max(area.y, Math.min(bounds.y, area.y + area.height - nextHeight));
    if (bounds.width === nextWidth && bounds.height === nextHeight && bounds.x === nextX && bounds.y === nextY) {
      return;
    }
    tradeOverlayWindow.setBounds({ x: nextX, y: nextY, width: nextWidth, height: nextHeight }, false);
  }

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
      title: 'PoE Mirror Trader',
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
    bindSessionEnd(mainWindow);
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
      if (deps.isQuitting()) return;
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
      tray.setToolTip('PoE Mirror Trader — PoE 1 & 2 trade overlay');
      const menu = Menu.buildFromTemplate([
        {
          label: 'Open PoE Mirror Trader',
          click: () => showMainWindow(),
        },
        {
          label: 'Toggle overlay',
          click: () => toggleOverlay(),
        },
        {
          label: 'Toggle trade overlay',
          click: () => toggleTradeOverlay(),
        },
        { type: 'separator' },
        {
          label: 'Quit PoE Mirror Trader',
          click: () => deps.onQuitRequested(),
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

  function destroyTray(): void {
    try {
      tray?.destroy();
      tray = null;
    } catch {
      // ignore
    }
  }

  return {
    createMainWindow,
    showMainWindow,
    createTray,
    createOverlayWindow,
    showOverlay,
    hideOverlay,
    toggleOverlay,
    setOverlayLocked,
    fadeOverlayForChat,
    waitForOverlayReady: awaitOverlayReady,
    getMainWindow: () => mainWindow,
    getOverlayWindow: () => overlayWindow,
    isOverlayVisible: () => overlayVisible,
    isOverlayShownOverGame: () => overlayShownOverGame,
    isOverlayLoaded: () => overlayLoaded,
    createTradeOverlayWindow,
    showTradeOverlay,
    showTradeOverlayInactive,
    hideTradeOverlay,
    toggleTradeOverlay,
    setTradeOverlayLocked,
    fadeTradeOverlayForChat,
    resizeTradeOverlay,
    getTradeOverlayWindow: () => tradeOverlayWindow,
    isTradeOverlayVisible: () => tradeOverlayVisible,
    hasTray: () => Boolean(tray),
    destroyTray,
  };
}
