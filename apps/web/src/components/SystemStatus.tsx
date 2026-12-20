import { useCallback, useEffect, useState } from 'react';
import type { HealthResponse } from '@healthy-studio/shared';
import { fetchHealth } from '../lib/api.ts';
import { RefreshIcon } from './icons.tsx';

type HealthState = { kind: 'loading' } | { kind: 'ok'; data: HealthResponse } | { kind: 'error'; message: string };

function Row({ label, ok, detail, title }: { label: string; ok: boolean | null; detail: string; title?: string }) {
  const dot = ok === null ? 'bg-zinc-600' : ok ? 'bg-emerald-500' : 'bg-rose-500';
  return (
    <li className="flex items-center justify-between gap-2 py-1" title={title}>
      <span className="flex items-center gap-2 text-zinc-300">
        <span className={`size-1.5 rounded-full ${dot}`} />
        {label}
      </span>
      <span className="truncate text-zinc-500">{detail}</span>
    </li>
  );
}

/** Compact system status for the sidebar footer. */
export function SystemStatus() {
  const [health, setHealth] = useState<HealthState>({ kind: 'loading' });

  const load = useCallback(async () => {
    setHealth({ kind: 'loading' });
    try {
      setHealth({ kind: 'ok', data: await fetchHealth() });
    } catch (err) {
      setHealth({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const data = health.kind === 'ok' ? health.data : null;
  const pending = health.kind === 'loading';

  return (
    <section className="text-xs">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="font-medium tracking-wide text-zinc-500 uppercase">System</h2>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
          aria-label="Refresh system status"
        >
          <RefreshIcon className={`size-3.5 ${pending ? 'animate-spin' : ''}`} />
        </button>
      </div>
      <ul>
        <Row
          label="API"
          ok={pending ? null : health.kind === 'ok'}
          detail={data ? `v${data.version} · ${data.mode}` : health.kind === 'error' ? 'offline' : '…'}
          title={health.kind === 'error' ? health.message : undefined}
        />
        {(['ffmpeg', 'ffprobe'] as const).map((tool) => {
          const status = data?.[tool];
          return (
            <Row
              key={tool}
              label={tool === 'ffmpeg' ? 'FFmpeg' : 'FFprobe'}
              ok={status ? status.available : null}
              detail={status ? (status.available ? (status.version ?? '?') : 'unavailable') : '—'}
              title={status?.error}
            />
          );
        })}
      </ul>
    </section>
  );
}
