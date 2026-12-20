import { createApp } from './app.js';
import { config } from './config.js';
import { initMediaTools } from './lib/media-tools.js';
import { initMediaStore } from './modules/media/media.store.js';

const tools = await initMediaTools();
for (const [name, status] of Object.entries(tools)) {
  console.log(
    status.available
      ? `[server] ${name} ${status.version ?? '(unknown version)'} available`
      : `[server] WARNING: ${name} unavailable: ${status.error}`,
  );
}
await initMediaStore();

const app = createApp();
const server = app.listen(config.port, config.host, () => {
  const mode = config.isProduction ? 'production' : 'development';
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : config.port;
  console.log(`[server] Listening on http://${config.host}:${port} (${mode})`);
});
// Large uploads: allow the whole body enough time; headers keep Node's default 60 s limit.
server.requestTimeout = config.requestTimeoutMs;

server.on('error', (err) => {
  console.error('[server] Failed to start:', err.message);
  process.exit(1);
});
