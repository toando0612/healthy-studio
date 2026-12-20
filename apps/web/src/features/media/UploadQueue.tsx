import { CloseIcon } from '../../components/icons.tsx';
import { formatBytes } from '../../lib/format.ts';
import type { UploadItem } from './useUploadQueue.ts';

interface UploadQueueProps {
  items: UploadItem[];
  onCancel: (id: string) => void;
  onDismiss: (id: string) => void;
  onClearFinished: () => void;
}

const statusLabel: Record<UploadItem['status'], string> = {
  queued: 'Queued',
  uploading: 'Uploading',
  processing: 'Processing…',
  done: 'Imported',
  error: 'Failed',
};

export function UploadQueue({ items, onCancel, onDismiss, onClearFinished }: UploadQueueProps) {
  if (items.length === 0) return null;
  const hasFinished = items.some((i) => i.status === 'done' || i.status === 'error');

  return (
    <section className="mb-8 rounded-xl border border-zinc-800 bg-zinc-900/60">
      <header className="flex items-center justify-between border-b border-zinc-800 px-4 py-2.5">
        <h2 className="text-sm font-medium">Uploads</h2>
        {hasFinished && (
          <button type="button" onClick={onClearFinished} className="text-xs text-zinc-400 hover:text-zinc-100">
            Clear finished
          </button>
        )}
      </header>
      <ul className="divide-y divide-zinc-800/70">
        {items.map((item) => {
          const finished = item.status === 'done' || item.status === 'error';
          const pct = Math.round(item.progress * 100);
          return (
            <li key={item.id} className="flex items-center gap-4 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="truncate text-sm">{item.file.name}</p>
                  <span
                    className={`shrink-0 text-xs tabular-nums ${
                      item.status === 'error' ? 'text-rose-400' : item.status === 'done' ? 'text-emerald-400' : 'text-zinc-400'
                    }`}
                  >
                    {item.status === 'uploading' ? `${pct}%` : statusLabel[item.status]}
                  </span>
                </div>
                {item.status === 'error' ? (
                  <p className="mt-1 truncate text-xs text-rose-400/90" title={item.error}>
                    {item.error}
                  </p>
                ) : (
                  <div className="mt-2 flex items-center gap-3">
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className={`h-full rounded-full transition-[width] ${
                          item.status === 'processing' ? 'animate-pulse bg-emerald-400' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${item.status === 'queued' ? 0 : pct}%` }}
                      />
                    </div>
                    <span className="text-xs text-zinc-500 tabular-nums">{formatBytes(item.file.size)}</span>
                  </div>
                )}
              </div>
              {item.status !== 'processing' && (
                <button
                  type="button"
                  onClick={() => (finished ? onDismiss(item.id) : onCancel(item.id))}
                  aria-label={finished ? 'Dismiss' : 'Cancel upload'}
                  title={finished ? 'Dismiss' : 'Cancel upload'}
                  className="rounded-md p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-100"
                >
                  <CloseIcon className="size-4" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
