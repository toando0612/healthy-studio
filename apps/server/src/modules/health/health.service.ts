import type { BinaryStatus, HealthResponse } from '@healthy-studio/shared';
import { config } from '../../config.js';
import { checkBinary } from '../../lib/binary-check.js';

interface MediaToolsStatus {
  ffmpeg: BinaryStatus;
  ffprobe: BinaryStatus;
}

const notChecked: BinaryStatus = { available: false, version: null, error: 'Not checked yet' };
let mediaTools: MediaToolsStatus = { ffmpeg: notChecked, ffprobe: notChecked };

/** Called once at startup; the result is cached for every health request. */
export async function initMediaToolsStatus(): Promise<MediaToolsStatus> {
  const [ffmpeg, ffprobe] = await Promise.all([
    checkBinary(config.ffmpegPath),
    checkBinary(config.ffprobePath),
  ]);
  mediaTools = { ffmpeg, ffprobe };
  return mediaTools;
}

export function getHealth(): HealthResponse {
  return {
    status: 'ok',
    version: config.version,
    mode: config.isProduction ? 'production' : 'development',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    ffmpeg: mediaTools.ffmpeg,
    ffprobe: mediaTools.ffprobe,
  };
}
