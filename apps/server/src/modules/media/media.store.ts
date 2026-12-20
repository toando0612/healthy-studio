import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { MediaAsset } from '@healthy-studio/shared';
import { config } from '../../config.js';

const SCHEMA_VERSION = 1;
const METADATA_FILE = 'metadata.json';
const THUMBNAIL_FILE = 'poster.jpg';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

interface StoredMetadata extends MediaAsset {
  schemaVersion: number;
}

const mediaRoot = path.join(config.storageDir, 'media');
const tmpRoot = path.join(config.storageDir, 'tmp');
const index = new Map<string, MediaAsset>();

/** Only canonical lowercase UUIDs ever reach a file system path. */
export function isValidMediaId(id: string): boolean {
  return UUID_RE.test(id);
}

function assertValidId(id: string): void {
  if (!isValidMediaId(id)) throw new Error(`Invalid media id: ${id}`);
}

export const mediaPaths = {
  /** Staging directory for an in-progress import. */
  workDir(id: string): string {
    assertValidId(id);
    return path.join(tmpRoot, id);
  },
  assetDir(id: string): string {
    assertValidId(id);
    return path.join(mediaRoot, id);
  },
  original(dir: string, container: MediaAsset['container']): string {
    return path.join(dir, `original.${container}`);
  },
  thumbnail(dir: string): string {
    return path.join(dir, THUMBNAIL_FILE);
  },
};

/** Creates folders, wipes leftover temp uploads and loads every asset's metadata into memory. */
export async function initMediaStore(): Promise<void> {
  await mkdir(mediaRoot, { recursive: true });
  await rm(tmpRoot, { recursive: true, force: true });
  await mkdir(tmpRoot, { recursive: true });

  index.clear();
  const entries = await readdir(mediaRoot, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory() || !isValidMediaId(entry.name)) continue;
    try {
      const raw = await readFile(path.join(mediaRoot, entry.name, METADATA_FILE), 'utf8');
      const { schemaVersion, ...asset } = JSON.parse(raw) as StoredMetadata;
      if (schemaVersion !== SCHEMA_VERSION || asset.id !== entry.name) {
        throw new Error(`unexpected schemaVersion/id`);
      }
      index.set(asset.id, asset);
    } catch (err) {
      console.warn(`[media] Skipping ${entry.name}: ${err instanceof Error ? err.message : err}`);
    }
  }
  console.log(`[media] Loaded ${index.size} asset(s) from ${mediaRoot}`);
}

export function listAssets(): MediaAsset[] {
  return [...index.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function findAsset(id: string): MediaAsset | undefined {
  return isValidMediaId(id) ? index.get(id) : undefined;
}

export async function writeMetadata(dir: string, asset: MediaAsset): Promise<void> {
  const data: StoredMetadata = { schemaVersion: SCHEMA_VERSION, ...asset };
  const file = path.join(dir, METADATA_FILE);
  await writeFile(`${file}.tmp`, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  await rename(`${file}.tmp`, file);
}

/** Atomically moves a fully prepared work dir into the library and indexes it. */
export async function commitAsset(workDir: string, asset: MediaAsset): Promise<void> {
  await rename(workDir, mediaPaths.assetDir(asset.id));
  index.set(asset.id, asset);
}

export async function deleteAsset(id: string): Promise<boolean> {
  if (!index.has(id)) return false;
  index.delete(id);
  await rm(mediaPaths.assetDir(id), { recursive: true, force: true });
  return true;
}
