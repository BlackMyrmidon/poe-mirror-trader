import { desktop } from './desktop';

export async function copyText(text: string): Promise<boolean> {
  const bridge = desktop();
  if (bridge) {
    try {
      await bridge.copyText(text);
      return true;
    } catch {
      // fall through to browser API
    }
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to legacy copy
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export async function readClipboardText(): Promise<string> {
  const bridge = desktop();
  if (bridge) {
    try {
      return await bridge.readClipboard();
    } catch {
      // fall through
    }
  }
  try {
    return (await navigator.clipboard.readText()) ?? '';
  } catch {
    return '';
  }
}

export type SendResult = 'sent' | 'copied' | 'failed';

/**
 * In the desktop app this pastes the macro into the game chat and presses Enter.
 * In a browser it copies the text and reports "copied" so the UI can explain.
 */
export async function sendToGame(text: string, opts?: { copyOnly?: boolean }): Promise<SendResult> {
  const bridge = desktop();
  if (bridge && !opts?.copyOnly) {
    try {
      const result = await bridge.sendChat(text);
      if (result === 'sent' || result === 'copied' || result === 'failed') return result;
    } catch {
      // fall back to copying
    }
  }
  const copied = await copyText(text);
  return copied ? 'copied' : 'failed';
}

export function playAlertTone(): void {
  try {
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(988, now + 0.11);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
    osc.onended = () => void ctx.close();
  } catch {
    // Audio is optional; never break the app over a beep.
  }
}
