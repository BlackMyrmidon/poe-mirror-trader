import type { GameId, TradeAuthState, TravelResult } from '../core/types';

export interface DesktopBridge {
  isDesktop: true;
  platform: string;
  getAppInfo: () => Promise<{
    version: string;
    logPath?: string | null;
    logPaths?: string[];
    logFound?: boolean;
    desktop: boolean;
  }>;
  onOverlayVisibility: (cb: (visible: boolean) => void) => () => void;
  onOverlayLocked: (cb: (locked: boolean) => void) => () => void;
  onClipboardItem: (cb: (payload: { text: string; pinned?: boolean; at: number; game?: GameId }) => void) => () => void;
  onLookupItem: (
    cb: (payload: { text: string; fromGame?: boolean; overlayWasVisible?: boolean; at: number; game?: GameId }) => void,
  ) => () => void;
  onWhisperLine: (cb: (payload: { line: string; at: number; game?: GameId }) => void) => () => void;
  onGameEvent: (cb: (payload: { line: string; at: number; game?: GameId }) => void) => () => void;
  onMacroTrigger: (cb: (payload: { id: string; text: string }) => void) => () => void;
  onOpenView: (cb: (payload: { view: string; section?: string }) => void) => () => void;
  onTradeAuth: (cb: (payload: TradeAuthState) => void) => () => void;
  onTradeOverlayFocus: (cb: (focused: boolean) => void) => () => void;
  getTradeAuth: () => Promise<TradeAuthState>;
  loginTradeSite: () => Promise<TradeAuthState>;
  logoutTradeSite: () => Promise<TradeAuthState>;
  refreshTradeAuth: () => Promise<TradeAuthState>;
  travelToHideout: (game: GameId, listingId: string) => Promise<TravelResult>;
  hideOverlay: () => void;
  setOverlayLocked: (locked: boolean) => Promise<boolean>;
  openOverlay: () => void;
  openTradeOverlay: () => Promise<boolean>;
  showTradeOverlayInactive: () => Promise<boolean>;
  hideTradeOverlay: () => Promise<boolean>;
  toggleTradeOverlay: () => Promise<boolean>;
  setTradeOverlayLocked: (locked: boolean) => Promise<boolean>;
  resizeTradeOverlay: (width: number, height: number) => Promise<boolean>;
  showDashboard: () => void;
  openSettings: (section?: string) => Promise<boolean>;
  sendChat: (text: string) => Promise<'sent' | 'copied' | 'failed'>;
  copyText: (text: string) => Promise<boolean>;
  readClipboard: () => Promise<string>;
  openExternal: (url: string) => Promise<boolean>;
  configure: (payload: {
    overlayKey?: string;
    priceCheckKey?: string;
    lookupKey?: string;
    hideoutKey?: string;
    macros?: Array<{ id: string; hotkey?: string; text: string }>;
    clientLogPath?: string;
    autoDetectLog?: boolean;
    closeOverlayOnBlur?: boolean;
  }) => Promise<{ ok: boolean; logPath?: string | null; logFound?: boolean }>;
  log: (message: string) => void;
}

declare global {
  interface Window {
    poeMirrorTrader?: DesktopBridge;
  }
}

export function desktop(): DesktopBridge | undefined {
  return typeof window !== 'undefined' ? window.poeMirrorTrader : undefined;
}

export function isDesktop(): boolean {
  return Boolean(desktop()?.isDesktop);
}
