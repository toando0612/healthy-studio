import type { ReactNode } from 'react';
import { AlertIcon } from './icons.tsx';
import { Button } from './Button.tsx';

export function ErrorState({ title, message, onRetry }: { title: string; message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-500/20 bg-rose-500/5 px-6 py-16 text-center">
      <AlertIcon className="size-8 text-rose-400" />
      <h3 className="mt-4 font-semibold">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-zinc-400">{message}</p>
      {onRetry && (
        <Button className="mt-6" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ icon, title, message, action }: { icon: ReactNode; title: string; message: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-zinc-800 px-6 py-24 text-center">
      <div className="rounded-full bg-zinc-900 p-4 text-zinc-400">{icon}</div>
      <h3 className="mt-5 text-lg font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-zinc-400">{message}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
