import type { CanvasElement, CanvasFrame } from '../../lib/canvasModel';
import {
  formatPhysicalValue,
  physicalToPx,
  type CanvasDisplaySettings,
} from '../../lib/displayUnits';
import styles from './Inspector.module.css';

type FrameInspectorProps = {
  displaySettings: CanvasDisplaySettings;
  element: CanvasElement;
  layer: number;
  maxLayer: number;
  onChange: (field: keyof CanvasFrame, value: string) => void;
  onLayerChange: (layer: number) => void;
};

const SIZE_FIELDS = ['width', 'height'] as const;

export function FrameInspector({
  displaySettings,
  element,
  layer,
  maxLayer,
  onChange,
  onLayerChange,
}: FrameInspectorProps) {
  const { displayUnit, dpi } = displaySettings;

  const handleSizeChange = (field: 'width' | 'height', value: string) => {
    const nextValue = Number(value);
    if (Number.isNaN(nextValue)) {
      return;
    }
    const px = physicalToPx(nextValue, displayUnit, dpi);
    onChange(field, String(px));
  };

  return (
    <div className={styles.section}>
      <p>Size & Position</p>
      <div className={`${styles.fieldGrid} ${styles.two}`}>
        <label className={styles.field}>
          <span>rotation</span>
          <input
            onChange={(event) => onChange('rotation', event.target.value)}
            type="number"
            value={element.rotation}
          />
        </label>
        <label className={styles.field}>
          <span>Layer</span>
          <input
            max={maxLayer}
            min={1}
            onChange={(event) => {
              const nextLayer = Number(event.target.value);
              if (!Number.isNaN(nextLayer)) {
                onLayerChange(nextLayer);
              }
            }}
            type="number"
            value={layer}
          />
        </label>
        {(['x', 'y'] as const).map((field) => (
          <label className={styles.field} key={field}>
            <span>{field}</span>
            <input
              onChange={(event) => onChange(field, event.target.value)}
              type="number"
              value={element[field]}
            />
          </label>
        ))}
        {SIZE_FIELDS.map((field) => (
          <label className={styles.field} key={field}>
            <span>
              {field} ({displayUnit})
            </span>
            <input
              onChange={(event) => handleSizeChange(field, event.target.value)}
              step={displayUnit === 'px' ? 1 : 0.01}
              type="number"
              value={formatPhysicalValue(element[field], displayUnit, dpi)}
            />
          </label>
        ))}
      </div>
    </div>
  );
}
