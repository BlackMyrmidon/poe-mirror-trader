import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const entry = path.join(root, 'dist-server', 'standalone.mjs');
if (!fs.existsSync(entry)) {
  console.error('dist-server/standalone.mjs is missing. Run "npm run build" first.');
  process.exit(1);
}
if (!fs.existsSync(path.join(root, 'dist', 'index.html'))) {
  console.error('dist/index.html is missing. Run "npm run build" first.');
  process.exit(1);
}
const child = spawn(process.execPath, [entry], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, PORT: process.env.PORT ?? '4173', HOST: process.env.HOST ?? '127.0.0.1' },
});
child.on('exit', (code) => process.exit(code ?? 0));
