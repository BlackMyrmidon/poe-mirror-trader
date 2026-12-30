import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { GameId } from '../src/core/types';

export interface GameWatcherState {
  gameActive: boolean;
  gameRunning: boolean;
  /** Foreground game window, when it can be identified from its title. */
  activeGame: GameId | null;
}

export interface GameWatcherOptions {
  onChange: (state: GameWatcherState) => void;
  isQuitting: () => boolean;
}

export interface GameWatcherService {
  start: () => void;
  stop: () => void;
}

const IS_GAME_TITLE = /Path of Exile/i;
const IS_OUR_TITLE = /PoE Mirror Trader/i;
const HELPER_NAME = 'poe-mirror-trader-watcher.exe';

/** Identify the foreground game from its window title (PoE 1 vs PoE 2). */
export function gameFromWindowTitle(title: string): GameId | null {
  if (!IS_GAME_TITLE.test(title) || IS_OUR_TITLE.test(title)) return null;
  return /Path of Exile\s*2\b/i.test(title) ? 'poe2' : 'poe1';
}

function resolveNativeHelper(): string | null {
  if (process.platform !== 'win32') return null;
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, HELPER_NAME) : '',
    path.join(__dirname, '..', 'build', 'bin', HELPER_NAME),
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // ignore unreadable candidate
    }
  }
  return null;
}

/**
 * Watches the real Windows foreground window and running game windows.
 * Prefers the tiny compiled helper (a few MB of memory, fast startup) and
 * falls back to the built-in PowerShell helper when the binary is unavailable
 * or fails to start. This is what lets hotkeys stay dormant while the user is
 * in other apps and become active only when Path of Exile (or the overlay
 * itself) has focus.
 */
export function createGameWatcher({ onChange, isQuitting }: GameWatcherOptions): GameWatcherService {
  let proc: ChildProcess | null = null;
  let stopped = false;

  function handleOutputLine(line: string): void {
    if (!line || !line.startsWith('{')) return;
    try {
      const data = JSON.parse(line) as { fg?: string; titles?: string | string[] };
      const titles = Array.isArray(data.titles) ? data.titles : data.titles ? [data.titles] : [];
      const gameRunning = titles.some((t) => IS_GAME_TITLE.test(t) && !IS_OUR_TITLE.test(t));
      const fg = String(data.fg ?? '');
      const activeGame = gameFromWindowTitle(fg);
      const gameActive = activeGame !== null;
      onChange({ gameActive, gameRunning, activeGame });
    } catch {
      // Ignore partial/non-JSON lines from the helper.
    }
  }

  function attachLineReader(child: ChildProcess, onOutput: () => void): void {
    let buffer = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      let newline = buffer.indexOf('\n');
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf('\n');
        if (!line) continue;
        onOutput();
        handleOutputLine(line);
      }
    });
  }

  function startNativeHelper(helperPath: string): boolean {
    let child: ChildProcess;
    try {
      child = spawn(helperPath, [String(process.pid)], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
    } catch (error) {
      console.warn('[game-watcher] Could not start native helper; falling back to PowerShell:', error);
      return false;
    }
    proc = child;
    let receivedOutput = false;
    let failed = false;
    const fallback = () => {
      if (failed) return;
      failed = true;
      if (proc === child) proc = null;
      if (stopped || isQuitting()) return;
      startPowerShell();
    };
    attachLineReader(child, () => {
      receivedOutput = true;
    });
    child.on('error', (error) => {
      console.warn('[game-watcher] Native helper error:', error);
      if (!receivedOutput) fallback();
    });
    child.on('exit', () => {
      if (proc === child) proc = null;
      if (stopped || isQuitting()) return;
      if (!receivedOutput) {
        console.warn('[game-watcher] Native helper exited before reporting; falling back to PowerShell.');
        fallback();
        return;
      }
      setTimeout(() => {
        if (!stopped && !proc) start();
      }, 5000);
    });
    return true;
  }

  function startPowerShell(): void {
    if (stopped || proc) return;
    const parentPid = process.pid;
    const script = `
$sig = @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class PoEMirrorTraderForeground {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  public static string Title() {
    IntPtr h = GetForegroundWindow();
    StringBuilder sb = new StringBuilder(512);
    GetWindowText(h, sb, sb.Capacity);
    return sb.ToString();
  }
}
"@
Add-Type -TypeDefinition $sig
while (Get-Process -Id ${parentPid} -ErrorAction SilentlyContinue) {
  try {
    $fg = [PoEMirrorTraderForeground]::Title()
    $titles = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -match 'Path of Exile' -and $_.MainWindowTitle -notmatch 'PoE Mirror Trader' } | ForEach-Object { $_.MainWindowTitle })
    $payload = @{ fg = $fg; titles = $titles } | ConvertTo-Json -Compress
    [Console]::Out.WriteLine($payload)
  } catch {
    [Console]::Out.WriteLine('{"fg":"","titles":[]}')
  }
  Start-Sleep -Milliseconds 850
}
`;
    try {
      proc = spawn(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-NoLogo', '-ExecutionPolicy', 'Bypass', '-Command', script],
        { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] },
      );
    } catch (error) {
      console.warn('[game-watcher] Could not start PowerShell foreground watcher:', error);
      return;
    }
    const child = proc;
    attachLineReader(child, () => undefined);
    child.on('exit', () => {
      if (proc === child) proc = null;
      if (!stopped && !isQuitting()) {
        setTimeout(() => {
          if (!stopped && !proc) start();
        }, 5000);
      }
    });
    child.on('error', (error) => {
      console.warn('[game-watcher] Helper error:', error);
    });
  }

  function start(): void {
    if (stopped || proc) return;
    if (process.platform !== 'win32') {
      // Window-title APIs differ on Linux/macOS; keep hotkeys available there.
      onChange({ gameActive: true, gameRunning: true, activeGame: null });
      return;
    }
    const helperPath = resolveNativeHelper();
    if (helperPath && startNativeHelper(helperPath)) return;
    startPowerShell();
  }

  function stop(): void {
    stopped = true;
    try {
      proc?.kill();
    } catch {
      // ignore
    }
    proc = null;
  }

  return { start, stop };
}
