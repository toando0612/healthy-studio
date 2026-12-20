import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rm, statfs } from 'node:fs/promises';
import type { IncomingMessage } from 'node:http';
import path from 'node:path';
import type { MediaAsset, MediaContainer, MediaUploadConfig } from '@healthy-studio/shared';
import { config } from '../../config.js';
import { HttpError } from '../../lib/http-error.js';
import { getMediaTools } from '../../lib/media-tools.js';
import { generateThumbnail, probeVideo } from './media.probe.js';
import { commitAsset, mediaPaths, writeMetadata } from './media.store.js';

const EXTENSION_TO_CONTAINER: Record<string, MediaContainer> = { '.mp4': 'mp4', '.mov': 'mov' };
/** Free space to keep on the volume besides the incoming file. */
const DISK_HEADROOM_BYTES = 512 * 1024 * 1024;

function formatLimit(bytes: number): string {
  const gib = bytes / 1024 ** 3;
  return gib >= 1 ? `${Number(gib.toFixed(2))} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
}

export const fileTooLarge = () =>
  new HttpError(413, 'FILE_TOO_LARGE', `The file exceeds the ${formatLimit(config.media.maxFileBytes)} limit.`);

const insufficientStorage = () =>
  new HttpError(507, 'INSUFFICIENT_STORAGE', 'Not enough free disk space to store this video.');

export function getUploadConfig(): MediaUploadConfig {
  return { maxFileBytes: config.media.maxFileBytes, allowedExtensions: Object.keys(EXTENSION_TO_CONTAINER) };
}

async function assertDiskSpace(dir: string, incomingBytes: number): Promise<void> {
  const fs = await statfs(dir);
  if (fs.bavail * fs.bsize < incomingBytes + DISK_HEADROOM_BYTES) throw insufficientStorage();
}

/** Display-only name: no directories, no control characters, bounded length. */
function sanitizeFileName(raw: string): string {
  const base = path.basename(raw.replaceAll('\\', '/'));
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return cleaned.slice(0, 255) || 'untitled';
}

/**
 * Streams the request body to disk without buffering it in memory.
 * On overflow the request is NOT destroyed: it is unpiped and drained so the
 * caller can still answer 413 on a live connection.
 */
function writeBodyToFile(req: IncomingMessage, filePath: string, maxBytes: number): Promise<number> {
  return new Promise((resolve, reject) => {
    let received = 0;
    let settled = false;
    const out = createWriteStream(filePath, { flags: 'wx' });

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      req.unpipe(out);
      out.destroy();
      reject(err);
    };

    // This listener also keeps the request flowing (drained) after unpipe.
    req.on('data', (chunk: Buffer) => {
      received += chunk.length;
      if (received > maxBytes) fail(fileTooLarge());
    });
    const aborted = () => fail(new HttpError(400, 'UPLOAD_ABORTED', 'The upload was interrupted.'));
    req.on('close', () => {
      if (!req.complete) aborted();
    });
    req.on('error', aborted); // ECONNRESET "aborted" when the client disconnects
    out.on('error', fail);
    out.on('finish', () => {
      if (settled) return;
      settled = true;
      resolve(received);
    });

    req.pipe(out);
  });
}

export interface ImportRequest {
  body: IncomingMessage;
  rawFileName: string | undefined;
  contentLength: number | null;
}

export async function importMedia({ body, rawFileName, contentLength }: ImportRequest): Promise<MediaAsset> {
  if (!getMediaTools().ffprobe.available) {
    throw new HttpError(503, 'MEDIA_TOOLS_UNAVAILABLE', 'FFprobe is not available; cannot import videos.');
  }
  if (!rawFileName) {
    throw new HttpError(400, 'MISSING_FILE_NAME', 'The X-File-Name header is required.');
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawFileName);
  } catch {
    throw new HttpError(400, 'MISSING_FILE_NAME', 'The X-File-Name header is not valid URI encoding.');
  }
  const originalName = sanitizeFileName(decoded);
  const container = EXTENSION_TO_CONTAINER[path.extname(originalName).toLowerCase()];
  if (!container) {
    throw new HttpError(415, 'UNSUPPORTED_FILE_TYPE', 'Only .mp4 and .mov videos are supported.');
  }
  if (contentLength !== null && contentLength > config.media.maxFileBytes) throw fileTooLarge();
  if (contentLength !== null) await assertDiskSpace(config.storageDir, contentLength);

  const id = randomUUID();
  const workDir = mediaPaths.workDir(id);
  await mkdir(workDir, { recursive: true });

  try {
    const filePath = mediaPaths.original(workDir, container);
    const sizeBytes = await writeBodyToFile(body, filePath, config.media.maxFileBytes);
    if (sizeBytes === 0) throw new HttpError(422, 'INVALID_VIDEO', 'The file is empty.');

    const probe = await probeVideo(filePath);
    const hasThumbnail = getMediaTools().ffmpeg.available
      ? await generateThumbnail(filePath, mediaPaths.thumbnail(workDir), probe.durationSec)
      : false;

    const asset: MediaAsset = {
      id,
      originalName,
      container,
      sizeBytes,
      durationSec: probe.durationSec,
      createdAt: new Date().toISOString(),
      hasThumbnail,
      video: probe.video,
      audio: probe.audio,
    };
    await writeMetadata(workDir, asset);
    await commitAsset(workDir, asset);
    return asset;
  } catch (caught) {
    const err = (caught as NodeJS.ErrnoException)?.code === 'ENOSPC' ? insufficientStorage() : caught;
    await rm(workDir, { recursive: true, force: true });
    if (err instanceof HttpError) console.warn(`[media] Import of "${originalName}" failed: ${err.code}`);
    throw err;
  }
}
