import { BrowserWindow, Menu, nativeImage, screen, shell, Tray } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

/** Width of the transparent overlay strip on the right edge of the display. */
const OVERLAY_WIDTH = 620;
/** Width of the separate, movable in-person trade requests overlay. */
const TRADE_OVERLAY_WIDTH = 392;
const TRADE_OVERLAY_DEFAULT_HEIGHT = 360;
const TRADE_OVERLAY_DOT_SIZE = 42;

export interface WindowManagerDeps {
  /** Base URL of the local UI (Vite dev server or embedded server). */
  baseUrl: () => string;
  isQuitting: () => boolean;
  getGameState: () => { gameActive: boolean; gameRunning: boolean };
  shouldHideOverlayOnBlur: () => boolean;
  broadcast: (channel: string, payload: unknown) => void;
  onShortcutsChanged: () => void;
  onQuitRequested: () => void;
  /** Previously saved x/y position for the trade requests overlay. */
  getTradeOverlayBounds?: () => { x: number; y: number } | null;
  /** Persist the trade requests overlay position after the user drags it. */
  saveTradeOverlayBounds?: (bounds: { x: number; y: number }) => void;
  /** Persisted lock-open state for the main overlay. */
  getOverlayLocked?: () => boolean;
  saveOverlayLocked?: (locked: boolean) => void;
}

export interface WindowManager {
  createMainWindow: () => void;
  showMainWindow: () => void;
  createTray: () => void;
  createOverlayWindow: () => void;
  /** Show the main overlay; `activate: false` displays it without taking focus. */
  showOverlay: (options?: { activate?: boolean }) => void;
  /** Focus the visible overlay, e.g. when opening the keyboard-driven lookup chooser. */
  focusOverlay: () => void;
  hideOverlay: () => void;
  toggleOverlay: () => void;
  /** Hide an unfocused overlay after the foreground game loses focus (respects lock and settings). */
  handleGameFocusLost: () => void;
  /** Hide an unfocused overlay when the user clicks or presses a key in the game. */
  handleGameInput: () => void;
  /** Toggle click-through for the transparent parts of the overlay strip. */
  setOverlayClickThrough: (clickThrough: boolean) => void;
  setOverlayLocked: (locked: boolean) => void;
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
  let overlayClickThrough = true;
  let tradeOverlayWindow: BrowserWindow | null = null;
  let tradeOverlayVisible = false;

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
    overlayLocked = Boolean(deps.getOverlayLocked?.());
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
    applyOverlayClickThrough(true);
    overlayWindow.webContents.setWindowOpenHandler(({ url }) => {
      void shell.openExternal(url);
      return { action: 'deny' };
    });
    overlayWindow.webContents.on('did-finish-load', () => {
      overlayLoaded = true;
    });
    overlayWindow.on('blur', hideOverlayIfUnfocused);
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
      overlayClickThrough = true;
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
    deps.saveOverlayLocked?.(locked);
  }

  function hideOverlayIfUnfocused(): void {
    setTimeout(() => {
      if (
        overlayVisible &&
        !overlayLocked &&
        overlayWindow &&
        !overlayWindow.isDestroyed() &&
        !overlayWindow.isFocused() &&
        deps.shouldHideOverlayOnBlur()
      ) {
        hideOverlay();
      }
    }, 160);
  }

  function applyOverlayClickThrough(clickThrough: boolean): void {
    overlayClickThrough = clickThrough;
    if (!overlayWindow || overlayWindow.isDestroyed()) return;
    try {
      overlayWindow.setIgnoreMouseEvents(clickThrough, clickThrough ? { forward: true } : undefined);
    } catch {
      // Ignore platforms/windows where the click-through flag cannot be toggled.
    }
  }

  function setOverlayClickThrough(clickThrough: boolean): void {
    if (overlayClickThrough === clickThrough) return;
    applyOverlayClickThrough(clickThrough);
  }

  function showOverlay(options: { activate?: boolean } = {}): void {
    if (!overlayWindow) return;
    overlayShownOverGame = deps.getGameState().gameActive;
    positionOverlay();
    overlayVisible = true;
    // Start click-through until the renderer reports the pointer over the HUD.
    applyOverlayClickThrough(true);
    if (options.activate === false) {
      // Price checks triggered from the game must leave keyboard/mouse focus in
      // the game so Ctrl+click vendor/item interactions work immediately.
      overlayWindow.showInactive();
    } else {
      overlayWindow.show();
      overlayWindow.focus();
    }
    deps.broadcast('overlay:visibility', true);
    deps.broadcast('overlay:locked', overlayLocked);
    deps.onShortcutsChanged();
  }

  function focusOverlay(): void {
    if (!overlayWindow || overlayWindow.isDestroyed() || !overlayVisible) return;
    overlayWindow.focus();
  }

  function hideOverlay(): void {
    if (!overlayWindow) return;
    overlayWindow.hide();
    overlayVisible = false;
    overlayShownOverGame = false;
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
    tradeOverlayWindow.showInactive();
    deps.broadcast('trade-overlay:visibility', true);
  }

  function hideTradeOverlay(): void {
    if (!tradeOverlayWindow || tradeOverlayWindow.isDestroyed()) return;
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
    focusOverlay,
    hideOverlay,
    toggleOverlay,
    handleGameFocusLost: hideOverlayIfUnfocused,
    handleGameInput: hideOverlayIfUnfocused,
    setOverlayClickThrough,
    setOverlayLocked,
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
    resizeTradeOverlay,
    getTradeOverlayWindow: () => tradeOverlayWindow,
    isTradeOverlayVisible: () => tradeOverlayVisible,
    hasTray: () => Boolean(tray),
    destroyTray,
  };
}
