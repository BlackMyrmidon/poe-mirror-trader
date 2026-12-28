import esbuild from 'esbuild';
import fs from 'node:fs';

const prod = process.argv.includes('--prod');
fs.mkdirSync('dist-electron', { recursive: true });

const shared = {
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: ['electron', 'uiohook-napi'],
  logLevel: 'warning',
  minify: prod,
  sourcemap: prod ? false : 'inline',
  define: {
    'process.env.NODE_ENV': JSON.stringify(prod ? 'production' : 'development'),
  },
};

await esbuild.build({
  ...shared,
  entryPoints: ['electron/main.ts'],
  outfile: 'dist-electron/main.cjs',
});

await esbuild.build({
  ...shared,
  entryPoints: ['electron/preload.ts'],
  outfile: 'dist-electron/preload.cjs',
});

console.log(`Built Electron main + preload (${prod ? 'production' : 'development'}).`);
