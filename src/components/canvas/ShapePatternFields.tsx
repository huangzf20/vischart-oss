/** Author: Mike */

import type { CanvasElementPatch, ShapeElement } from '../../lib/canvasModel';
import {
  CHART_PATTERN_SCALE_DEFAULT,
  CHART_PATTERN_SCALE_MAX,
  CHART_PATTERN_SCALE_MIN,
  resolveChartPatternScale,
} from '../../lib/chartPatterns';
import { SHAPE_PATTERN_COLOR_DEFAULT } from '../../lib/shapePattern';
import { ChartPatternPicker } from './ChartPatternPicker';
import { ColorPickerPopover } from './ColorPickerPopover';
import styles from './Inspector.module.css';

type ShapePatternFieldsProps = {
  element: ShapeElement;
  onChange: (patch: CanvasElementPatch) => void;
};

export function ShapePatternFields({ element, onChange }: ShapePatternFieldsProps) {
  const pattern = element.fillPattern ?? null;
  const ink = element.fillPatternColor ?? SHAPE_PATTERN_COLOR_DEFAULT;
  const scale = resolveChartPatternScale(element.fillPatternScale);

  return (
    <>
      <div className={`${styles.fieldGrid} ${styles.two}`}>
        <div className={styles.field}>
          <span>Pattern</span>
          {/* Picking a pattern drops the fill image: the two paint the same area. */}
          <ChartPatternPicker
            color={element.fill ?? 'transparent'}
            ink={ink}
            label="Shape pattern"
            onChange={(next) =>
              onChange(
                next
                  ? { fillImage: undefined, fillPattern: next }
                  : { fillPattern: null, fillPatternColor: undefined, fillPatternScale: undefined },
              )
            }
            value={pattern}
          />
        </div>
        <div className={styles.field}>
          <span>Pattern color</span>
          <ColorPickerPopover
            label="Shape pattern color"
            onChange={(color) => onChange({ fillPatternColor: color })}
            value={ink}
          />
        </div>
      </div>
      {pattern ? (
        <label className={styles.patternScaleField}>
          <span>Pattern size</span>
          <input
            max={CHART_PATTERN_SCALE_MAX}
            min={CHART_PATTERN_SCALE_MIN}
            onChange={(event) => {
              const next = Number(event.target.value);
              onChange({
                fillPatternScale:
                  next === CHART_PATTERN_SCALE_DEFAULT ? undefined : next,
              });
            }}
            step={0.1}
            type="range"
            value={scale}
          />
        </label>
      ) : null}
    </>
  );
}
