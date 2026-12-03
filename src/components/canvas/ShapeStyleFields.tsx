import {
  SHAPE_STROKE_STYLE_OPTIONS,
  type ShapeStrokeStyle,
} from '../../lib/canvasShapes';
import {
  CHART_BOX_SHADOW_PRESETS,
  type ChartBoxShadowPreset,
} from '../../lib/chartBoxStyle';
import { ColorPickerPopover } from './ColorPickerPopover';
import styles from './Inspector.module.css';

type ShapeStyleFieldsProps = {
  disableFill?: boolean;
  fill?: string;
  onChange: (patch: {
    fill?: string;
    opacity?: number;
    radius?: number;
    shadow?: ChartBoxShadowPreset;
    stroke?: string;
    strokeStyle?: ShapeStrokeStyle;
    strokeWidth?: number;
  }) => void;
  opacity?: number;
  radius?: number;
  shadow?: ChartBoxShadowPreset;
  showCornerRadius?: boolean;
  stroke?: string;
  strokeStyle?: ShapeStrokeStyle;
  strokeWidth?: number;
};

export function ShapeStyleFields({
  disableFill = false,
  fill,
  onChange,
  opacity = 1,
  radius = 0,
  shadow = 'none',
  showCornerRadius = false,
  stroke = '#4285f4',
  strokeStyle = 'solid',
  strokeWidth = 0,
}: ShapeStyleFieldsProps) {
  return (
    <>
      <div className={`${styles.fieldGrid} ${styles.two}`}>
        <div className={styles.field}>
          <span>Fill</span>
          <ColorPickerPopover
            allowClear
            allowGradient
            disabled={disableFill}
            label="Fill"
            onChange={(nextFill) => onChange({ fill: nextFill })}
            placeholder={!fill || fill === 'transparent'}
            value={fill && fill !== 'transparent' ? fill : '#ffffff'}
          />
        </div>
        <div className={styles.field}>
          <span>Border</span>
          <ColorPickerPopover
            allowGradient={false}
            label="Border"
            onChange={(nextStroke) => onChange({ stroke: nextStroke })}
            value={stroke}
          />
        </div>
      </div>
      <div className={`${styles.fieldGrid} ${styles.two}`}>
        <label className={styles.field}>
          <span>Border Width</span>
          <input
            min="0"
            onChange={(event) => onChange({ strokeWidth: Number(event.target.value) })}
            type="number"
            value={strokeWidth}
          />
        </label>
        <label className={styles.field}>
          <span>Border Style</span>
          <select
            onChange={(event) =>
              onChange({ strokeStyle: event.target.value as ShapeStrokeStyle })
            }
            value={strokeStyle}
          >
            {SHAPE_STROKE_STYLE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {showCornerRadius ? (
        <label className={styles.field}>
          <span>Corner Radius</span>
          <input
            max="50"
            min="0"
            onChange={(event) => onChange({ radius: Number(event.target.value) })}
            step="1"
            type="range"
            value={radius}
          />
        </label>
      ) : null}
      <label className={styles.field}>
        <span>Opacity</span>
        <input
          max="1"
          min="0"
          onChange={(event) => onChange({ opacity: Number(event.target.value) })}
          step="0.05"
          type="range"
          value={opacity}
        />
      </label>
      <label className={styles.field}>
        <span>Shadow</span>
        <select
          onChange={(event) =>
            onChange({ shadow: event.target.value as ChartBoxShadowPreset })
          }
          value={shadow}
        >
          {CHART_BOX_SHADOW_PRESETS.map((preset) => (
            <option key={preset.value} value={preset.value}>
              {preset.label}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
