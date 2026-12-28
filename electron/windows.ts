import { BrowserWindow, Menu, nativeImage, screen, shell, Tray } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

/** Width of the transparent overlay strip on the right edge of the display. */
const OVERLAY_WIDTH = 620;

export interface WindowManagerDeps {
  /** Base URL of the local UI (Vite dev server or embedded server). */
  baseUrl: () => string;
  isQuitting: () => boolean;
  getGameState: () => { gameActive: boolean; gameRunning: boolean };
  shouldHideOverlayOnBlur: () => boolean;
  broadcast: (channel: string, payload: unknown) => void;
  onShortcutsChanged: () => void;
  onQuitRequested: () => void;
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
  waitForOverlayReady: (timeoutMs: number) => Promise<void>;
  getMainWindow: () => BrowserWindow | null;
  getOverlayWindow: () => BrowserWindow | null;
  isOverlayVisible: () => boolean;
  isOverlayShownOverGame: () => boolean;
  isOverlayLoaded: () => boolean;
  hasTray: () => boolean;
  destroyTray: () => void;
}

/** Owns the dashboard window, transparent overlay strip and system tray. */
export function createWindowManager(deps: WindowManagerDeps): WindowManager {
  let mainWindow: BrowserWindow | null = null;
  let tray: Tray | null = null;
  let overlayWindow: BrowserWindow | null = null;
  let overlayVisible = false;
  let overlayShownOverGame = false;
  let overlayLoaded = false;
  let overlayLocked = false;

  function overlayUrl(): string {
    return `${deps.baseUrl().replace(/\/+$/, '')}/?overlay=1`;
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
        if (
          overlayVisible &&
          !overlayLocked &&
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
    if (overlayLocked) applyOverlayLock(false);
    overlayWindow.show();
    overlayWindow.focus();
    deps.broadcast('overlay:visibility', true);
    deps.onShortcutsChanged();
  }

  function hideOverlay(): void {
    if (!overlayWindow) return;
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
    waitForOverlayReady: awaitOverlayReady,
    getMainWindow: () => mainWindow,
    getOverlayWindow: () => overlayWindow,
    isOverlayVisible: () => overlayVisible,
    isOverlayShownOverGame: () => overlayShownOverGame,
    isOverlayLoaded: () => overlayLoaded,
    hasTray: () => Boolean(tray),
    destroyTray,
  };
}
