/** Author: Mike */

import { useState } from 'react';
import type { CanvasElementPatch, ChartElement } from '../../lib/canvasModel';
import { collectChartColorSlots, setChartColorSlot } from '../../lib/chartColors';
import {
  CHART_PATTERN_SCALE_DEFAULT,
  CHART_PATTERN_SCALE_MAX,
  CHART_PATTERN_SCALE_MIN,
  chartPatternForColorSlot,
  resolveChartPatternScale,
  setChartPatternSlot,
  supportsChartPatternSlot,
} from '../../lib/chartPatterns';
import { resolveChartSettings } from '../../lib/chartSettings';
import { ColorPickerPopover } from './ColorPickerPopover';
import { ChartPatternPicker } from './ChartPatternPicker';
import styles from './Inspector.module.css';

type ChartColorFieldsProps = {
  element: ChartElement;
  onChange: (patch: CanvasElementPatch) => void;
};

const COLLAPSED_SLOT_COUNT = 12;

/**
 * One swatch per paintable slot (a series, or a category on row-cycled kinds),
 * so two slots that share a color stay independently editable. Fixed-role
 * kinds (diverging left/right) write chartSettings; node-based kinds fall
 * back to value-based swatches; area maps / heatmaps show visualMap scale
 * low/high instead of palette.
 */
export function ChartColorFields({ element, onChange }: ChartColorFieldsProps) {
  const [expanded, setExpanded] = useState(false);
  const slots = collectChartColorSlots(element);

  if (slots.length === 0) {
    return null;
  }

  const collapsible = slots.length > COLLAPSED_SLOT_COUNT;
  const collapsed = collapsible && !expanded;
  const visibleSlots = collapsed ? slots.slice(0, COLLAPSED_SLOT_COUNT) : slots;
  const hasPatternSlots = slots.some((slot) => supportsChartPatternSlot(element, slot));
  const chartSettings = resolveChartSettings(element);
  const patternScale = resolveChartPatternScale(chartSettings.patternScale);

  return (
    <div className={styles.field} style={{ marginTop: 12 }}>
      <span>Colors</span>
      <div className={styles.paletteRow}>
        {visibleSlots.map((slot, index) => (
          // Keyed by position, not by color value: switching color→gradient (or
          // any edit) fires `onChange` immediately, and keying by value would
          // remount the popover mid-edit — dropping its open state and making
          // the panel appear to close itself when the Gradient tab is clicked.
          <ColorPickerPopover
            compact
            key={index}
            label={slot.label}
            onChange={(next) => onChange(setChartColorSlot(element, slot, next))}
            value={slot.color}
          />
        ))}
      </div>
      {hasPatternSlots ? (
        <>
          <span>Patterns</span>
          <div className={styles.patternRow}>
            {visibleSlots.map((slot, index) =>
              supportsChartPatternSlot(element, slot) ? (
                <ChartPatternPicker
                  color={slot.color}
                  key={index}
                  label={slot.label.replace('color', 'pattern')}
                  onChange={(next) => onChange(setChartPatternSlot(element, slot, next))}
                  value={chartPatternForColorSlot(element, slot)}
                />
              ) : (
                <span aria-hidden className={styles.patternPlaceholder} key={index} />
              ),
            )}
          </div>
          <label className={styles.patternScaleField}>
            <span>Pattern size</span>
            <input
              max={CHART_PATTERN_SCALE_MAX}
              min={CHART_PATTERN_SCALE_MIN}
              onChange={(event) => {
                const next = Number(event.target.value);
                onChange({
                  chartSettings: {
                    ...chartSettings,
                    patternScale:
                      next === CHART_PATTERN_SCALE_DEFAULT ? undefined : next,
                  },
                });
              }}
              step={0.1}
              type="range"
              value={patternScale}
            />
          </label>
        </>
      ) : null}
      {collapsible ? (
        <button
          className={styles.linkAction}
          onClick={() => setExpanded((prev) => !prev)}
          type="button"
        >
          {collapsed ? `Show all (${slots.length})` : 'Show less'}
        </button>
      ) : null}
    </div>
  );
}
