import { BrowserWindow, session, shell } from 'electron';
import { setTradeSessionCookie, travelToHideout, verifyTradeLogin } from '../server/trade';
import type { TradeAuthState, TravelResult } from '../src/core/types';

const POE_TRADE_PARTITION = 'persist:poe-trade';
const TRADE_LOGIN_TITLE = 'Sign in to pathofexile.com — PoE Mirror Trader';

export interface TradeAuthService {
  getState: () => TradeAuthState;
  refresh: (broadcast?: boolean) => Promise<TradeAuthState>;
  login: () => Promise<TradeAuthState>;
  logout: () => Promise<TradeAuthState>;
  travel: (game: unknown, listingId: unknown) => Promise<TravelResult>;
}

/**
 * Optional pathofexile.com session used for direct Travel to Hideout on
 * Instant Buyout listings. The cookie is kept in a dedicated Electron session
 * partition, never sent to the renderer, and handed to the local trade module
 * only after /api/profile confirms the login.
 */
export function createTradeAuthService(broadcast: (channel: string, payload: unknown) => void): TradeAuthService {
  let tradeAuth: TradeAuthState = { loggedIn: false };
  let loginWindow: BrowserWindow | null = null;

  function poeTradeSession() {
    return session.fromPartition(POE_TRADE_PARTITION);
  }

  async function readSessionCookie(): Promise<string | null> {
    try {
      const cookies = await poeTradeSession().cookies.get({ name: 'POESESSID' });
      const hit = cookies.find((cookie) => (cookie.domain ?? '').includes('pathofexile.com'));
      return hit?.value ?? null;
    } catch {
      return null;
    }
  }

  async function refresh(notify = true): Promise<TradeAuthState> {
    const cookie = await readSessionCookie();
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
    if (notify) broadcast('trade-auth', tradeAuth);
    return tradeAuth;
  }

  function login(): Promise<TradeAuthState> {
    if (loginWindow && !loginWindow.isDestroyed()) {
      loginWindow.show();
      loginWindow.focus();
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
      loginWindow = win;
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
          const cookie = await readSessionCookie();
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
      let closed = false;
      win.on('closed', () => {
        closed = true;
        if (poll) clearInterval(poll);
        loginWindow = null;
        if (settled) return;
        settled = true;
        void refresh(true)
          .then(resolve)
          .catch(() => resolve(tradeAuth));
      });
      void win.loadURL('https://www.pathofexile.com/login').catch((error) => {
        // Closing the window while the page is still loading rejects loadURL;
        // that is expected and not a failure to open the login page.
        if (!closed && !win.isDestroyed()) {
          console.warn('[trade-auth] Could not open pathofexile.com login:', error);
        }
      });
    });
  }

  async function logout(): Promise<TradeAuthState> {
    try {
      await poeTradeSession().clearStorageData({ storages: ['cookies'] });
    } catch {
      // ignore
    }
    setTradeSessionCookie(null);
    tradeAuth = { loggedIn: false };
    broadcast('trade-auth', tradeAuth);
    return tradeAuth;
  }

  async function travel(game: unknown, listingId: unknown): Promise<TravelResult> {
    if (!tradeAuth.loggedIn) {
      return {
        status: 'not-signed-in',
        message: 'Sign in to pathofexile.com in Settings to travel directly from Instant Buyout listings.',
      };
    }
    const result = await travelToHideout(game, listingId);
    if (
      result.status === 'failed' &&
      /session expired|sign in again|session was rejected/i.test(result.message ?? '')
    ) {
      void refresh(true);
    }
    return result;
  }

  return { getState: () => tradeAuth, refresh, login, logout, travel };
}
