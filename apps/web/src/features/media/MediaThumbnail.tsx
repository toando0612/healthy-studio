import { useState } from 'react';
import type { MediaAsset } from '@healthy-studio/shared';
import { FilmIcon } from '../../components/icons.tsx';
import { mediaThumbnailUrl } from '../../lib/api.ts';

/** Poster JPEG generated once at import; never loads the original video. */
export function MediaThumbnail({ asset }: { asset: MediaAsset }) {
  const [failed, setFailed] = useState(false);

  if (!asset.hasThumbnail || failed) {
    return (
      <div className="grid size-full place-items-center bg-gradient-to-b from-zinc-800 to-zinc-900 text-zinc-600">
        <FilmIcon className="size-8" />
      </div>
    );
  }
  return (
    <img
      src={mediaThumbnailUrl(asset.id)}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="size-full object-contain"
    />
  );
}
