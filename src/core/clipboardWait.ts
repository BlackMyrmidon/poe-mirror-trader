export interface WaitForClipboardChangeOptions {
  /** Give up after this many milliseconds without a change. Default 1200 ms. */
  timeoutMs?: number;
  /** How often to re-read the clipboard. Default 30 ms. */
  intervalMs?: number;
}

/**
 * Poll the clipboard until its text differs from `baseline`.
 *
 * The game processes the synthetic Ctrl+Alt+C asynchronously, so a fixed sleep
 * can read the previous item from the clipboard when the game stutters or is
 * still loading. Polling returns as soon as the new copy lands and falls back
 * to the latest clipboard text on timeout (for example when checking the same
 * item again, whose text is identical to the baseline).
 */
export async function waitForClipboardChange(
  read: () => string | Promise<string>,
  baseline: string,
  options: WaitForClipboardChangeOptions = {},
): Promise<string> {
  const intervalMs = Math.max(10, options.intervalMs ?? 30);
  const timeoutMs = Math.max(intervalMs, options.timeoutMs ?? 1200);
  const attempts = Math.max(1, Math.ceil(timeoutMs / intervalMs));
  let current = baseline;
  for (let attempt = 0; attempt < attempts; attempt++) {
    await new Promise<void>((resolve) => setTimeout(resolve, intervalMs));
    try {
      current = await read();
    } catch {
      continue;
    }
    if (current !== baseline) return current;
  }
  return current;
}
