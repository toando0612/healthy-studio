import { useId, useState, type ReactNode } from 'react';
import type { MediaAsset, MediaVideoStream } from '@healthy-studio/shared';
import { Button } from '../../components/Button.tsx';
import { Dialog } from '../../components/Dialog.tsx';
import { AlertIcon, CloseIcon, TrashIcon } from '../../components/icons.tsx';
import { mediaStreamUrl } from '../../lib/api.ts';
import { formatBytes, formatDuration, formatFps, formatResolution } from '../../lib/format.ts';

type Playback = 'loading' | 'ready' | 'unsupported' | 'error';

/** Best-guess codecs string for canPlayType. Only a hint; real playback events decide. */
function codecMime(video: MediaVideoStream): string {
  if (video.codec === 'hevc') {
    const tag = video.codecTag === 'hev1' ? 'hev1' : 'hvc1';
    return `video/mp4; codecs="${tag}.${video.profile === 'Main 10' ? '2.4.L153.B0' : '1.6.L153.B0'}"`;
  }
  if (video.codec === 'h264') return 'video/mp4; codecs="avc1.640028"';
  return 'video/mp4';
}

function canProbablyPlay(video: MediaVideoStream): boolean {
  return document.createElement('video').canPlayType(codecMime(video)) !== '';
}

function codecLabel(video: MediaVideoStream): string {
  const name = video.codec === 'hevc' ? 'HEVC' : video.codec === 'h264' ? 'H.264' : video.codec.toUpperCase();
  return [name, video.codecTag, video.profile].filter(Boolean).join(' · ');
}

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="text-right break-all text-zinc-200 tabular-nums">{children}</dd>
    </div>
  );
}

interface MediaPreviewDialogProps {
  asset: MediaAsset | null;
  onClose: () => void;
  onDelete: (asset: MediaAsset) => void;
}

export function MediaPreviewDialog({ asset, onClose, onDelete }: MediaPreviewDialogProps) {
  const titleId = useId();
  return (
    <Dialog open={asset !== null} onClose={onClose} labelledBy={titleId} className="w-[960px]">
      {/* key: reset playback state per asset */}
      {asset && <PreviewContent key={asset.id} asset={asset} titleId={titleId} onClose={onClose} onDelete={onDelete} />}
    </Dialog>
  );
}

function PreviewContent({
  asset,
  titleId,
  onClose,
  onDelete,
}: {
  asset: MediaAsset;
  titleId: string;
  onClose: () => void;
  onDelete: (asset: MediaAsset) => void;
}) {
  const [playback, setPlayback] = useState<Playback>('loading');
  const [hintUnsupported] = useState(() => !canProbablyPlay(asset.video));
  const { video, audio } = asset;

  return (
    <div className="flex h-[min(82vh,760px)]">
      <div className="relative flex min-w-0 flex-1 items-center justify-center bg-black">
        {playback !== 'unsupported' && (
          <video
            src={mediaStreamUrl(asset.id)}
            controls
            playsInline
            preload="metadata"
            className="max-h-full max-w-full"
            onLoadedMetadata={(e) => {
              // Some browsers decode the audio of an unsupported HEVC file and show no picture.
              setPlayback(e.currentTarget.videoWidth === 0 ? 'unsupported' : 'ready');
            }}
            onError={(e) => {
              const code = e.currentTarget.error?.code;
              setPlayback(code === MediaError.MEDIA_ERR_NETWORK ? 'error' : 'unsupported');
            }}
          />
        )}

        {playback === 'loading' && hintUnsupported && (
          <p className="absolute top-4 right-4 left-4 rounded-lg bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
            This browser may not support {codecLabel(video)}. Trying anyway…
          </p>
        )}

        {playback === 'unsupported' && (
          <div className="max-w-sm px-6 text-center">
            <AlertIcon className="mx-auto size-8 text-amber-400" />
            <p className="mt-3 font-semibold">This browser can’t play this video</p>
            <p className="mt-2 text-sm text-zinc-400">
              Codec: {codecLabel(video)}. Your original file is safe and unchanged.{' '}
              {video.codec === 'hevc'
                ? video.codecTag === 'hev1'
                  ? 'HEVC tagged “hev1” is not supported by Safari; try Chrome on macOS.'
                  : 'Try Safari or Chrome on macOS, which decode HEVC (hvc1) in hardware.'
                : 'Browsers cannot preview this codec yet; it can still be used for rendering later.'}
            </p>
          </div>
        )}

        {playback === 'error' && (
          <div className="max-w-sm px-6 text-center">
            <AlertIcon className="mx-auto size-8 text-rose-400" />
            <p className="mt-3 font-semibold">Could not load the video</p>
            <p className="mt-2 text-sm text-zinc-400">Check that the server is running, then reopen the preview.</p>
          </div>
        )}
      </div>

      <aside className="flex w-80 shrink-0 flex-col border-l border-zinc-800">
        <header className="flex items-start justify-between gap-3 border-b border-zinc-800 p-5">
          <h2 id={titleId} className="min-w-0 font-semibold break-words">
            {asset.originalName}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="-m-1 rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <CloseIcon />
          </button>
        </header>

        <dl className="flex-1 divide-y divide-zinc-800/70 overflow-y-auto px-5 py-2">
          <Meta label="Duration">{formatDuration(asset.durationSec)}</Meta>
          <Meta label="Resolution">{formatResolution(video.width, video.height)}</Meta>
          {video.rotation !== 0 && (
            <Meta label="Stored as">
              {formatResolution(video.codedWidth, video.codedHeight)} · rotated {video.rotation}°
            </Meta>
          )}
          <Meta label="Frame rate">{formatFps(video.fps)}</Meta>
          <Meta label="Video codec">{codecLabel(video)}</Meta>
          <Meta label="Pixel format">{video.pixelFormat ?? '—'}</Meta>
          <Meta label="Dynamic range">
            {video.isHdr ? `HDR (${video.colorTransfer === 'arib-std-b67' ? 'HLG' : 'PQ'})` : 'SDR'}
          </Meta>
          <Meta label="Audio">
            {audio
              ? [audio.codec.toUpperCase(), audio.sampleRate && `${audio.sampleRate / 1000} kHz`, audio.channels && `${audio.channels} ch`]
                  .filter(Boolean)
                  .join(' · ')
              : 'No audio'}
          </Meta>
          <Meta label="Container">{asset.container.toUpperCase()}</Meta>
          <Meta label="File size">{formatBytes(asset.sizeBytes)}</Meta>
          <Meta label="Imported">{new Date(asset.createdAt).toLocaleString()}</Meta>
        </dl>

        <footer className="border-t border-zinc-800 p-5">
          <Button variant="secondary" className="w-full hover:border-rose-500/50 hover:text-rose-400" onClick={() => onDelete(asset)}>
            <TrashIcon className="size-4" />
            Delete video
          </Button>
        </footer>
      </aside>
    </div>
  );
}
