import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import electronPath from 'electron';

process.env.VITE_CONFIG_NATIVE_IGNORE_WARNING = 'true';
const { createServer } = await import('vite');

// Ensure Electron uses the dev server for both the dashboard and the overlay.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
process.env.VITE_DEV_SERVER_URL = 'http://127.0.0.1:5173';

await import('./build-game-watcher.mjs');
await import('./build-electron.mjs');

const vite = await createServer({
  server: { port: 5173, strictPort: true, host: '127.0.0.1' },
});
await vite.listen();
vite.printUrls();

const electronBinary = typeof electronPath === 'string' ? electronPath : electronPath.default;
const child = spawn(electronBinary, ['.'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env },
});

const shutdown = async (code = 0) => {
  try {
    await vite.close();
  } catch {
    // ignore
  }
  process.exit(code);
};

child.on('exit', (code) => void shutdown(code ?? 0));
process.on('SIGINT', () => {
  child.kill();
});
process.on('SIGTERM', () => {
  child.kill();
});
