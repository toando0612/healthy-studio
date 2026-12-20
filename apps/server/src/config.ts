import { readFileSync } from 'node:fs';
import path from 'node:path';

// Same relative depth from src/ (dev via tsx) and dist/ (production build).
const serverRoot = path.resolve(import.meta.dirname, '..');
const repoRoot = path.resolve(serverRoot, '../..');

const pkg = JSON.parse(readFileSync(path.join(serverRoot, 'package.json'), 'utf8')) as {
  version: string;
};

export const config = {
  host: '127.0.0.1',
  port: Number(process.env.PORT ?? 4000),
  isProduction: process.env.NODE_ENV === 'production',
  version: pkg.version,
  webDistDir: path.join(repoRoot, 'apps/web/dist'),
  ffmpegPath: process.env.FFMPEG_PATH ?? 'ffmpeg',
  ffprobePath: process.env.FFPROBE_PATH ?? 'ffprobe',
} as const;
