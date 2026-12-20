import { readFileSync } from 'node:fs';
import path from 'node:path';

// Same relative depth from src/ (dev via tsx) and dist/ (production build).
const serverRoot = path.resolve(import.meta.dirname, '..');
const repoRoot = path.resolve(serverRoot, '../..');

const pkg = JSON.parse(readFileSync(path.join(serverRoot, 'package.json'), 'utf8')) as {
  version: string;
};

const MIB = 1024 * 1024;

/** Reads a positive integer env var; fails fast at startup on a bad value. */
function positiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`Invalid ${name}="${raw}": expected a positive integer.`);
  }
  return value;
}

export const config = {
  host: '127.0.0.1',
  /** 0 picks a free port (used by tests). */
  port: Number(process.env.PORT ?? 4000),
  isProduction: process.env.NODE_ENV === 'production',
  version: pkg.version,
  webDistDir: path.join(repoRoot, 'apps/web/dist'),
  storageDir: path.resolve(process.env.STORAGE_DIR ?? path.join(repoRoot, 'storage')),
  ffmpegPath: process.env.FFMPEG_PATH ?? 'ffmpeg',
  ffprobePath: process.env.FFPROBE_PATH ?? 'ffprobe',
  /**
   * Max time to receive one whole request (Node's server.requestTimeout).
   * Generous so multi-GiB uploads from slow disks are never cut off; headers still time out at 60 s.
   */
  requestTimeoutMs: positiveIntEnv('REQUEST_TIMEOUT_MINUTES', 60) * 60_000,
  media: {
    /** Single source of truth for upload limits; exposed at GET /api/media/upload-config. */
    maxFileBytes: positiveIntEnv('MEDIA_MAX_UPLOAD_MB', 2048) * MIB,
  },
} as const;
