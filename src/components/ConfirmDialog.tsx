import { useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import styles from './ConfirmDialog.module.css';

/**
 * Generic confirm dialog used for destructive / irreversible actions.
 * Author: Mike
 */

export type ConfirmDialogProps = {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** When true, confirm button uses a danger (red) tone. */
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmDialog({
  title = 'Confirm',
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const messageId = useId();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancel();
      }
    };
    globalThis.document.addEventListener('keydown', handleKeyDown);
    return () => globalThis.document.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  return createPortal(
    <div className={styles.backdrop} onClick={onCancel} role="presentation">
      <section
        aria-describedby={messageId}
        aria-labelledby={titleId}
        aria-modal="true"
        className={styles.modal}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className={styles.header}>
          <h2 id={titleId}>{title}</h2>
        </header>

        <div className={styles.body}>
          <p className={styles.message} id={messageId}>
            {message}
          </p>
        </div>

        <footer className={styles.footer}>
          <button className={styles.cancel} onClick={onCancel} type="button">
            {cancelLabel}
          </button>
          <button
            className={danger ? styles.danger : styles.confirm}
            onClick={onConfirm}
            type="button"
          >
            {confirmLabel}
          </button>
        </footer>
      </section>
    </div>,
    globalThis.document.body,
  );
}
