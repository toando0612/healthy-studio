import { useRef, useState, type DragEvent } from 'react';
import type { MediaAsset } from '@healthy-studio/shared';
import { Button } from '../../components/Button.tsx';
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx';
import { PlusIcon, UploadIcon } from '../../components/icons.tsx';
import { EmptyState, ErrorState } from '../../components/StateViews.tsx';
import { DropOverlay } from './DropOverlay.tsx';
import { MediaCard, MediaCardSkeleton } from './MediaCard.tsx';
import { MediaGrid } from './MediaGrid.tsx';
import { MediaPreviewDialog } from './MediaPreviewDialog.tsx';
import { describeUploadRules, fileInputAccept } from './upload-rules.ts';
import { UploadQueue } from './UploadQueue.tsx';
import { useMediaLibrary } from './useMediaLibrary.ts';
import { useUploadConfig } from './useUploadConfig.ts';
import { useUploadQueue } from './useUploadQueue.ts';

const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes('Files');

export function MediaLibrary() {
  const { state, reload, add, remove } = useMediaLibrary();
  const uploadConfig = useUploadConfig();
  const uploads = useUploadQueue(add, uploadConfig);
  const uploadRules = describeUploadRules(uploadConfig);
  const inputRef = useRef<HTMLInputElement>(null);

  const [previewing, setPreviewing] = useState<MediaAsset | null>(null);
  const [pendingDelete, setPendingDelete] = useState<MediaAsset | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);

  const openPicker = () => inputRef.current?.click();

  const askDelete = (asset: MediaAsset) => {
    setDeleteError(null);
    setPendingDelete(asset);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await remove(pendingDelete.id);
      if (previewing?.id === pendingDelete.id) setPreviewing(null);
      setPendingDelete(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  };

  const dropHandlers = {
    onDragEnter: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth.current++;
      setDragging(true);
    },
    onDragOver: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    },
    onDragLeave: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setDragging(false);
    },
    onDrop: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      uploads.enqueue([...e.dataTransfer.files]);
    },
  };

  const count = state.status === 'ready' ? state.items.length : null;

  return (
    <div className="relative flex h-full flex-col" {...dropHandlers}>
      <header className="flex items-center justify-between border-b border-zinc-800/80 px-8 py-5">
        <div className="flex items-baseline gap-3">
          <h1 className="text-xl font-semibold tracking-tight">Media Library</h1>
          {count !== null && (
            <span className="text-sm text-zinc-500">
              {count} {count === 1 ? 'video' : 'videos'}
            </span>
          )}
        </div>
        <Button variant="primary" onClick={openPicker}>
          <PlusIcon className="size-4" />
          Import
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept={fileInputAccept(uploadConfig)}
          multiple
          hidden
          onChange={(e) => {
            uploads.enqueue([...(e.target.files ?? [])]);
            e.target.value = ''; // allow re-selecting the same file
          }}
        />
      </header>

      <div className="flex-1 overflow-y-auto px-8 py-6">
        <UploadQueue
          items={uploads.items}
          onCancel={uploads.cancel}
          onDismiss={uploads.dismiss}
          onClearFinished={uploads.clearFinished}
        />

        {state.status === 'loading' && (
          <MediaGrid>
            {Array.from({ length: 8 }, (_, i) => (
              <MediaCardSkeleton key={i} />
            ))}
          </MediaGrid>
        )}

        {state.status === 'error' && (
          <ErrorState title="Couldn’t load your media" message={state.message} onRetry={() => void reload()} />
        )}

        {state.status === 'ready' && state.items.length === 0 && (
          <EmptyState
            icon={<UploadIcon className="size-7" />}
            title="Import your first video"
            message={`Drag and drop videos here, or pick them from your Mac (${uploadRules}). iPhone HEVC and vertical videos are supported.`}
            action={
              <Button variant="primary" onClick={openPicker}>
                <PlusIcon className="size-4" />
                Choose videos
              </Button>
            }
          />
        )}

        {state.status === 'ready' && state.items.length > 0 && (
          <MediaGrid>
            {state.items.map((asset) => (
              <MediaCard key={asset.id} asset={asset} onOpen={setPreviewing} onDelete={askDelete} />
            ))}
          </MediaGrid>
        )}
      </div>

      <DropOverlay visible={dragging} hint={uploadRules} />

      <MediaPreviewDialog asset={previewing} onClose={() => setPreviewing(null)} onDelete={askDelete} />
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this video?"
        description={`“${pendingDelete?.originalName ?? ''}” and its metadata will be permanently removed from Healthy Studio storage.`}
        confirmLabel="Delete"
        busy={deleting}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
