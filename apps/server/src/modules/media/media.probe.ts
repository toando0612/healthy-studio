import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { MediaAudioStream, MediaVideoStream, Rotation } from '@healthy-studio/shared';
import { config } from '../../config.js';
import { HttpError } from '../../lib/http-error.js';

const execFileAsync = promisify(execFile);

interface FfprobeStream {
  codec_type?: string;
  codec_name?: string;
  codec_tag_string?: string;
  profile?: string;
  width?: number;
  height?: number;
  avg_frame_rate?: string;
  r_frame_rate?: string;
  pix_fmt?: string;
  color_transfer?: string;
  color_primaries?: string;
  sample_rate?: string;
  channels?: number;
  duration?: string;
  disposition?: { attached_pic?: number };
  tags?: Record<string, string>;
  side_data_list?: Array<{ side_data_type?: string; rotation?: number }>;
}

interface FfprobeOutput {
  streams?: FfprobeStream[];
  format?: { format_name?: string; duration?: string };
}

export interface ProbeResult {
  durationSec: number;
  video: MediaVideoStream;
  audio: MediaAudioStream | null;
}

// The ISO-BMFF demuxer reports one shared list ("mov,mp4,m4a,3gp,3g2,mj2") for both MOV and MP4.
const ISO_BMFF_FORMATS = new Set(['mov', 'mp4']);
const HDR_TRANSFERS = new Set(['arib-std-b67', 'smpte2084']);

function invalid(message: string): HttpError {
  return new HttpError(422, 'INVALID_VIDEO', message);
}

function parseRate(rate: string | undefined): number | null {
  if (!rate) return null;
  const [num, den] = rate.split('/').map(Number);
  if (!num || !den || !Number.isFinite(num / den)) return null;
  return Math.round((num / den) * 1000) / 1000;
}

function known(value: string | undefined): string | null {
  return value && value !== 'unknown' ? value : null;
}

function parsePositive(value: string | number | undefined): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Display Matrix `rotation` is counter-clockwise (iPhone portrait = -90);
 * the legacy `rotate` tag is clockwise (= 90). Normalized to clockwise 0/90/180/270.
 */
function readRotation(stream: FfprobeStream): Rotation {
  const matrix = stream.side_data_list?.find((d) => d.side_data_type === 'Display Matrix');
  let clockwise = 0;
  if (typeof matrix?.rotation === 'number') clockwise = -matrix.rotation;
  else if (stream.tags?.rotate) clockwise = Number(stream.tags.rotate) || 0;
  const normalized = (((Math.round(clockwise / 90) * 90) % 360) + 360) % 360;
  return normalized as Rotation;
}

/** Runs FFprobe on a file and validates it is a real MP4/MOV video. Never modifies the file. */
export async function probeVideo(filePath: string): Promise<ProbeResult> {
  let output: FfprobeOutput;
  try {
    const { stdout } = await execFileAsync(
      config.ffprobePath,
      ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', filePath],
      { timeout: 30_000, maxBuffer: 10 * 1024 * 1024 },
    );
    output = JSON.parse(stdout) as FfprobeOutput;
  } catch {
    throw invalid('The file could not be read as a video.');
  }

  const formats = (output.format?.format_name ?? '').split(',').map((f) => f.trim());
  if (!formats.some((f) => ISO_BMFF_FORMATS.has(f))) {
    throw invalid('The file is not a valid MP4/MOV container.');
  }

  const streams = output.streams ?? [];
  const v = streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  if (!v || !v.codec_name) throw invalid('The file has no video track.');

  const codedWidth = parsePositive(v.width);
  const codedHeight = parsePositive(v.height);
  if (!codedWidth || !codedHeight) throw invalid('The video track has no valid resolution.');

  const durationSec = parsePositive(output.format?.duration) ?? parsePositive(v.duration);
  if (!durationSec) throw invalid('The video has no valid duration.');

  const rotation = readRotation(v);
  const swap = rotation === 90 || rotation === 270;
  const colorTransfer = known(v.color_transfer);

  const a = streams.find((s) => s.codec_type === 'audio');

  return {
    durationSec: Math.round(durationSec * 1000) / 1000,
    video: {
      codec: v.codec_name,
      codecTag: v.codec_tag_string && !v.codec_tag_string.startsWith('[') ? v.codec_tag_string : null,
      profile: v.profile ?? null,
      codedWidth,
      codedHeight,
      width: swap ? codedHeight : codedWidth,
      height: swap ? codedWidth : codedHeight,
      rotation,
      fps: parseRate(v.avg_frame_rate) ?? parseRate(v.r_frame_rate),
      pixelFormat: v.pix_fmt ?? null,
      colorTransfer,
      colorPrimaries: known(v.color_primaries),
      isHdr: colorTransfer !== null && HDR_TRANSFERS.has(colorTransfer),
    },
    audio: a?.codec_name
      ? { codec: a.codec_name, sampleRate: parsePositive(a.sample_rate), channels: parsePositive(a.channels) }
      : null,
  };
}

/**
 * Best-effort poster frame. FFmpeg auto-applies rotation, so the JPEG is upright.
 * Returns false (never throws) if FFmpeg is missing or fails.
 */
export async function generateThumbnail(
  inputPath: string,
  outputPath: string,
  durationSec: number,
): Promise<boolean> {
  const seek = Math.min(1, durationSec / 10).toFixed(3);
  try {
    await execFileAsync(
      config.ffmpegPath,
      [
        '-v', 'error', '-nostdin',
        '-ss', seek, '-i', inputPath,
        '-frames:v', '1', '-an',
        '-vf', 'scale=480:480:force_original_aspect_ratio=decrease:force_divisible_by=2',
        '-q:v', '4', '-y', outputPath,
      ],
      { timeout: 30_000 },
    );
    return true;
  } catch (err) {
    console.warn(`[media] Thumbnail generation failed: ${err instanceof Error ? err.message : err}`);
    return false;
  }
}
