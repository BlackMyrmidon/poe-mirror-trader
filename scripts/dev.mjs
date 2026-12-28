// Starts the Vite dev server + local API without the native-config-loader warning.
process.env.VITE_CONFIG_NATIVE_IGNORE_WARNING = 'true';
const { createServer } = await import('vite');

const server = await createServer({
  server: { port: 5173, strictPort: true, host: '127.0.0.1' },
});
await server.listen();
server.printUrls();

const shutdown = async () => {
  await server.close().catch(() => undefined);
  process.exit(0);
};
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
