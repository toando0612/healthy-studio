import { FilmIcon } from './icons.tsx';
import { SystemStatus } from './SystemStatus.tsx';

export function Sidebar() {
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-zinc-800/80 bg-zinc-950 px-4 py-5">
      <div className="flex items-center gap-2.5 px-2">
        <div className="grid size-8 place-items-center rounded-lg bg-emerald-500 font-bold text-zinc-950">H</div>
        <span className="font-semibold tracking-tight">Healthy Studio</span>
      </div>

      <nav className="mt-8">
        <a
          href="#"
          aria-current="page"
          className="flex items-center gap-3 rounded-lg bg-zinc-800/70 px-3 py-2 text-sm font-medium text-zinc-100"
        >
          <FilmIcon className="size-4 text-emerald-400" />
          Media Library
        </a>
      </nav>

      <div className="mt-auto border-t border-zinc-800/80 pt-4">
        <SystemStatus />
      </div>
    </aside>
  );
}
