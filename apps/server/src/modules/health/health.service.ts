import type { HealthResponse } from '@healthy-studio/shared';
import { config } from '../../config.js';
import { getMediaTools } from '../../lib/media-tools.js';

export function getHealth(): HealthResponse {
  const { ffmpeg, ffprobe } = getMediaTools();
  return {
    status: 'ok',
    version: config.version,
    mode: config.isProduction ? 'production' : 'development',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    ffmpeg,
    ffprobe,
  };
}
