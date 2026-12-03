import { Download, ImagePlus, Pencil, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { downloadUrl, filenameFromMediaType } from '../../lib/downloadUrl';
import { splitIntoMasonryColumns } from '../../lib/masonryColumns';
import {
  softDeleteUserAsset,
  type UserAssetRecord,
} from '../../lib/userAssetStore';
import { ConfirmDialog } from '../ConfirmDialog';
import styles from './UserAssetGrid.module.css';

export type UserAssetAction = 'edit' | 'reference';

export type UserAssetGridProps = {
  assets: UserAssetRecord[];
  emptyLabel: string;
  loading?: boolean;
  error?: string | null;
  footer?: ReactNode;
  columns?: number;
  onAssetAction?: (action: UserAssetAction, asset: UserAssetRecord) => void;
  onDeleted?: (asset: UserAssetRecord) => void;
  onDeleteError?: (message: string) => void;
  onSelect: (asset: UserAssetRecord) => void;
};

function assetLabel(asset: UserAssetRecord): string {
  const prompt = asset.prompt?.trim();
  if (prompt) {
    return prompt;
  }

  return asset.source === 'ai' ? 'AI image' : 'Uploaded image';
}

export function userAssetInsertAlt(asset: UserAssetRecord): string {
  return assetLabel(asset);
}

function assetDownloadFilename(asset: UserAssetRecord): string {
  const prefix = asset.source === 'ai' ? 'ai-image' : 'upload';
  return filenameFromMediaType(prefix, asset.id, asset.mediaType);
}

async function handleDownloadAsset(asset: UserAssetRecord) {
  if (!asset.displayUrl) {
    return;
  }
  try {
    await downloadUrl(asset.displayUrl, assetDownloadFilename(asset));
  } catch (error) {
    console.error('[UserAssetGrid] Failed to download image', error);
  }
}

export function UserAssetGrid({
  assets,
  emptyLabel,
  error = null,
  footer = null,
  columns = 2,
  loading = false,
  onAssetAction,
  onDeleted,
  onDeleteError,
  onSelect,
}: UserAssetGridProps) {
  const [pendingDelete, setPendingDelete] = useState<UserAssetRecord | null>(null);

  const confirmDelete = async () => {
    const asset = pendingDelete;
    if (!asset) {
      return;
    }
    setPendingDelete(null);
    try {
      await softDeleteUserAsset(asset.id);
      onDeleted?.(asset);
    } catch (deleteError) {
      const message =
        deleteError instanceof Error ? deleteError.message : 'Failed to delete image.';
      console.error('[UserAssetGrid] Failed to delete image', deleteError);
      onDeleteError?.(message);
    }
  };

  if (loading) {
    return <p className={styles.status}>Loading…</p>;
  }

  if (error) {
    return <p className={`${styles.status} ${styles.statusError}`}>{error}</p>;
  }

  if (assets.length === 0) {
    return <p className={styles.status}>{emptyLabel}</p>;
  }

  const columnBuckets = splitIntoMasonryColumns(assets, columns);

  return (
    <div className={styles.gridWrap}>
      {pendingDelete ? (
        <ConfirmDialog
          cancelLabel="Cancel"
          confirmLabel="Delete"
          danger
          message="Delete this image?"
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => void confirmDelete()}
          title="Delete image"
        />
      ) : null}

      <div
        className={styles.grid}
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {columnBuckets.map((column, columnIndex) => (
          <div className={styles.column} key={`asset-col-${columnIndex}`}>
            {column.map((asset) => (
              <div className={styles.card} key={asset.id}>
                <button
                  aria-label={assetLabel(asset)}
                  className={styles.cardMain}
                  onClick={() => onSelect(asset)}
                  type="button"
                >
                  {asset.displayUrl ? (
                    <img
                      alt=""
                      className={styles.preview}
                      draggable={false}
                      loading="lazy"
                      src={asset.displayUrl}
                    />
                  ) : (
                    <span aria-hidden="true" className={styles.previewFallback} />
                  )}
                </button>
                {asset.displayUrl ? (
                  <span className={styles.cardToolbar}>
                    <button
                      aria-label="Download image"
                      onClick={(event) => {
                        event.stopPropagation();
                        void handleDownloadAsset(asset);
                      }}
                      title="Download"
                      type="button"
                    >
                      <Download size={13} />
                    </button>
                    <button
                      aria-label="Delete image"
                      onClick={(event) => {
                        event.stopPropagation();
                        setPendingDelete(asset);
                      }}
                      title="Delete"
                      type="button"
                    >
                      <Trash2 size={13} />
                    </button>
                  </span>
                ) : null}
                {onAssetAction && asset.displayUrl ? (
                  <span className={styles.cardActions}>
                    <button
                      aria-label="Use as AI reference"
                      onClick={(event) => {
                        event.stopPropagation();
                        onAssetAction('reference', asset);
                      }}
                      title="Use as AI reference"
                      type="button"
                    >
                      <ImagePlus size={13} />
                    </button>
                    <button
                      aria-label="Edit in AI Image"
                      onClick={(event) => {
                        event.stopPropagation();
                        onAssetAction('edit', asset);
                      }}
                      title="Edit in AI Image"
                      type="button"
                    >
                      <Pencil size={13} />
                    </button>
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        ))}
      </div>
      {footer}
    </div>
  );
}
