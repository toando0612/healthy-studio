import { useCallback, useEffect, useState } from 'react';
import type { MediaAsset } from '@healthy-studio/shared';
import { deleteMedia, listMedia } from '../../lib/api.ts';

export type LibraryState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: MediaAsset[] };

export function useMediaLibrary() {
  const [state, setState] = useState<LibraryState>({ status: 'loading' });

  const reload = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      setState({ status: 'ready', items: await listMedia() });
    } catch (err) {
      setState({ status: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const add = useCallback((asset: MediaAsset) => {
    setState((s) => (s.status === 'ready' ? { status: 'ready', items: [asset, ...s.items] } : s));
  }, []);

  const remove = useCallback(async (id: string) => {
    await deleteMedia(id);
    setState((s) => (s.status === 'ready' ? { status: 'ready', items: s.items.filter((a) => a.id !== id) } : s));
  }, []);

  return { state, reload, add, remove };
}
