import fs from 'node:fs';
import path from 'node:path';
import type { GameId } from '../src/core/types';

export interface LogWatcherOptions {
  clientLogPath?: string;
  autoDetectLog?: boolean;
}

export interface LogStatus {
  found: boolean;
  logPath: string | null;
  files: Array<{ game: GameId; path: string }>;
}

interface TrackedFile {
  game: GameId;
  path: string;
  size: number;
  leftover: string;
  ino?: number;
}

function programDirs(): string[] {
  const dirs = new Set<string>();
  const env = process.env;
  if (env['ProgramFiles(x86)']) dirs.add(env['ProgramFiles(x86)']!);
  if (env.ProgramFiles) dirs.add(env.ProgramFiles);
  if (env.LOCALAPPDATA) dirs.add(path.join(env.LOCALAPPDATA, 'Programs'));
  if (process.platform !== 'win32') {
    dirs.add('/opt');
    dirs.add(path.join(process.env.HOME ?? '', '.local/share'));
  }
  return [...dirs].filter(Boolean);
}

function steamRoots(): string[] {
  const roots = new Set<string>();
  const env = process.env;
  const candidates: string[] = [];
  if (env['ProgramFiles(x86)']) {
    candidates.push(path.join(env['ProgramFiles(x86)'], 'Steam'));
    candidates.push(path.join(env['ProgramFiles(x86)'], 'SteamLibrary'));
  }
  if (env.ProgramFiles) {
    candidates.push(path.join(env.ProgramFiles, 'Steam'));
    candidates.push(path.join(env.ProgramFiles, 'SteamLibrary'));
  }
  for (const drive of ['C', 'D', 'E', 'F', 'G']) {
    candidates.push(`${drive}:\\SteamLibrary`);
    candidates.push(`${drive}:\\Steam`);
    candidates.push(`${drive}:\\Games\\Steam`);
    candidates.push(`${drive}:\\Games\\SteamLibrary`);
  }
  for (const c of candidates) {
    if (fs.existsSync(c)) roots.add(c);
  }
  return [...roots];
}

function candidateLogsFor(game: GameId): string[] {
  const folder = game === 'poe1' ? 'Path of Exile' : 'Path of Exile 2';
  const dirs: string[] = [];
  for (const base of programDirs()) {
    dirs.push(path.join(base, 'Grinding Gear Games', folder, 'logs', 'Client.txt'));
    dirs.push(path.join(base, folder, 'logs', 'Client.txt'));
    dirs.push(path.join(base, 'Grinding Gear Games', folder, 'Client.txt'));
  }
  for (const root of steamRoots()) {
    dirs.push(path.join(root, 'steamapps', 'common', folder, 'logs', 'Client.txt'));
  }
  // Standalone installers sometimes place the game directly on a drive.
  for (const drive of ['C', 'D', 'E', 'F']) {
    dirs.push(`${drive}:\\${folder}\\logs\\Client.txt`);
    dirs.push(`${drive}:\\Grinding Gear Games\\${folder}\\logs\\Client.txt`);
  }
  return dirs;
}

export function autoDetectLogs(): Array<{ game: GameId; path: string }> {
  const found: Array<{ game: GameId; path: string }> = [];
  const seen = new Set<string>();
  for (const game of ['poe2', 'poe1'] as GameId[]) {
    for (const candidate of candidateLogsFor(game)) {
      const key = candidate.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          found.push({ game, path: candidate });
          break; // one log per game
        }
      } catch {
        // ignore unreadable candidates
      }
    }
  }
  return found;
}

function guessGameFromPath(filePath: string): GameId {
  return /exile\s*2/i.test(filePath) ? 'poe2' : 'poe1';
}

/**
 * Tails Path of Exile Client.txt logs and emits whisper lines.
 * Only reads appended bytes after the watcher starts; nothing is uploaded.
 */
export class ClientLogWatcher {
  private files: TrackedFile[] = [];
  private interval: NodeJS.Timeout | undefined;
  private options: LogWatcherOptions = {};
  private onWhisper: (line: string, game: GameId) => void;
  private onStatus: (status: LogStatus) => void;
  private lastError: string | null = null;
  private emptyTicks = 0;

  constructor(
    onWhisper: (line: string, game: GameId) => void,
    onStatus: (status: LogStatus) => void,
  ) {
    this.onWhisper = onWhisper;
    this.onStatus = onStatus;
  }

  start(options: LogWatcherOptions): void {
    this.options = options;
    this.stop();
    this.resolveFiles(true);
    this.interval = setInterval(() => {
      if (!this.files.length) {
        // Scan for a newly created log no more than every ~5 seconds.
        this.emptyTicks++;
        if (this.emptyTicks >= 5) {
          this.emptyTicks = 0;
          this.resolveFiles(true);
        }
      } else {
        // Periodically pick up newly created logs for the second game.
        this.recheckMissing();
      }
      this.poll();
    }, 900);
    this.interval.unref?.();
  }

  stop(): void {
    if (this.interval) clearInterval(this.interval);
    this.interval = undefined;
    this.files = [];
  }

  status(): LogStatus {
    const primary = this.files[0]?.path ?? (this.options.clientLogPath?.trim() || null);
    return {
      found: this.files.length > 0,
      logPath: primary,
      files: this.files.map((f) => ({ game: f.game, path: f.path })),
    };
  }

  error(): string | null {
    return this.lastError;
  }

  private currentCandidates(): Array<{ game: GameId; path: string }> {
    const custom = this.options.clientLogPath?.trim();
    if (custom) return [{ game: guessGameFromPath(custom), path: custom }];
    if (this.options.autoDetectLog === false) return [];
    return autoDetectLogs();
  }

  private resolveFiles(force: boolean): void {
    const found = this.currentCandidates();
    const foundKeys = new Set(found.map((f) => f.path.toLowerCase()));
    if (force) {
      // Drop files that no longer exist; keep sizes for still-existing files.
      const previous = new Map(this.files.map((f) => [f.path.toLowerCase(), f]));
      this.files = [];
      for (const entry of found) {
        const prev = previous.get(entry.path.toLowerCase());
        if (prev) {
          this.files.push(prev);
        } else {
          this.files.push(this.openTrackedFile(entry.game, entry.path, false));
        }
      }
    }
  }

  private recheckMissing(): void {
    const wantedGames = new Set<GameId>(['poe1', 'poe2']);
    for (const f of this.files) wantedGames.delete(f.game);
    if (!wantedGames.size) return;
    if (this.options.clientLogPath?.trim() || this.options.autoDetectLog === false) return;
    const all = autoDetectLogs();
    for (const entry of all) {
      if (!wantedGames.has(entry.game)) continue;
      const exists = this.files.some((f) => f.path.toLowerCase() === entry.path.toLowerCase());
      if (!exists) {
        this.files.push(this.openTrackedFile(entry.game, entry.path, false));
        wantedGames.delete(entry.game);
      }
    }
  }

  private openTrackedFile(game: GameId, filePath: string, fromStart: boolean): TrackedFile {
    let size = 0;
    let ino: number | undefined;
    try {
      const stat = fs.statSync(filePath);
      size = fromStart ? 0 : stat.size;
      ino = stat.ino;
    } catch {
      size = 0;
    }
    return { game, path: filePath, size, leftover: '', ino };
  }

  private poll(): void {
    for (const file of this.files) {
      try {
        const stat = fs.statSync(file.path);
        // File rotated or truncated -> restart from the beginning of the new file.
        if (stat.size < file.size || (file.ino != null && stat.ino !== 0 && stat.ino !== file.ino)) {
          file.size = 0;
          file.leftover = '';
          file.ino = stat.ino;
        }
        if (stat.size === file.size) continue;
        const length = stat.size - file.size;
        const buffer = Buffer.alloc(length);
        const fd = fs.openSync(file.path, 'r');
        try {
          fs.readSync(fd, buffer, 0, length, file.size);
        } finally {
          fs.closeSync(fd);
        }
        file.size = stat.size;
        const chunk = file.leftover + buffer.toString('utf8');
        const lines = chunk.split(/\r?\n/);
        file.leftover = lines.pop() ?? '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          if (line.includes('@From ') || line.includes('@To ')) {
            this.onWhisper(line, file.game);
          }
        }
        if (file.leftover.length > 64_000) file.leftover = '';
        this.lastError = null;
        this.onStatus(this.status());
      } catch (error) {
        this.lastError = error instanceof Error ? error.message : String(error);
      }
    }
  }
}
