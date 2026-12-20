import type { BinaryStatus } from '@healthy-studio/shared';
import { config } from '../config.js';
import { checkBinary } from './binary-check.js';

export interface MediaToolsStatus {
  ffmpeg: BinaryStatus;
  ffprobe: BinaryStatus;
}

const notChecked: BinaryStatus = { available: false, version: null, error: 'Not checked yet' };
let status: MediaToolsStatus = { ffmpeg: notChecked, ffprobe: notChecked };

/** Called once at startup; every consumer reads the cached result. */
export async function initMediaTools(): Promise<MediaToolsStatus> {
  const [ffmpeg, ffprobe] = await Promise.all([
    checkBinary(config.ffmpegPath),
    checkBinary(config.ffprobePath),
  ]);
  status = { ffmpeg, ffprobe };
  return status;
}

export function getMediaTools(): MediaToolsStatus {
  return status;
}
