import type { MediaAsset } from '@healthy-studio/shared';
import { TrashIcon } from '../../components/icons.tsx';
import { formatBytes, formatDuration, formatResolution } from '../../lib/format.ts';
import { MediaThumbnail } from './MediaThumbnail.tsx';

interface MediaCardProps {
  asset: MediaAsset;
  onOpen: (asset: MediaAsset) => void;
  onDelete: (asset: MediaAsset) => void;
}

export function MediaCard({ asset, onOpen, onDelete }: MediaCardProps) {
  return (
    <div className="group relative">
      <button
        type="button"
        onClick={() => onOpen(asset)}
        className="block w-full text-left focus-visible:outline-none"
        title={asset.originalName}
      >
        <div className="relative aspect-[9/16] overflow-hidden rounded-xl bg-zinc-900 ring-1 ring-zinc-800 transition group-hover:ring-zinc-600 group-has-[:focus-visible]:ring-2 group-has-[:focus-visible]:ring-emerald-400">
          <MediaThumbnail asset={asset} />
          <span className="absolute right-2 bottom-2 rounded-md bg-black/75 px-1.5 py-0.5 text-xs font-medium tabular-nums">
            {formatDuration(asset.durationSec)}
          </span>
        </div>
        <p className="mt-2.5 truncate text-sm font-medium">{asset.originalName}</p>
        <p className="mt-0.5 text-xs text-zinc-500 tabular-nums">
          {formatResolution(asset.video.width, asset.video.height)} · {formatBytes(asset.sizeBytes)}
        </p>
      </button>
      <button
        type="button"
        onClick={() => onDelete(asset)}
        aria-label={`Delete ${asset.originalName}`}
        className="absolute top-2 right-2 rounded-lg bg-black/70 p-1.5 text-zinc-300 opacity-0 transition group-hover:opacity-100 hover:text-rose-400 focus-visible:opacity-100"
      >
        <TrashIcon className="size-4" />
      </button>
    </div>
  );
}

export function MediaCardSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="aspect-[9/16] rounded-xl bg-zinc-900" />
      <div className="mt-3 h-3.5 w-3/4 rounded bg-zinc-900" />
      <div className="mt-2 h-3 w-1/2 rounded bg-zinc-900" />
    </div>
  );
}
