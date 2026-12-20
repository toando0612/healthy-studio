import { UploadIcon } from '../../components/icons.tsx';

export function DropOverlay({ visible, hint }: { visible: boolean; hint: string }) {
  if (!visible) return null;
  return (
    <div className="pointer-events-none absolute inset-3 z-20 grid place-items-center rounded-2xl border-2 border-dashed border-emerald-400 bg-zinc-950/85 backdrop-blur-sm">
      <div className="text-center">
        <UploadIcon className="mx-auto size-10 text-emerald-400" />
        <p className="mt-3 text-lg font-semibold">Drop videos to import</p>
        <p className="mt-1 text-sm text-zinc-400">{hint}</p>
      </div>
    </div>
  );
}
