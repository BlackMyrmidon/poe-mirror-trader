import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startPoeMirrorTraderServer } from './standalone';
import { stopAllLiveSessions } from './live';

const here = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST ?? '127.0.0.1';
const staticDir =
  process.env.POE_MIRROR_TRADER_DIST ?? process.env.EXILE_TRADER_DIST ?? path.resolve(here, '..', 'dist');

const started = await startPoeMirrorTraderServer({ staticDir, port, host, desktop: false });
console.log(`PoE Mirror Trader is running at ${started.url}`);
console.log(`Serving UI from ${staticDir}`);

const shutdown = async () => {
  stopAllLiveSessions();
  await started.close();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
