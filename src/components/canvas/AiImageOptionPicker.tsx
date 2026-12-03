import { ChevronDown } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  computeAnchoredPopoverPosition,
  readViewportSize,
} from '../../lib/anchoredPopover';
import { useOutsideClick } from '../../lib/useOutsideClick';
import styles from './AiImageOptionPicker.module.css';

export type AiImageOption<T extends string> = {
  label: string;
  value: T;
};

type AiImageOptionPickerProps<T extends string> = {
  ariaLabel: string;
  disabled?: boolean;
  onChange: (value: T) => void;
  options: readonly AiImageOption<T>[];
  value: T;
};

const MENU_WIDTH = 180;

/** Shared compact portal dropdown for AI Image controls. Author: Mike */
export function AiImageOptionPicker<T extends string>({
  ariaLabel,
  disabled = false,
  onChange,
  options,
  value,
}: AiImageOptionPickerProps<T>) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useOutsideClick(rootRef, open, () => setOpen(false), menuRef);

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    const update = () => {
      const trigger = triggerRef.current;
      if (!trigger) {
        return;
      }
      const rect = trigger.getBoundingClientRect();
      setPosition(
        computeAnchoredPopoverPosition({
          anchor: rect,
          popover: {
            width: MENU_WIDTH,
            height: Math.min(options.length * 34 + 8, 360),
          },
          viewport: readViewportSize(),
          gap: 4,
          margin: 8,
          minTop: 8,
        }),
      );
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, options.length]);

  const selected = options.find((option) => option.value === value) ?? options[0];
  const menu =
    open && position
      ? createPortal(
          <div
            aria-label={ariaLabel}
            className={styles.menu}
            ref={menuRef}
            role="listbox"
            style={{ left: position.left, top: position.top, width: MENU_WIDTH }}
          >
            {options.map((option) => (
              <button
                aria-selected={option.value === value}
                className={
                  option.value === value
                    ? `${styles.option} ${styles.optionActive}`
                    : styles.option
                }
                key={option.value}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                role="option"
                type="button"
              >
                {option.label}
              </button>
            ))}
          </div>,
          globalThis.document.body,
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
        onClick={() => setOpen((current) => !current)}
        ref={triggerRef}
        type="button"
      >
        <span>{selected?.label ?? value}</span>
        <ChevronDown aria-hidden="true" size={12} />
      </button>
      {menu}
    </div>
  );
}
