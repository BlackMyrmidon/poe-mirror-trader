import { describe, expect, it } from 'vitest';
import {
  hotkeyFromKeyboardEvent,
  hotkeyParts,
  isReservedHotkey,
  normalizeHotkey,
  validateHotkeys,
} from '../src/core/hotkeys';

function keyEvent(
  key: string,
  code: string,
  mods: { ctrl?: boolean; alt?: boolean; shift?: boolean; meta?: boolean } = {},
) {
  return {
    key,
    code,
    ctrlKey: Boolean(mods.ctrl),
    altKey: Boolean(mods.alt),
    shiftKey: Boolean(mods.shift),
    metaKey: Boolean(mods.meta),
  };
}

const defaults = [
  { id: 'overlayKey', label: 'Overlay toggle', value: 'Shift+Space' },
  { id: 'priceCheckKey', label: 'Price check', value: 'Ctrl+D' },
  { id: 'lookupKey', label: 'Item lookup', value: 'Ctrl+Q' },
  { id: 'hideoutKey', label: 'Hideout teleport', value: 'F5' },
];

describe('hotkey recording', () => {
  it('captures modifier and letter combinations', () => {
    expect(hotkeyFromKeyboardEvent(keyEvent('d', 'KeyD', { ctrl: true }))).toBe('Ctrl+D');
    expect(hotkeyFromKeyboardEvent(keyEvent('D', 'KeyD', { ctrl: true, shift: true }))).toBe('Ctrl+Shift+D');
    expect(hotkeyFromKeyboardEvent(keyEvent('q', 'KeyQ', { ctrl: true, alt: true }))).toBe('Ctrl+Alt+Q');
  });

  it('captures Shift+Space, function keys and shifted digits', () => {
    expect(hotkeyFromKeyboardEvent(keyEvent(' ', 'Space', { shift: true }))).toBe('Shift+Space');
    expect(hotkeyFromKeyboardEvent(keyEvent('F5', 'F5'))).toBe('F5');
    expect(hotkeyFromKeyboardEvent(keyEvent('!', 'Digit1', { ctrl: true, shift: true }))).toBe('Ctrl+Shift+1');
  });

  it('ignores modifier-only presses', () => {
    expect(hotkeyFromKeyboardEvent(keyEvent('Control', 'ControlLeft', { ctrl: true }))).toBeNull();
    expect(hotkeyFromKeyboardEvent(keyEvent('Shift', 'ShiftLeft', { shift: true }))).toBeNull();
  });

  it('splits accelerators for display', () => {
    expect(hotkeyParts('Ctrl+Alt+C')).toEqual(['Ctrl', 'Alt', 'C']);
    expect(hotkeyParts('F5')).toEqual(['F5']);
  });
});

describe('hotkey validation', () => {
  it('normalizes aliases and modifier order', () => {
    expect(normalizeHotkey('Shift+Control+d')).toBe('ctrl+shift+d');
    expect(normalizeHotkey('option+escape')).toBe('alt+esc');
    expect(normalizeHotkey('Return')).toBe('enter');
  });

  it('flags reserved keys', () => {
    expect(isReservedHotkey('Ctrl+C')).toBe(true);
    expect(isReservedHotkey('Control+V')).toBe(true);
    expect(isReservedHotkey('Escape')).toBe(true);
    expect(isReservedHotkey('Alt+F4')).toBe(true);
    expect(isReservedHotkey('Shift+Space')).toBe(false);
    expect(isReservedHotkey('Ctrl+D')).toBe(false);
  });

  it('accepts the default hotkeys', () => {
    expect(validateHotkeys(defaults)).toBeNull();
  });

  it('rejects duplicates regardless of alias or order', () => {
    const clash = validateHotkeys([...defaults, { id: 'lookupKey', label: 'Item lookup', value: 'control+d' }]);
    expect(clash).toMatch(/already used by Price check/);
  });

  it('rejects reserved, empty and modifier-less bindings', () => {
    expect(validateHotkeys([{ id: 'priceCheckKey', label: 'Price check', value: 'Ctrl+C' }])).toMatch(/reserved/);
    expect(validateHotkeys([{ id: 'priceCheckKey', label: 'Price check', value: '' }])).toMatch(/needs a hotkey/);
    expect(validateHotkeys([{ id: 'priceCheckKey', label: 'Price check', value: 'D' }])).toMatch(/needs a modifier/);
  });

  it('allows function keys and modified function keys', () => {
    expect(validateHotkeys([{ id: 'hideoutKey', label: 'Hideout teleport', value: 'F9' }])).toBeNull();
    expect(validateHotkeys([{ id: 'hideoutKey', label: 'Hideout teleport', value: 'Ctrl+F9' }])).toBeNull();
  });
});
