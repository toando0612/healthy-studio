import { createApp } from './app.js';
import { config } from './config.js';
import { initMediaToolsStatus } from './modules/health/health.service.js';

const tools = await initMediaToolsStatus();
for (const [name, status] of Object.entries(tools)) {
  console.log(
    status.available
      ? `[server] ${name} ${status.version ?? '(unknown version)'} available`
      : `[server] WARNING: ${name} unavailable: ${status.error}`,
  );
}

const app = createApp();
const server = app.listen(config.port, config.host, () => {
  const mode = config.isProduction ? 'production' : 'development';
  console.log(`[server] Listening on http://${config.host}:${config.port} (${mode})`);
});

server.on('error', (err) => {
  console.error('[server] Failed to start:', err.message);
  process.exit(1);
});
