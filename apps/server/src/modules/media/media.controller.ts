import type { Request, Response } from 'express';
import type { MediaAsset, MediaListResponse, MediaUploadConfig } from '@healthy-studio/shared';
import { HttpError, notFound } from '../../lib/http-error.js';
import { getUploadConfig, importMedia } from './media.service.js';
import { deleteAsset, findAsset, listAssets, mediaPaths } from './media.store.js';

type IdParams = { id: string };

function requireAsset(id: string): MediaAsset {
  const asset = findAsset(id);
  if (!asset) throw notFound('Media not found', 'MEDIA_NOT_FOUND');
  return asset;
}

/**
 * Sends a file with Range/ETag support (via `send`). With a callback, `send` hands every
 * error to us instead of responding, so 416 and missing files are answered here.
 */
function sendFile(
  res: Response,
  filePath: string,
  sizeBytes: number,
  headers: Record<string, string>,
): Promise<void> {
  return new Promise((resolve, reject) => {
    for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
    res.sendFile(filePath, (err?: Error & { code?: string; status?: number }) => {
      if (!err || res.headersSent || err.code === 'ECONNABORTED' || err.code === 'ECONNRESET') return resolve();
      if (err.status === 416) {
        res.status(416).setHeader('Content-Range', `bytes */${sizeBytes}`);
        return reject(new HttpError(416, 'RANGE_NOT_SATISFIABLE', 'Requested range not satisfiable.'));
      }
      reject(err.status === 404 ? notFound('Media file missing', 'MEDIA_NOT_FOUND') : err);
    });
  });
}

export async function uploadMediaHandler(req: Request, res: Response<MediaAsset>): Promise<void> {
  const lengthHeader = req.headers['content-length'];
  try {
    const asset = await importMedia({
      body: req,
      rawFileName: req.get('X-File-Name'),
      contentLength: lengthHeader ? Number(lengthHeader) : null,
    });
    res.status(201).json(asset);
  } catch (err) {
    // The rest of the body may still be in flight: close the connection after replying.
    if (err instanceof HttpError && !req.complete) res.setHeader('Connection', 'close');
    throw err;
  }
}

export function uploadConfigHandler(_req: Request, res: Response<MediaUploadConfig>): void {
  res.json(getUploadConfig());
}

export function listMediaHandler(_req: Request, res: Response<MediaListResponse>): void {
  res.json({ items: listAssets() });
}

export function getMediaHandler(req: Request<IdParams>, res: Response<MediaAsset>): void {
  res.json(requireAsset(req.params.id));
}

export async function streamMediaHandler(req: Request<IdParams>, res: Response): Promise<void> {
  const asset = requireAsset(req.params.id);
  const file = mediaPaths.original(mediaPaths.assetDir(asset.id), asset.container);
  // MOV and MP4 are both ISO-BMFF; video/mp4 gives the widest <video> compatibility (Chrome ignores video/quicktime).
  await sendFile(res, file, asset.sizeBytes, { 'Content-Type': 'video/mp4' });
}

export async function thumbnailHandler(req: Request<IdParams>, res: Response): Promise<void> {
  const asset = requireAsset(req.params.id);
  if (!asset.hasThumbnail) throw notFound('Thumbnail not available', 'THUMBNAIL_NOT_FOUND');
  // Generated once per immutable asset: safe to cache for long.
  const thumbnail = mediaPaths.thumbnail(mediaPaths.assetDir(asset.id));
  await sendFile(res, thumbnail, 0, {
    'Cache-Control': 'private, max-age=31536000, immutable',
  });
}

export async function deleteMediaHandler(req: Request<IdParams>, res: Response): Promise<void> {
  requireAsset(req.params.id);
  await deleteAsset(req.params.id);
  res.status(204).end();
}
