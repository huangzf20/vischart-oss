import { useState } from 'react';
import type { BrandFont } from '../../lib/brandModel';
import { createDefaultShapeText, type ShapeElement } from '../../lib/canvasModel';
import {
  BACKGROUND_OFFSET_MAX,
  BACKGROUND_OFFSET_MIN,
  BACKGROUND_SCALE_DEFAULT,
  BACKGROUND_SCALE_MAX,
  BACKGROUND_SCALE_MIN,
  normalizeBackgroundTransform,
} from '../../lib/backgroundTransform';
import { normalizeCanvasFontFamily } from '../../lib/fonts';
import { BackgroundAssetPicker } from './BackgroundAssetPicker';
import { ColorPickerPopover } from './ColorPickerPopover';
import { FontFamilyPicker } from './FontFamilyPicker';
import styles from './Inspector.module.css';
import shapeStyles from './ShapeContentFields.module.css';

/** Author: Mike */

type ShapeText = NonNullable<ShapeElement['text']>;
type ShapeFillImage = NonNullable<ShapeElement['fillImage']>;

type ShapeContentFieldsProps = {
  brandFonts?: BrandFont[];
  element: ShapeElement;
  /** Resolved preview URL for `asset:` fill images. */
  fillImageSrc?: string;
  onChange: (patch: {
    fillImage?: ShapeElement['fillImage'];
    fillPattern?: ShapeElement['fillPattern'];
    text?: ShapeElement['text'];
  }) => void;
};

export function ShapeContentFields({
  brandFonts,
  element,
  fillImageSrc,
  onChange,
}: ShapeContentFieldsProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const text = element.text;
  const fillImage = element.fillImage;
  const fillTransform = fillImage ? normalizeBackgroundTransform(fillImage) : null;

  // The element patch merges shallowly, so nested text edits must carry the previous value.
  const patchText = (patch: Partial<ShapeText>) => {
    onChange({ text: { ...(text ?? createDefaultShapeText()), ...patch } });
  };

  const patchFillImage = (patch: Partial<ShapeFillImage>) => {
    if (!fillImage) {
      return;
    }
    onChange({ fillImage: { ...fillImage, ...patch } });
  };

  return (
    <>
      <div className={`${styles.field} ${shapeStyles.fillImageField}`}>
        <span>Fill Image</span>
        {fillImage ? (
          <div className={shapeStyles.fillImageRow}>
            <span
              className={shapeStyles.fillImagePreview}
              style={
                fillImageSrc ? { backgroundImage: `url("${fillImageSrc}")` } : undefined
              }
            />
            <button
              className={styles.dataAction}
              onClick={() => setPickerOpen(true)}
              type="button"
            >
              Replace
            </button>
            <button
              className={styles.dataAction}
              onClick={() => onChange({ fillImage: undefined })}
              type="button"
            >
              Remove
            </button>
          </div>
        ) : (
          <button
            className={styles.dataAction}
            onClick={() => setPickerOpen(true)}
            type="button"
          >
            Choose from Images
          </button>
        )}
      </div>

      {fillImage && fillTransform ? (
        <>
          <label className={styles.field}>
            <span>Fit</span>
            <select
              onChange={(event) =>
                patchFillImage({ fit: event.target.value as ShapeFillImage['fit'] })
              }
              value={fillTransform.fit}
            >
              <option value="cover">Cover</option>
              <option value="contain">Contain</option>
            </select>
          </label>
          <div className={shapeStyles.transformSection}>
            <label className={styles.field}>
              <span>Zoom ({fillTransform.scale.toFixed(1)}x)</span>
              <input
                max={BACKGROUND_SCALE_MAX}
                min={BACKGROUND_SCALE_MIN}
                onChange={(event) => patchFillImage({ scale: Number(event.target.value) })}
                step={0.1}
                type="range"
                value={fillTransform.scale}
              />
            </label>
            <label className={styles.field}>
              <span>Horizontal</span>
              <input
                max={BACKGROUND_OFFSET_MAX}
                min={BACKGROUND_OFFSET_MIN}
                onChange={(event) => patchFillImage({ offsetX: Number(event.target.value) })}
                step={0.01}
                type="range"
                value={fillTransform.offsetX}
              />
            </label>
            <label className={styles.field}>
              <span>Vertical</span>
              <input
                max={BACKGROUND_OFFSET_MAX}
                min={BACKGROUND_OFFSET_MIN}
                onChange={(event) => patchFillImage({ offsetY: Number(event.target.value) })}
                step={0.01}
                type="range"
                value={fillTransform.offsetY}
              />
            </label>
          </div>
          <button
            className={`${styles.dataAction} ${shapeStyles.resetPosition}`}
            onClick={() =>
              patchFillImage({
                offsetX: 0,
                offsetY: 0,
                scale: BACKGROUND_SCALE_DEFAULT,
              })
            }
            type="button"
          >
            Reset position
          </button>
        </>
      ) : null}

      {text ? (
        <>
          <label className={styles.field}>
            <span>Text</span>
            <textarea
              onChange={(event) => patchText({ content: event.target.value })}
              value={text.content}
            />
          </label>
          <div className={styles.field}>
            <span>Font Family</span>
            <FontFamilyPicker
              brandFonts={brandFonts}
              onChange={(fontFamily) => patchText({ fontFamily })}
              value={normalizeCanvasFontFamily(text.fontFamily)}
            />
          </div>
          <div className={`${styles.fieldGrid} ${styles.two}`}>
            <label className={styles.field}>
              <span>Font Size</span>
              <input
                min="1"
                onChange={(event) => patchText({ fontSize: Number(event.target.value) })}
                type="number"
                value={text.fontSize}
              />
            </label>
            <label className={styles.field}>
              <span>Font Weight</span>
              <select
                onChange={(event) => patchText({ fontWeight: Number(event.target.value) })}
                value={text.fontWeight}
              >
                <option value="400">Regular</option>
                <option value="600">Semibold</option>
                <option value="700">Bold</option>
                <option value="800">Extra Bold</option>
              </select>
            </label>
          </div>
          <div className={`${styles.fieldGrid} ${styles.two}`}>
            <div className={styles.field}>
              <span>Text Color</span>
              <ColorPickerPopover
                allowGradient
                label="Shape text color"
                onChange={(color) => patchText({ color })}
                value={text.color}
              />
            </div>
            <label className={styles.field}>
              <span>Line Height</span>
              <input
                min="0.5"
                onChange={(event) => patchText({ lineHeight: Number(event.target.value) })}
                step="0.05"
                type="number"
                value={
                  typeof text.lineHeight === 'number' ? text.lineHeight : 1.04
                }
              />
            </label>
          </div>
          <div className={`${styles.fieldGrid} ${styles.two}`}>
            <label className={styles.field}>
              <span>Align</span>
              <select
                onChange={(event) =>
                  patchText({ align: event.target.value as ShapeText['align'] })
                }
                value={text.align}
              >
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </label>
            <label className={styles.field}>
              <span>Vertical Align</span>
              <select
                onChange={(event) =>
                  patchText({
                    verticalAlign: event.target.value as ShapeText['verticalAlign'],
                  })
                }
                value={text.verticalAlign}
              >
                <option value="top">Top</option>
                <option value="middle">Middle</option>
                <option value="bottom">Bottom</option>
              </select>
            </label>
          </div>
          <button
            className={styles.dataAction}
            onClick={() => onChange({ text: undefined })}
            type="button"
          >
            Remove text
          </button>
        </>
      ) : (
        <button
          className={styles.dataAction}
          onClick={() => onChange({ text: createDefaultShapeText() })}
          type="button"
        >
          Add text
        </button>
      )}

      {pickerOpen ? (
        <BackgroundAssetPicker
          onClose={() => setPickerOpen(false)}
          onSelectImage={({ src }) => {
            // A fill image and a pattern paint the same area, so only one survives.
            onChange({ fillImage: { src, fit: 'cover' }, fillPattern: null });
            setPickerOpen(false);
          }}
        />
      ) : null}
    </>
  );
}
