import { ChevronDown } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AI_IMAGE_ASPECT_RATIOS } from '../../lib/aiImageOptions';
import { useOutsideClick } from '../../lib/useOutsideClick';
import styles from './AiImageRatioPicker.module.css';

const TRIGGER_THUMB_MAX = 12;
const MENU_THUMB_MAX = 18;
const MENU_WIDTH = 200;

export type AiImageRatioValue = { kind: 'ratio'; aspectRatio: string };

export function ratioValueFromAspect(aspectRatio: string): AiImageRatioValue {
  return { kind: 'ratio', aspectRatio };
}

export function aspectRatioFromValue(value: AiImageRatioValue): string {
  return value.aspectRatio;
}

type AiImageRatioPickerProps = {
  ariaLabel?: string;
  disabled?: boolean;
  /** Narrow the list when the model publishes a smaller aspect table. */
  ratios?: readonly string[];
  value: AiImageRatioValue;
  onChange: (value: AiImageRatioValue) => void;
};

function parseRatioParts(ratio: string): { width: number; height: number } {
  const [wRaw, hRaw] = ratio.split(':');
  const width = Number(wRaw);
  const height = Number(hRaw);
  return {
    width: Number.isFinite(width) && width > 0 ? width : 1,
    height: Number.isFinite(height) && height > 0 ? height : 1,
  };
}

function aspectThumbSize(width: number, height: number, max = MENU_THUMB_MAX) {
  const ratio = width / Math.max(height, 1);
  if (ratio >= 1) {
    return {
      width: max,
      height: Math.max(6, Math.round(max / ratio)),
    };
  }
  return {
    width: Math.max(6, Math.round(max * ratio)),
    height: max,
  };
}

/**
 * Compact ratio picker with aspect-ratio legends (like artboard size).
 * Pixel output size follows Quality (1K/2K/4K) for models that support it.
 * Author: Mike
 */
export function AiImageRatioPicker({
  ariaLabel = 'Aspect ratio',
  disabled = false,
  ratios = AI_IMAGE_ASPECT_RATIOS,
  value,
  onChange,
}: AiImageRatioPickerProps) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ left: number; top: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useOutsideClick(rootRef, open, () => setOpen(false), menuRef);

  useLayoutEffect(() => {
    if (!open) {
      setMenuPos(null);
      return;
    }
    const update = () => {
      const trigger = triggerRef.current;
      if (!trigger) {
        return;
      }
      const rect = trigger.getBoundingClientRect();
      const left = Math.min(
        Math.max(8, rect.left + rect.width / 2 - MENU_WIDTH / 2),
        window.innerWidth - MENU_WIDTH - 8,
      );
      setMenuPos({
        left,
        top: rect.bottom + 4,
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open]);

  const thumbParts = parseRatioParts(value.aspectRatio);
  const thumb = aspectThumbSize(thumbParts.width, thumbParts.height, TRIGGER_THUMB_MAX);

  const menu =
    open && menuPos
      ? createPortal(
          <div
            className={styles.menu}
            ref={menuRef}
            role="listbox"
            style={{ left: menuPos.left, top: menuPos.top, width: MENU_WIDTH }}
          >
            {ratios.map((ratio) => {
              const parts = parseRatioParts(ratio);
              const optionThumb = aspectThumbSize(parts.width, parts.height);
              const selected = value.aspectRatio === ratio;
              return (
                <button
                  aria-selected={selected}
                  className={selected ? `${styles.option} ${styles.optionActive}` : styles.option}
                  key={ratio}
                  role="option"
                  type="button"
                  onClick={() => {
                    onChange({ kind: 'ratio', aspectRatio: ratio });
                    setOpen(false);
                  }}
                >
                  <span
                    aria-hidden="true"
                    className={styles.optionThumb}
                    style={{ width: optionThumb.width, height: optionThumb.height }}
                  />
                  <span className={styles.optionLabel}>{ratio}</span>
                </button>
              );
            })}
          </div>,
          document.body,
        )
      : null;

  return (
    <div className={styles.root} ref={rootRef}>
      <button
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        className={styles.trigger}
        disabled={disabled}
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
      >
        <span className={styles.triggerMain}>
          <span
            aria-hidden="true"
            className={styles.thumb}
            style={{ width: thumb.width, height: thumb.height }}
          />
          <span className={styles.triggerLabel}>{value.aspectRatio}</span>
        </span>
        <ChevronDown aria-hidden="true" className={styles.chevron} size={12} strokeWidth={2} />
      </button>
      {menu}
    </div>
  );
}
