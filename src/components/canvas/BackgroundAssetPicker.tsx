import { X } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { UnsplashAssetSearch } from './UnsplashAssetSearch';
import styles from './BackgroundAssetPicker.module.css';

type BackgroundAssetPickerProps = {
  onClose: () => void;
  onSelectImage: (payload: {
    alt: string;
    src: string;
    width?: number;
    height?: number;
    fit?: 'contain' | 'cover';
  }) => void;
};

export function BackgroundAssetPicker({ onClose, onSelectImage }: BackgroundAssetPickerProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    globalThis.document.addEventListener('keydown', handleKeyDown);
    return () => globalThis.document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return createPortal(
    <div
      className={styles.backdrop}
      onClick={onClose}
      onKeyDown={(event) => event.key === 'Enter' && onClose()}
      role="presentation"
    >
      <section
        aria-label="Choose background image"
        aria-modal="true"
        className={styles.dialog}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className={styles.header}>
          <div>
            <p>Images</p>
            <strong>Choose background image</strong>
          </div>
          <button aria-label="Close" className={styles.closeButton} onClick={onClose} type="button">
            <X size={18} />
          </button>
        </header>
        <div className={styles.body}>
          <UnsplashAssetSearch
            initialQuery="gradient"
            layout="wide"
            onInsertImage={(payload) => {
              onSelectImage(payload);
              onClose();
            }}
          />
        </div>
      </section>
    </div>,
    globalThis.document.body,
  );
}
