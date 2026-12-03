import {
  CHART_BOX_SHADOW_PRESETS,
  DEFAULT_CHART_BOX_PADDING,
  type ChartBoxShadowPreset,
  type ChartBoxStyle,
} from '../../lib/chartBoxStyle';
import { ColorPickerPopover } from './ColorPickerPopover';
import styles from './Inspector.module.css';

type BoxStyleFieldsProps = {
  boxStyle: ChartBoxStyle;
  onChange: (patch: Partial<ChartBoxStyle>) => void;
};

export function BoxStyleFields({ boxStyle, onChange }: BoxStyleFieldsProps) {
  const backgroundColor = boxStyle.backgroundColor;
  const borderColor = boxStyle.borderColor ?? '#d0d7e2';
  const borderRadius = boxStyle.borderRadius ?? 0;
  const borderWidth = boxStyle.borderWidth ?? 0;
  const padding = boxStyle.padding ?? DEFAULT_CHART_BOX_PADDING;
  const shadow = boxStyle.shadow ?? 'none';

  return (
    <>
      <div className={`${styles.fieldGrid} ${styles.two}`}>
        <div className={styles.field}>
          <span>Background</span>
          <ColorPickerPopover
            allowClear
            allowGradient
            label="Background"
            onChange={(next) => onChange({ backgroundColor: next })}
            placeholder={!backgroundColor || backgroundColor === 'transparent'}
            value={
              backgroundColor && backgroundColor !== 'transparent'
                ? backgroundColor
                : '#ffffff'
            }
          />
        </div>
        <div className={styles.field}>
          <span>Border</span>
          <ColorPickerPopover
            allowGradient={false}
            label="Border"
            onChange={(next) => onChange({ borderColor: next })}
            value={borderColor}
          />
        </div>
      </div>
      <div className={`${styles.fieldGrid} ${styles.two}`}>
        <label className={styles.field}>
          <span>Border Width</span>
          <input
            min="0"
            onChange={(event) =>
              onChange({ borderWidth: Number(event.target.value) })
            }
            type="number"
            value={borderWidth}
          />
        </label>
        <label className={styles.field}>
          <span>Corner Radius</span>
          <input
            min="0"
            onChange={(event) =>
              onChange({ borderRadius: Number(event.target.value) })
            }
            type="number"
            value={borderRadius}
          />
        </label>
      </div>
      <label className={styles.field}>
        <span>Padding</span>
        <input
          min="0"
          onChange={(event) => onChange({ padding: Number(event.target.value) })}
          type="number"
          value={padding}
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
