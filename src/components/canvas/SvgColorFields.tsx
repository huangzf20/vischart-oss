/** Author: Mike */

import { RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CanvasElementPatch, ImageElement } from '../../lib/canvasModel';
import {
  CURRENT_COLOR_KEY,
  displayColorForIconSlot,
  extractCanvasIconColors,
  resolveCanvasIconColorMap,
} from '../../lib/canvasIconSvg';
import { fetchSvgText, hasSvgColorOverrides } from '../../lib/canvasSvgImage';
import { ColorPickerPopover } from './ColorPickerPopover';
import styles from './Inspector.module.css';

type SvgColorFieldsProps = {
  /** What to call a color slot in the picker label. */
  colorLabel?: string;
  element: ImageElement;
  /** True to offer a reset back to the artwork's own colors. */
  resettable?: boolean;
  /** Fetchable URL for the artwork; defaults to the element src. */
  src?: string;
  onChange: (patch: CanvasElementPatch) => void;
};

/** 3 rows of compact swatches in the 280px inspector (28px + 8px gap). */
const COLLAPSED_SLOT_COUNT = 18;

/**
 * Per-color pickers for SVG artwork — library icons and SVG images alike.
 * Edits live in the element's `colorMap` and are applied while painting, so
 * nothing is re-uploaded or saved as a new image.
 */
export function SvgColorFields({
  colorLabel = 'Icon color',
  element,
  resettable = false,
  src,
  onChange,
}: SvgColorFieldsProps) {
  const [colors, setColors] = useState<string[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(true);
  const fetchSrc = src ?? element.src;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setColors([]);
    setExpanded(false);

    void fetchSvgText(fetchSrc)
      .then((svgText) => {
        if (!cancelled) {
          setColors(svgText ? extractCanvasIconColors(svgText) : []);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [fetchSrc]);

  if (loading) {
    return (
      <div className={styles.field}>
        <span>Colors</span>
        <small>Loading…</small>
      </div>
    );
  }

  if (colors.length === 0) {
    return null;
  }

  const collapsible = colors.length > COLLAPSED_SLOT_COUNT;
  const collapsed = collapsible && !expanded;
  const visibleColors = collapsed ? colors.slice(0, COLLAPSED_SLOT_COUNT) : colors;

  return (
    <div className={styles.field}>
      <span>Colors</span>
      <div className={styles.paletteRow}>
        {visibleColors.map((original) => (
          <ColorPickerPopover
            allowGradient={false}
            compact
            key={original}
            label={
              original === CURRENT_COLOR_KEY
                ? `${colorLabel} (currentColor)`
                : `${colorLabel} ${original}`
            }
            onChange={(next) => {
              const colorMap = {
                ...resolveCanvasIconColorMap(element),
                [original]: next,
              };
              onChange({
                colorMap,
                ...(original === CURRENT_COLOR_KEY ? { color: next } : {}),
              });
            }}
            value={displayColorForIconSlot(original, element)}
          />
        ))}
      </div>
      {collapsible ? (
        <button
          className={styles.linkAction}
          onClick={() => setExpanded((prev) => !prev)}
          type="button"
        >
          {collapsed ? `Show all (${colors.length})` : 'Show less'}
        </button>
      ) : null}
      {resettable && hasSvgColorOverrides(resolveCanvasIconColorMap(element)) ? (
        <button
          className={styles.linkAction}
          onClick={() => onChange({ color: undefined, colorMap: undefined })}
          type="button"
        >
          <RotateCcw aria-hidden size={12} strokeWidth={2.2} />
          Reset colors
        </button>
      ) : null}
    </div>
  );
}
