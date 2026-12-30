import { describe, expect, it } from 'vitest';
import { waitForClipboardChange } from '../src/core/clipboardWait';

function sequenceReader(values: string[]): { read: () => string; calls: () => number } {
  let calls = 0;
  return {
    read: () => values[Math.min(calls++, values.length - 1)],
    calls: () => calls,
  };
}

describe('waitForClipboardChange', () => {
  it('returns as soon as the game copy replaces the previous clipboard item', async () => {
    const reader = sequenceReader(['old item', 'old item', 'new item', 'later item']);
    const result = await waitForClipboardChange(reader.read, 'old item', { intervalMs: 10, timeoutMs: 200 });
    expect(result).toBe('new item');
    expect(reader.calls()).toBe(3);
  });

  it('keeps the previous item when the clipboard never changes', async () => {
    const reader = sequenceReader(['old item']);
    const result = await waitForClipboardChange(reader.read, 'old item', { intervalMs: 10, timeoutMs: 45 });
    expect(result).toBe('old item');
    expect(reader.calls()).toBe(5);
  });

  it('tolerates transient read errors and still finds the new item', async () => {
    let call = 0;
    const read = () => {
      call++;
      if (call === 1) throw new Error('clipboard busy');
      return call >= 3 ? 'new item' : 'old item';
    };
    const result = await waitForClipboardChange(read, 'old item', { intervalMs: 10, timeoutMs: 100 });
    expect(result).toBe('new item');
  });
});
