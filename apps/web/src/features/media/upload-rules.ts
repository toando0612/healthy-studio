import type { MediaUploadConfig } from '@healthy-studio/shared';
import { formatBytes } from '../../lib/format.ts';

/** <input accept>: extensions come from the server; fall back to any video while loading. */
export function fileInputAccept(config: MediaUploadConfig | null): string {
  return config ? config.allowedExtensions.join(',') : 'video/*';
}

export function describeUploadRules(config: MediaUploadConfig | null): string {
  if (!config) return 'MP4 or MOV';
  const types = config.allowedExtensions.map((e) => e.slice(1).toUpperCase()).join(' or ');
  return `${types} · up to ${formatBytes(config.maxFileBytes)} each`;
}

/**
 * Client-side pre-check against the server-provided rules so obviously invalid files fail
 * instantly. Without a config yet, only the server validates.
 */
export function validateUploadFile(file: File, config: MediaUploadConfig | null): string | null {
  if (file.size === 0) return 'The file is empty.';
  if (!config) return null;
  const dot = file.name.lastIndexOf('.');
  const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : '';
  if (!config.allowedExtensions.includes(ext)) {
    return `Only ${config.allowedExtensions.join(' and ')} videos are supported.`;
  }
  if (file.size > config.maxFileBytes) return `The file exceeds the ${formatBytes(config.maxFileBytes)} limit.`;
  return null;
}
