// Builds the tiny Windows foreground-window helper used by the Electron shell
// to keep global hotkeys dormant outside Path of Exile. Uses the .NET Framework
// C# compiler that ships with Windows 10/11 (no extra SDK required).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'native', 'GameWatcher.cs');
const outDir = path.join(root, 'build', 'bin');
const outFile = path.join(outDir, 'poe-mirror-trader-watcher.exe');

fs.mkdirSync(outDir, { recursive: true });

if (process.platform !== 'win32') {
  console.log('Skipping native game-watcher helper build (Windows only).');
  process.exit(0);
}

if (!fs.existsSync(source)) {
  console.error(`[watcher] Missing helper source: ${source}`);
  process.exit(1);
}

const windowsDir = process.env.WINDIR || 'C:\\Windows';
const candidates = [
  path.join(windowsDir, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
  path.join(windowsDir, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe'),
];
const csc = candidates.find((candidate) => fs.existsSync(candidate));
if (!csc) {
  console.warn('[watcher] csc.exe (.NET Framework 4.x) was not found; the PowerShell fallback will be used.');
  process.exit(0);
}

const result = spawnSync(csc, ['/nologo', '/optimize+', '/target:exe', '/r:System.dll', `/out:${outFile}`, source], {
  cwd: root,
  encoding: 'utf8',
});
if (result.status !== 0) {
  console.error('[watcher] Failed to compile native game-watcher helper.');
  if (result.stdout) console.error(result.stdout);
  if (result.stderr) console.error(result.stderr);
  process.exit(result.status ?? 1);
}
if (!fs.existsSync(outFile)) {
  console.error('[watcher] Compiler reported success but no helper executable was produced.');
  process.exit(1);
}
console.log(`Built native game-watcher helper: ${path.relative(root, outFile)}`);
