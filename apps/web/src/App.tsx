import { useCallback, useEffect, useState } from 'react';
import type { BinaryStatus, HealthResponse } from '@healthy-studio/shared';
import { fetchHealth } from './lib/api.ts';

type HealthState =
  | { kind: 'loading' }
  | { kind: 'ok'; data: HealthResponse }
  | { kind: 'error'; message: string };

function StatusRow({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <span className="flex items-center gap-3 font-medium">
        <span className={`size-2.5 rounded-full ${ok ? 'bg-emerald-500' : 'bg-rose-500'}`} />
        {label}
      </span>
      <span className="truncate text-sm text-slate-500">{detail}</span>
    </li>
  );
}

function binaryDetail(status: BinaryStatus): string {
  return status.available ? `v${status.version ?? '?'}` : 'unavailable';
}

export default function App() {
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

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6">
      <h1 className="text-3xl font-bold tracking-tight">Healthy Studio</h1>
      <p className="mt-1 text-slate-500">Local studio for short nutrition &amp; fitness videos.</p>

      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">System status</h2>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>

        {health.kind === 'loading' && <p className="mt-4 text-sm text-slate-500">Checking…</p>}

        {health.kind === 'error' && (
          <ul className="mt-2 divide-y divide-slate-100">
            <StatusRow label="Backend" ok={false} detail={health.message} />
          </ul>
        )}

        {health.kind === 'ok' && (
          <>
            <ul className="mt-2 divide-y divide-slate-100">
              <StatusRow
                label="Backend"
                ok
                detail={`v${health.data.version} · ${health.data.mode} · up ${health.data.uptimeSeconds}s`}
              />
              <StatusRow label="FFmpeg" ok={health.data.ffmpeg.available} detail={binaryDetail(health.data.ffmpeg)} />
              <StatusRow label="FFprobe" ok={health.data.ffprobe.available} detail={binaryDetail(health.data.ffprobe)} />
            </ul>
            <p className="mt-4 text-xs text-slate-400">Checked at {new Date(health.data.timestamp).toLocaleString()}</p>
          </>
        )}
      </section>
    </main>
  );
}
