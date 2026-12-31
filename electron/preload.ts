import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';

function subscribe<T>(channel: string, callback: (payload: T) => void): () => void {
  const listener = (_event: IpcRendererEvent, payload: T) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

contextBridge.exposeInMainWorld('poeMirrorTrader', {
  isDesktop: true,
  platform: process.platform,
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  onOverlayVisibility: (cb: (visible: boolean) => void) => subscribe('overlay:visibility', cb),
  onOverlayLocked: (cb: (locked: boolean) => void) => subscribe('overlay:locked', cb),
  onClipboardItem: (cb: (payload: { text: string; pinned?: boolean; at: number; game?: 'poe1' | 'poe2' }) => void) =>
    subscribe('overlay:clipboard-item', cb),
  onLookupItem: (
    cb: (payload: {
      text: string;
      fromGame?: boolean;
      overlayWasVisible?: boolean;
      at: number;
      game?: 'poe1' | 'poe2';
    }) => void,
  ) => subscribe('overlay:lookup-item', cb),
  onWhisperLine: (cb: (payload: { line: string; at: number; game?: 'poe1' | 'poe2' }) => void) =>
    subscribe('log:whisper', cb),
  onGameEvent: (cb: (payload: { line: string; at: number; game?: 'poe1' | 'poe2' }) => void) =>
    subscribe('log:game-event', cb),
  onMacroTrigger: (cb: (payload: { id: string; text: string }) => void) => subscribe('macro:trigger', cb),
  onOpenView: (cb: (payload: { view: string; section?: string }) => void) => subscribe('app:open-view', cb),
  onTradeAuth: (cb: (payload: unknown) => void) => subscribe('trade-auth', cb),
  onTradeOverlayFocus: (cb: (focused: boolean) => void) => subscribe('trade-overlay:focus', cb),
  getTradeAuth: () => ipcRenderer.invoke('trade:auth'),
  loginTradeSite: () => ipcRenderer.invoke('trade:login'),
  logoutTradeSite: () => ipcRenderer.invoke('trade:logout'),
  refreshTradeAuth: () => ipcRenderer.invoke('trade:refresh-auth'),
  travelToHideout: (game: string, listingId: string) => ipcRenderer.invoke('trade:travel', game, listingId),
  hideOverlay: () => ipcRenderer.invoke('overlay:hide'),
  setOverlayLocked: (locked: boolean) => ipcRenderer.invoke('overlay:lock', locked),
  openOverlay: () => ipcRenderer.invoke('overlay:show'),
  openTradeOverlay: () => ipcRenderer.invoke('trade-overlay:show'),
  showTradeOverlayInactive: () => ipcRenderer.invoke('trade-overlay:show-inactive'),
  hideTradeOverlay: () => ipcRenderer.invoke('trade-overlay:hide'),
  toggleTradeOverlay: () => ipcRenderer.invoke('trade-overlay:toggle'),
  setTradeOverlayLocked: (locked: boolean) => ipcRenderer.invoke('trade-overlay:lock', locked),
  resizeTradeOverlay: (width: number, height: number) => ipcRenderer.invoke('trade-overlay:resize', width, height),
  showDashboard: () => ipcRenderer.invoke('dashboard:show'),
  openSettings: (section?: string) => ipcRenderer.invoke('settings:open', section),
  sendChat: (text: string) => ipcRenderer.invoke('chat:send', text),
  copyText: (text: string) => ipcRenderer.invoke('clipboard:copy', text),
  readClipboard: () => ipcRenderer.invoke('clipboard:read'),
  openExternal: (url: string) => ipcRenderer.invoke('shell:open-external', url),
  configure: (payload: unknown) => ipcRenderer.invoke('host:configure', payload),
  log: (message: string) => ipcRenderer.invoke('app:log', message),
});
