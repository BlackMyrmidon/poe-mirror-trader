import fs from 'node:fs';
import path from 'node:path';
import type { GameId } from '../src/core/types';
import { looksLikeAreaEvent, looksLikeWhisperLine } from '../src/core/whisper';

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

/**
 * Parse Steam's libraryfolders.vdf (Valve KeyValues text format) and return
 * every library path. Exported so the parser can be unit-tested without Steam.
 */
export function parseSteamLibraryFolders(content: string): string[] {
  const paths: string[] = [];
  const re = /"path"\s+"((?:[^"\\]|\\.)*)"/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(content))) {
    // VDF escapes backslashes as "\\"; normalize both escaped and plain forms.
    const value = match[1].replace(/\\\\/g, '\\').replace(/\\\//g, '/').trim();
    if (value) paths.push(value);
  }
  return [...new Set(paths.map((p) => p.toLowerCase()))].map(
    (lower) => paths.find((p) => p.toLowerCase() === lower) as string,
  );
}

function steamBaseCandidates(): string[] {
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
  return candidates;
}

export function steamRoots(): string[] {
  const roots = new Set<string>();
  const candidates = steamBaseCandidates();
  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    roots.add(candidate);
    // Default Steam installs store the list of every library (including ones on
    // other drives/custom folders) in steamapps/libraryfolders.vdf.
    try {
      const vdf = path.join(candidate, 'steamapps', 'libraryfolders.vdf');
      if (fs.existsSync(vdf)) {
        const content = fs.readFileSync(vdf, 'utf8');
        for (const libraryPath of parseSteamLibraryFolders(content)) {
          if (fs.existsSync(libraryPath)) roots.add(libraryPath);
        }
      }
    } catch {
      // Ignore unreadable/invalid Steam configuration; path scanning still works.
    }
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

/**
 * Find every existing Client.txt for both games and both install sources
 * (standalone + Steam). All of them are tailed at once, so it does not matter
 * whether PoE 1 / PoE 2 was launched through Steam or its standalone client.
 */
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
        }
      } catch {
        // ignore unreadable candidates
      }
    }
  }
  return found;
}

function guessGameFromPath(filePath: string): GameId {
  return /exile\s*2|poe\s*2|poe2/i.test(filePath) ? 'poe2' : 'poe1';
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
  private onGameEvent?: (line: string, game: GameId) => void;
  private lastError: string | null = null;
  private ticks = 0;

  constructor(
    onWhisper: (line: string, game: GameId) => void,
    onStatus: (status: LogStatus) => void,
    onGameEvent?: (line: string, game: GameId) => void,
  ) {
    this.onWhisper = onWhisper;
    this.onStatus = onStatus;
    this.onGameEvent = onGameEvent;
  }

  start(options: LogWatcherOptions): void {
    this.options = options;
    this.stop();
    this.files = [];
    this.ticks = 0;
    // Initial scan is immediate so existing logs are picked up at startup.
    this.reconcileFiles();
    this.interval = setInterval(() => {
      this.ticks++;
      // Re-scan every ~4.5 s so logs from the other game or from the other
      // install source (Steam vs standalone) are added when they appear.
      if (this.ticks % 5 === 0) this.reconcileFiles();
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

  /** Sync tracked files with everything that currently exists on disk. */
  private reconcileFiles(): void {
    const found = this.currentCandidates().filter((entry) => {
      try {
        return fs.existsSync(entry.path) && fs.statSync(entry.path).isFile();
      } catch {
        return false;
      }
    });
    const previous = new Map(this.files.map((f) => [f.path.toLowerCase(), f]));
    const next: TrackedFile[] = [];
    for (const entry of found) {
      const key = entry.path.toLowerCase();
      if (next.some((f) => f.path.toLowerCase() === key)) continue;
      const prev = previous.get(key);
      if (prev) {
        prev.game = entry.game;
        next.push(prev);
        previous.delete(key);
      } else {
        // New logs start at the end of the file: only newly appended lines are read.
        next.push(this.openTrackedFile(entry.game, entry.path, false));
      }
    }
    const changed =
      next.length !== this.files.length || next.some((file, index) => this.files[index]?.path !== file.path);
    this.files = next;
    if (changed) this.onStatus(this.status());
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
          if (looksLikeWhisperLine(line)) {
            this.onWhisper(line, file.game);
          } else if (this.onGameEvent && looksLikeAreaEvent(line)) {
            this.onGameEvent(line, file.game);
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
