import { Crop, RotateCcw } from 'lucide-react';
import type { CanvasElementPatch, ImageElement } from '../../lib/canvasModel';
import { CHART_BOX_SHADOW_PRESETS, type ChartBoxShadowPreset } from '../../lib/chartBoxStyle';
import {
  isFullImageCrop,
  resolveImageBorder,
} from '../../lib/imageStyle';
import { ColorPickerPopover } from './ColorPickerPopover';
import { ImageAdjustFields } from './ImageAdjustFields';
import styles from './Inspector.module.css';

type ImageStyleFieldsProps = {
  cropDisabled?: boolean;
  element: ImageElement;
  isCropping?: boolean;
  onChange: (patch: CanvasElementPatch) => void;
  onStartCrop?: () => void;
};

export function ImageStyleFields({
  cropDisabled = false,
  element,
  isCropping = false,
  onChange,
  onStartCrop,
}: ImageStyleFieldsProps) {
  const border = resolveImageBorder(element);
  const isCropped = !isFullImageCrop(element.crop);

  const patchBorder = (patch: Partial<typeof border>) => {
    onChange({ border: { ...element.border, ...patch } });
  };

  return (
    <>
      <div className={styles.section}>
        <p>Crop</p>
        <button
          className={styles.dataAction}
          disabled={cropDisabled || isCropping}
          onClick={onStartCrop}
          type="button"
        >
          <Crop aria-hidden size={14} strokeWidth={2.2} />
          {isCropping ? 'Cropping…' : 'Crop Image'}
        </button>
        {isCropped ? (
          <button
            className={styles.linkAction}
            onClick={() => onChange({ crop: undefined })}
            type="button"
          >
            <RotateCcw aria-hidden size={12} strokeWidth={2.2} />
            Reset crop
          </button>
        ) : null}
      </div>

      <div className={styles.section}>
        <p>Border</p>
        <div className={`${styles.fieldGrid} ${styles.two}`}>
          <div className={styles.field}>
            <span>Color</span>
            <ColorPickerPopover
              allowGradient={false}
              label="Border color"
              onChange={(color) => patchBorder({ color })}
              value={border.color}
            />
          </div>
          <label className={styles.field}>
            <span>Width</span>
            <input
              min="0"
              onChange={(event) => patchBorder({ width: Number(event.target.value) })}
              type="number"
              value={border.width}
            />
          </label>
        </div>
        <div className={`${styles.fieldGrid} ${styles.two}`}>
          <label className={styles.field}>
            <span>Corner Radius</span>
            <input
              min="0"
              onChange={(event) => patchBorder({ radius: Number(event.target.value) })}
              type="number"
              value={border.radius}
            />
          </label>
          <label className={styles.field}>
            <span>Shadow</span>
            <select
              onChange={(event) =>
                patchBorder({ shadow: event.target.value as ChartBoxShadowPreset })
              }
              value={border.shadow}
            >
              {CHART_BOX_SHADOW_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <ImageAdjustFields
        onChange={(patch) => onChange(patch)}
        source={element}
      />
    </>
  );
}
