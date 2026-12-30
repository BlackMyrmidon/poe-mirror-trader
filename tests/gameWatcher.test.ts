import { describe, expect, it } from 'vitest';
import { gameFromWindowTitle } from '../electron/gameWatcher';

describe('foreground game detection', () => {
  it('identifies Path of Exile 1 and 2 windows and ignores everything else', () => {
    expect(gameFromWindowTitle('Path of Exile')).toBe('poe1');
    expect(gameFromWindowTitle('Path of Exile 2')).toBe('poe2');
    expect(gameFromWindowTitle('Path of Exile 2 (Early Access)')).toBe('poe2');
    expect(gameFromWindowTitle('PoE Mirror Trader')).toBeNull();
    expect(gameFromWindowTitle('Notepad')).toBeNull();
  });
});
