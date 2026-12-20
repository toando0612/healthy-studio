import { useCallback, useEffect, useRef, useState } from 'react';
import type { MediaAsset, MediaUploadConfig } from '@healthy-studio/shared';
import { uploadMedia } from '../../lib/api.ts';
import { validateUploadFile } from './upload-rules.ts';

export type UploadStatus = 'queued' | 'uploading' | 'processing' | 'done' | 'error';

export interface UploadItem {
  id: string;
  file: File;
  status: UploadStatus;
  /** 0..1 fraction of bytes sent. */
  progress: number;
  error?: string;
}

const DONE_DISMISS_MS = 2500;

/** Sequential upload queue: one file at a time keeps disk and FFprobe load predictable. */
export function useUploadQueue(onUploaded: (asset: MediaAsset) => void, uploadConfig: MediaUploadConfig | null) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const active = useRef<{ id: string; controller: AbortController } | null>(null);
  const onUploadedRef = useRef(onUploaded);

  useEffect(() => {
    onUploadedRef.current = onUploaded;
  }, [onUploaded]);

  const update = useCallback((id: string, patch: Partial<UploadItem>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }, []);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const enqueue = useCallback(
    (files: File[]) => {
      const added = files.map<UploadItem>((file) => {
        const error = validateUploadFile(file, uploadConfig);
        return error
          ? { id: crypto.randomUUID(), file, status: 'error', progress: 0, error }
          : { id: crypto.randomUUID(), file, status: 'queued', progress: 0 };
      });
      setItems((prev) => [...prev, ...added]);
    },
    [uploadConfig],
  );

  const cancel = useCallback(
    (id: string) => {
      if (active.current?.id === id) active.current.controller.abort();
      else dismiss(id);
    },
    [dismiss],
  );

  const clearFinished = useCallback(() => {
    setItems((prev) => prev.filter((item) => item.status !== 'done' && item.status !== 'error'));
  }, []);

  // Start the next queued upload whenever nothing is in flight.
  useEffect(() => {
    if (active.current) return;
    const next = items.find((item) => item.status === 'queued');
    if (!next) return;

    const controller = new AbortController();
    active.current = { id: next.id, controller };
    update(next.id, { status: 'uploading' });

    uploadMedia(next.file, {
      signal: controller.signal,
      onProgress: (progress) => update(next.id, { progress }),
      onProcessing: () => update(next.id, { status: 'processing', progress: 1 }),
    })
      .then((asset) => {
        update(next.id, { status: 'done' });
        onUploadedRef.current(asset);
        setTimeout(() => dismiss(next.id), DONE_DISMISS_MS);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) dismiss(next.id);
        else update(next.id, { status: 'error', error: err instanceof Error ? err.message : String(err) });
      })
      .finally(() => {
        active.current = null;
        setItems((prev) => [...prev]); // re-run this effect for the next item
      });
  }, [items, update, dismiss]);

  return { items, enqueue, cancel, dismiss, clearFinished };
}
