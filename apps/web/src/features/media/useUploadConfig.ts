import { useEffect, useState } from 'react';
import type { MediaUploadConfig } from '@healthy-studio/shared';
import { fetchUploadConfig } from '../../lib/api.ts';

/** Upload limits from the server (single source of truth). null until loaded or if unavailable. */
export function useUploadConfig(): MediaUploadConfig | null {
  const [config, setConfig] = useState<MediaUploadConfig | null>(null);

  useEffect(() => {
    let active = true;
    fetchUploadConfig()
      .then((c) => active && setConfig(c))
      .catch(() => {
        // Server still enforces the limits; the UI just skips the pre-check.
      });
    return () => {
      active = false;
    };
  }, []);

  return config;
}
