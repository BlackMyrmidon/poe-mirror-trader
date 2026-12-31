import { clipboard, globalShortcut } from 'electron';
import { uIOhook, UiohookKey } from 'uiohook-napi';
import { waitForClipboardChange } from '../src/core/clipboardWait';
import { isReservedHotkey } from '../src/core/hotkeys';

export interface HostMacro {
  id: string;
  hotkey?: string;
  text: string;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function toAccelerator(input: string): string | null {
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

export async function readClipboardSafe(): Promise<string> {
  try {
    return await clipboard.readText();
  } catch {
    return '';
  }
}

export interface InputState {
  gameActive: boolean;
  gameRunning: boolean;
}

export interface InputDeps {
  getGameState: () => InputState;
  isOverlayVisible: () => boolean;
  isOverlayShownOverGame: () => boolean;
  /** Fade the main HUD to low opacity while chat is being handed to the game. */
  fadeOverlayForChat: (faded: boolean) => void;
  /** Separate movable trade-requests overlay. */
  isTradeOverlayVisible: () => boolean;
  fadeTradeOverlayForChat: (faded: boolean) => void;
  /** Bring the running game window to the foreground before sending chat. */
  focusGameWindow: () => Promise<boolean>;
  onMacroTrigger: (id: string, text: string) => void;
}

export interface InputService {
  releaseModifiers: (includeCtrl?: boolean) => void;
  simulateCopyItem: () => Promise<void>;
  copyHoveredItemText: () => Promise<string>;
  waitForGameFocus: (timeoutMs: number) => Promise<boolean>;
  sendChatText: (
    text: string,
    opts?: { fromHotkey?: boolean; macroId?: string },
  ) => Promise<'sent' | 'copied' | 'failed'>;
}

/**
 * Keyboard simulation for clipboard copy and single chat-line commands. Chat
 * commands focus the running game window first when needed; if the game is not
 * running or cannot be focused, text goes to the clipboard as a safe fallback.
 */
export function createInputService(deps: InputDeps): InputService {
  // All synthetic key sequences share one queue so Ctrl+D / Ctrl+Q copies and
  // chat macros never interleave modifier down/up events.
  let inputQueue: Promise<unknown> = Promise.resolve();
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = inputQueue.then(task, task);
    inputQueue = next.catch(() => undefined);
    return next;
  }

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
        uIOhook.keyToggle(UiohookKey.C, 'up');
      } catch {
        // ignore cleanup failures
      }
      try {
        uIOhook.keyToggle(UiohookKey.Alt, 'up');
        uIOhook.keyToggle(UiohookKey.Ctrl, 'up');
      } catch {
        // ignore modifier cleanup failures
      }
    }
  }

  async function copyHoveredItemText(): Promise<string> {
    return enqueue(async () => {
      const baseline = await readClipboardSafe();
      await simulateCopyItem();
      // Wait for the game's asynchronous copy to replace the previous clipboard
      // text instead of reading after a fixed delay (which could return the
      // previously checked item when the game is busy).
      return waitForClipboardChange(readClipboardSafe, baseline);
    });
  }

  async function waitForGameFocus(timeoutMs: number): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (deps.getGameState().gameActive) return true;
      await sleep(60);
    }
    return deps.getGameState().gameActive;
  }

  async function sendChatText(
    text: string,
    opts?: { fromHotkey?: boolean; macroId?: string },
  ): Promise<'sent' | 'copied' | 'failed'> {
    const run = async (): Promise<'sent' | 'copied' | 'failed'> => {
      const mainOverlayVisible = deps.isOverlayVisible();
      const tradeOverlayVisible = deps.isTradeOverlayVisible();
      let fadedOverlays = false;
      try {
        const state = deps.getGameState();
        if (!state.gameRunning) {
          // No game window to talk to; keep the clipboard fallback.
          clipboard.writeText(text);
          return 'copied';
        }
        // Keep overlays visible but nearly transparent while the game gets
        // keyboard focus. Hiding/showing windows made the action flicker.
        if (mainOverlayVisible) deps.fadeOverlayForChat(true);
        if (tradeOverlayVisible) deps.fadeTradeOverlayForChat(true);
        fadedOverlays = mainOverlayVisible || tradeOverlayVisible;
        // Buttons in the dashboard, trade overlay or pinned HUD focus the app
        // window instead of the game. Explicitly bring the game to the
        // foreground before injecting chat, and keep clipboard copy as the
        // fallback when no game window can be focused.
        if (fadedOverlays || !deps.getGameState().gameActive) {
          const focused = await deps.focusGameWindow();
          if (!focused) {
            clipboard.writeText(text);
            return 'copied';
          }
          // Let Windows finish the foreground handoff before synthetic keys.
          await sleep(90);
        } else if (!(await waitForGameFocus(600))) {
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
        if (opts?.macroId) deps.onMacroTrigger(opts.macroId, text);
        return 'sent';
      } catch (error) {
        console.warn('[keys] Could not send chat text:', error);
        try {
          clipboard.writeText(text);
          return 'copied';
        } catch {
          return 'failed';
        }
      } finally {
        // Always clear keys we synthesised, even if the sequence threw midway;
        // a stuck Ctrl/V/Enter would otherwise affect the whole desktop.
        try {
          uIOhook.keyToggle(UiohookKey.Enter, 'up');
        } catch {
          // ignore cleanup failures
        }
        try {
          uIOhook.keyToggle(UiohookKey.V, 'up');
        } catch {
          // ignore cleanup failures
        }
        try {
          uIOhook.keyToggle(UiohookKey.Ctrl, 'up');
        } catch {
          // ignore cleanup failures
        }
        if (fadedOverlays) {
          if (mainOverlayVisible) deps.fadeOverlayForChat(false);
          if (tradeOverlayVisible) deps.fadeTradeOverlayForChat(false);
        }
      }
    };
    return enqueue(run);
  }

  return { releaseModifiers, simulateCopyItem, copyHoveredItemText, waitForGameFocus, sendChatText };
}

export interface ShortcutConfig {
  overlayKey: string;
  priceCheckKey: string;
  lookupKey: string;
  hideoutKey: string;
  macros: HostMacro[];
}

export interface ShortcutHooks {
  getConfig: () => ShortcutConfig;
  shouldRegister: () => boolean;
  toggleOverlay: () => void;
  priceCheck: () => void;
  lookup: () => void;
  hideout: () => void;
  sendMacro: (macro: HostMacro) => void;
}

export interface ShortcutManager {
  sync: () => void;
  dispose: () => void;
}

/** Registers overlay/price-check/lookup/hideout/macro hotkeys via globalShortcut. */
export function createShortcutManager(hooks: ShortcutHooks): ShortcutManager {
  let registered = new Map<string, { signature: string }>();
  const lastTriggered = new Map<string, number>();
  const COOLDOWN_MS = 250;

  function unregisterAll(): void {
    for (const accelerator of [...registered.keys()]) {
      try {
        globalShortcut.unregister(accelerator);
      } catch {
        // ignore
      }
    }
    registered.clear();
  }

  function sync(): void {
    const desired = new Map<string, { signature: string; callback: () => void; label: string }>();
    if (hooks.shouldRegister()) {
      const config = hooks.getConfig();
      const add = (accelerator: string | null, callback: () => void, label: string, signature: string) => {
        if (!accelerator || desired.has(accelerator)) return;
        if (isReservedHotkey(accelerator)) {
          console.warn(`[hotkeys] "${label}" uses reserved key ${accelerator}; skipped.`);
          return;
        }
        desired.set(accelerator, { signature, callback, label });
      };

      add(toAccelerator(config.overlayKey), hooks.toggleOverlay, 'overlay toggle', 'builtin:overlay');
      add(toAccelerator(config.priceCheckKey), hooks.priceCheck, 'price check', 'builtin:price-check');
      add(toAccelerator(config.lookupKey), hooks.lookup, 'item lookup', 'builtin:lookup');
      add(toAccelerator(config.hideoutKey), hooks.hideout, 'hideout teleport', 'builtin:hideout');
      for (const macro of config.macros) {
        if (!macro.hotkey || !macro.text) continue;
        const accelerator = toAccelerator(macro.hotkey);
        if (!accelerator) continue;
        // Macro hotkeys are free-text in Toolbox. Require a modifier combo or
        // function key like the built-ins so a bare key or paste shortcut can
        // never loop back into synthetic input.
        const isFunctionKey = /^f([1-9]|1\d|2[0-4])$/.test(accelerator.toLowerCase());
        if (!accelerator.includes('+') && !isFunctionKey) {
          console.warn(
            `[hotkeys] macro ${macro.id} hotkey "${macro.hotkey}" needs a modifier or function key; skipped.`,
          );
          continue;
        }
        add(accelerator, () => hooks.sendMacro(macro), `macro ${macro.id}`, `macro:${macro.id}:${macro.text}`);
      }
    }

    // Reconcile registrations by diff. Showing/hiding the overlay while the
    // game is active therefore keeps the existing global shortcuts registered
    // instead of unregistering and re-registering every binding mid-hotkey.
    for (const [accelerator, entry] of [...registered]) {
      if (desired.get(accelerator)?.signature === entry.signature) continue;
      try {
        globalShortcut.unregister(accelerator);
      } catch {
        // ignore
      }
      registered.delete(accelerator);
    }
    for (const [accelerator, entry] of desired) {
      if (registered.has(accelerator)) continue;
      try {
        const ok = globalShortcut.register(accelerator, () => {
          const now = Date.now();
          const previous = lastTriggered.get(accelerator) ?? 0;
          if (now - previous < COOLDOWN_MS) return;
          lastTriggered.set(accelerator, now);
          void Promise.resolve(entry.callback()).catch((error) =>
            console.error(`[hotkeys] ${entry.label} failed`, error),
          );
        });
        if (ok) registered.set(accelerator, { signature: entry.signature });
        else console.warn(`[hotkeys] Could not register ${accelerator} for ${entry.label} (already in use).`);
      } catch (error) {
        console.warn(`[hotkeys] Invalid accelerator for ${entry.label}: ${accelerator}`, error);
      }
    }
  }

  return { sync, dispose: unregisterAll };
}
