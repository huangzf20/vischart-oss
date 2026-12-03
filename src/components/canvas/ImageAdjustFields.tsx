import { RotateCcw } from 'lucide-react';
import {
  IMAGE_BLUR_MAX,
  resolveImageAdjustments,
  resolveImageOpacity,
  resolveImageVignette,
  type ImageAdjustments,
  type ImageStyleSource,
} from '../../lib/imageStyle';
import styles from './Inspector.module.css';

type ImageAdjustFieldsProps = {
  /** When false, omit section chrome so fields sit peer to Zoom / Fit. */
  asSection?: boolean;
  onChange: (patch: {
    adjustments?: ImageAdjustments;
    opacity?: number;
    vignette?: number;
  }) => void;
  source: ImageStyleSource;
};

/** Shared opacity / brightness / blur / temperature / hue / vignette sliders. */
export function ImageAdjustFields({
  asSection = true,
  onChange,
  source,
}: ImageAdjustFieldsProps) {
  const adjustments = resolveImageAdjustments(source);
  const opacity = resolveImageOpacity(source);
  const vignette = resolveImageVignette(source);

  const patchAdjustments = (patch: ImageAdjustments) => {
    onChange({ adjustments: { ...source.adjustments, ...patch } });
  };

  const fields = (
    <>
      <p>Adjust</p>
      <div className={styles.adjustStack}>
        <label className={styles.field}>
          <span>Opacity ({Math.round(opacity * 100)}%)</span>
          <input
            max="1"
            min="0"
            onChange={(event) => {
              const next = Number(event.target.value);
              onChange({ opacity: next === 1 ? undefined : next });
            }}
            step="0.05"
            type="range"
            value={opacity}
          />
        </label>
        <label className={styles.field}>
          <span>Brightness ({adjustments.brightness})</span>
          <input
            max="100"
            min="-100"
            onChange={(event) => patchAdjustments({ brightness: Number(event.target.value) })}
            step="1"
            type="range"
            value={adjustments.brightness}
          />
        </label>
        <label className={styles.field}>
          <span>Blur ({adjustments.blur}px)</span>
          <input
            max={IMAGE_BLUR_MAX}
            min="0"
            onChange={(event) => patchAdjustments({ blur: Number(event.target.value) })}
            step="1"
            type="range"
            value={adjustments.blur}
          />
        </label>
        <label className={styles.field}>
          <span>Temperature ({adjustments.temperature})</span>
          <input
            max="100"
            min="-100"
            onChange={(event) =>
              patchAdjustments({ temperature: Number(event.target.value) })
            }
            step="1"
            type="range"
            value={adjustments.temperature}
          />
        </label>
        <label className={styles.field}>
          <span>Saturation ({adjustments.saturation})</span>
          <input
            max="100"
            min="-100"
            onChange={(event) =>
              patchAdjustments({ saturation: Number(event.target.value) })
            }
            step="1"
            type="range"
            value={adjustments.saturation}
          />
        </label>
        <label className={styles.field}>
          <span>Hue ({adjustments.hue}°)</span>
          <input
            max="180"
            min="-180"
            onChange={(event) => patchAdjustments({ hue: Number(event.target.value) })}
            step="1"
            type="range"
            value={adjustments.hue}
          />
        </label>
        <label className={styles.field}>
          <span>Vignette ({vignette})</span>
          <input
            max="100"
            min="0"
            onChange={(event) => {
              const next = Number(event.target.value);
              onChange({ vignette: next === 0 ? undefined : next });
            }}
            step="1"
            type="range"
            value={vignette}
          />
        </label>
      </div>
      <button
        className={styles.linkAction}
        onClick={() =>
          onChange({ adjustments: undefined, opacity: undefined, vignette: undefined })
        }
        type="button"
      >
        <RotateCcw aria-hidden size={12} strokeWidth={2.2} />
        Reset adjustments
      </button>
    </>
  );

  if (!asSection) {
    return <div className={styles.adjustGroup}>{fields}</div>;
  }

  return <div className={styles.section}>{fields}</div>;
}
