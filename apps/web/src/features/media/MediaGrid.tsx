import type { ReactNode } from 'react';

export function MediaGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-x-5 gap-y-7">{children}</div>;
}
