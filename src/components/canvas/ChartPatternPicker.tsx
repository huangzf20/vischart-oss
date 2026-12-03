/** Author: Mike */

import { useEffect, useLayoutEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ChartPatternPresetId } from '../../lib/canvasModel';
import { CHART_PATTERN_ICONS, CHART_PATTERN_TEXTURES, chartPatternDecal } from '../../lib/chartPatterns';
import {
  computeAnchoredPopoverPosition,
  readViewportSize,
} from '../../lib/anchoredPopover';
import { PatternTileDef } from './PatternTileDef';
import styles from './ChartPatternPicker.module.css';

type ChartPatternPickerProps = {
  color: string;
  /** Explicit pattern ink; charts omit it and derive one from `color`. */
  ink?: string;
  label: string;
  onChange: (pattern: ChartPatternPresetId | null) => void;
  value: ChartPatternPresetId | null;
};

const PANEL_WIDTH = 232;
/** None + 7 textures + 28 icons in a 4-col grid ≈ 9 rows; keep in sync for first open. */
const PANEL_HEIGHT = 540;

function patternInk(color: string, pattern: ChartPatternPresetId): string {
  return chartPatternDecal(pattern, color)?.color ?? 'rgba(15, 23, 42, 0.35)';
}

function PatternTile({
  color,
  ink,
  pattern,
}: {
  color: string;
  ink?: string;
  pattern: ChartPatternPresetId | null;
}) {
  const rawId = useId();
  const patternId = `chart-pattern-${rawId.replace(/:/g, '')}`;
  const gradientFill = color.includes('gradient(');
  const baseStyle = gradientFill
    ? { backgroundImage: color }
    : { backgroundColor: color };

  if (!pattern) {
    return <span className={`${styles.tile} ${styles.noneTile}`} style={baseStyle} />;
  }

  return (
    <span className={styles.tile} style={baseStyle}>
      <svg aria-hidden className={styles.tileSvg} preserveAspectRatio="none">
        <defs>
          <PatternTileDef id={patternId} ink={ink ?? patternInk(color, pattern)} pattern={pattern} />
        </defs>
        <rect fill={`url(#${patternId})`} height="100%" width="100%" />
      </svg>
    </span>
  );
}

export function ChartPatternPicker({
  color,
  ink,
  label,
  onChange,
  value,
}: ChartPatternPickerProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) {
      return;
    }
    const updatePosition = () => {
      if (!triggerRef.current) {
        return;
      }
      setPosition(
        computeAnchoredPopoverPosition({
          align: 'end',
          anchor: triggerRef.current.getBoundingClientRect(),
          popover: {
            width: panelRef.current?.offsetWidth || PANEL_WIDTH,
            height: panelRef.current?.offsetHeight || PANEL_HEIGHT,
          },
          viewport: readViewportSize(),
        }),
      );
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('scroll', updatePosition);
    globalThis.document.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('scroll', updatePosition);
      globalThis.document.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!triggerRef.current?.contains(target) && !panelRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    globalThis.document.addEventListener('mousedown', handlePointerDown);
    globalThis.document.addEventListener('keydown', handleKeyDown);
    return () => {
      globalThis.document.removeEventListener('mousedown', handlePointerDown);
      globalThis.document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const select = (pattern: ChartPatternPresetId | null) => {
    onChange(pattern);
    setOpen(false);
  };

  const renderOption = (option: { id: ChartPatternPresetId | null; label: string }) => (
    <button
      aria-label={option.label}
      aria-selected={value === option.id}
      className={`${styles.option} ${value === option.id ? styles.optionActive : ''}`}
      key={option.id ?? 'none'}
      onClick={() => select(option.id)}
      role="option"
      title={option.label}
      type="button"
    >
      <PatternTile color={color} ink={ink} pattern={option.id} />
    </button>
  );

  const panel =
    open && typeof globalThis.document !== 'undefined'
      ? createPortal(
          <div
            className={styles.panel}
            ref={panelRef}
            role="listbox"
            style={{ left: position.left, top: position.top }}
          >
            <p className={styles.title}>Pattern</p>
            <div className={styles.grid}>
              {[
                { id: null, label: 'None' },
                ...CHART_PATTERN_TEXTURES.map(({ id, label }) => ({ id, label })),
                ...CHART_PATTERN_ICONS.map(({ id, label }) => ({ id, label })),
              ].map(renderOption)}
            </div>
          </div>,
          globalThis.document.body,
        )
      : null;

  return (
    <>
      <button
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={label}
        className={`${styles.trigger} ${open ? styles.triggerOpen : ''}`}
        onClick={() => setOpen((current) => !current)}
        ref={triggerRef}
        title={label}
        type="button"
      >
        <PatternTile color={color} ink={ink} pattern={value} />
      </button>
      {panel}
    </>
  );
}
