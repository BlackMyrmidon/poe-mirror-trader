import esbuild from 'esbuild';
import fs from 'node:fs';

fs.mkdirSync('dist-server', { recursive: true });
await esbuild.build({
  entryPoints: ['server/standalone-main.ts'],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  packages: 'external',
  outfile: 'dist-server/standalone.mjs',
  logLevel: 'warning',
  sourcemap: false,
  minify: false,
});
console.log('Built standalone web server (dist-server/standalone.mjs).');
