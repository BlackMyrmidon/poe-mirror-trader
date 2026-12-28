/**
 * Pure helpers for recording, normalizing and validating keyboard shortcuts.
 * The desktop shell registers the same accelerator strings through Electron's
 * globalShortcut, so both sides share one reserved-key list.
 */

export interface HotkeyKeyboardEvent {
  key: string;
  code: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

const MODIFIER_KEYS = new Set([
  'Control',
  'Shift',
  'Alt',
  'Meta',
  'OS',
  'AltGraph',
  'CapsLock',
  'Dead',
  'Unidentified',
]);

const NAMED_KEYS: Record<string, string> = {
  ' ': 'Space',
  Spacebar: 'Space',
  Enter: 'Enter',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Escape: 'Esc',
  Tab: 'Tab',
};

const MODIFIER_ALIASES: Record<string, string> = {
  ctrl: 'ctrl',
  control: 'ctrl',
  alt: 'alt',
  option: 'alt',
  shift: 'shift',
  cmd: 'super',
  command: 'super',
  meta: 'super',
  super: 'super',
  win: 'super',
};

const KEY_ALIASES: Record<string, string> = {
  control: 'ctrl',
  return: 'enter',
  escape: 'esc',
  spacebar: 'space',
  del: 'delete',
  arrowup: 'up',
  arrowdown: 'down',
  arrowleft: 'left',
  arrowright: 'right',
  pgup: 'pageup',
  pgdn: 'pagedown',
};

const MODIFIER_ORDER = ['ctrl', 'alt', 'shift', 'super'] as const;

/** Keys reserved by text fields, Electron or the operating system. */
const RESERVED_HOTKEYS = new Set([
  'ctrl+c',
  'ctrl+v',
  'ctrl+a',
  'alt+f4',
  'enter',
  'esc',
  'tab',
  'delete',
  'up',
  'down',
  'left',
  'right',
  'home',
  'end',
]);

/**
 * Convert a keydown event into an Electron-compatible accelerator string such
 * as Ctrl+D, Shift+Space or F5. Returns null for modifier-only presses and
 * keys that cannot be bound safely.
 */
export function hotkeyFromKeyboardEvent(event: HotkeyKeyboardEvent): string | null {
  const { key, code } = event;
  if (!key || MODIFIER_KEYS.has(key)) return null;

  let named: string | null = null;
  if (/^F([1-9]|1\d|2[0-4])$/i.test(key)) named = key.toUpperCase();
  else if (code.startsWith('Key') && code.length === 4) named = code.slice(3).toUpperCase();
  else if (code.startsWith('Digit') && code.length === 6) named = code.slice(5);
  else if (code.startsWith('Numpad') && /^\d$/.test(key)) named = key;
  else if (NAMED_KEYS[key]) named = NAMED_KEYS[key];
  else if (key.length === 1 && key !== '+' && key !== ' ') named = key.toUpperCase();
  if (!named) return null;

  const modifiers: string[] = [];
  if (event.ctrlKey) modifiers.push('Ctrl');
  if (event.altKey) modifiers.push('Alt');
  if (event.shiftKey) modifiers.push('Shift');
  if (event.metaKey) modifiers.push('Super');
  return [...modifiers, named].join('+');
}

/** Canonical comparison form: lowercase, modifiers first, common aliases folded. */
export function normalizeHotkey(value: string): string {
  const parts = value
    .split('+')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  const modifiers = new Set<string>();
  let key = '';
  for (const part of parts) {
    if (MODIFIER_ALIASES[part]) modifiers.add(MODIFIER_ALIASES[part]);
    else key = KEY_ALIASES[part] ?? part;
  }
  const ordered = MODIFIER_ORDER.filter((modifier) => modifiers.has(modifier));
  return [...ordered, ...(key ? [key] : [])].join('+');
}

export function isReservedHotkey(value: string): boolean {
  return RESERVED_HOTKEYS.has(normalizeHotkey(value));
}

/** Split an accelerator into its display parts, e.g. Ctrl+Shift+D -> [Ctrl, Shift, D]. */
export function hotkeyParts(value: string): string[] {
  return value
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean);
}

export interface HotkeyBinding {
  id: string;
  label: string;
  value: string;
}

/**
 * Validate the editable desktop hotkeys. Returns a user-facing error message,
 * or null when every binding is usable and unique.
 */
export function validateHotkeys(bindings: HotkeyBinding[]): string | null {
  const seen = new Map<string, string>();
  for (const binding of bindings) {
    const value = binding.value.trim();
    if (!value) return `${binding.label} needs a hotkey — record one or press Reset defaults.`;
    const normalized = normalizeHotkey(value);
    if (isReservedHotkey(value)) {
      return `${value} is reserved for typing, clipboard or window actions. Pick another key for ${binding.label}.`;
    }
    const isFunctionKey = /^f([1-9]|1\d|2[0-4])$/.test(normalized);
    if (!normalized.includes('+') && !isFunctionKey) {
      return `${binding.label} needs a modifier (Ctrl, Alt or Shift) or a function key such as F5.`;
    }
    const clash = seen.get(normalized);
    if (clash) return `${value} is already used by ${clash}. Each hotkey must be unique.`;
    seen.set(normalized, binding.label);
  }
  return null;
}
