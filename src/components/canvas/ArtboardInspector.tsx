import type {
  ArtboardSize,
  BackgroundImage,
  SlideBackground,
} from '../../lib/canvasModel';
import { compactSlideBackground } from '../../lib/canvasModel';
import type { ArtboardPreset } from '../../lib/artboardPresets';
import { resolvePresetSize } from '../../lib/artboardPresets';
import {
  BACKGROUND_OFFSET_MAX,
  BACKGROUND_OFFSET_MIN,
  BACKGROUND_SCALE_DEFAULT,
  BACKGROUND_SCALE_MAX,
  BACKGROUND_SCALE_MIN,
  backgroundImageLayerStyle,
  backgroundInspectorPreviewTransform,
  normalizeBackgroundTransform,
  resetBackgroundTransform,
} from '../../lib/backgroundTransform';
import {
  DISPLAY_DPIS,
  DISPLAY_UNITS,
  formatPhysicalValue,
  isPhysicalUnit,
  physicalToPx,
  type CanvasDisplaySettings,
  type DisplayDpi,
  type DisplayUnit,
} from '../../lib/displayUnits';
import { isGradientValue } from '../../lib/colorPalettes';
import type { ImageAdjustments } from '../../lib/imageStyle';
import {
  imageAdjustmentsFilter,
  imageTemperatureTint,
  imageVignetteCss,
  resolveImageAdjustments,
  resolveImageOpacity,
  resolveImageVignette,
} from '../../lib/imageStyle';
import { resolveDisplaySrc } from '../../lib/userAssets';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { useImageNaturalSize } from '../../hooks/useImageNaturalSize';
import { ArtboardPresetCascader } from './ArtboardPresetCascader';
import { BackgroundAssetPicker } from './BackgroundAssetPicker';
import { ColorPickerPopover } from './ColorPickerPopover';
import { ImageAdjustFields } from './ImageAdjustFields';
import styles from './ArtboardInspector.module.css';
import inspectorStyles from './Inspector.module.css';

type ArtboardInspectorProps = {
  artboardSize: ArtboardSize;
  /** Optional signed-URL map for `asset:` background previews. */
  assetUrlMap?: Record<string, string>;
  background?: SlideBackground;
  displaySettings: CanvasDisplaySettings;
  onApplyPreset: (payload: {
    artboard: ArtboardSize;
    displaySettings: CanvasDisplaySettings;
  }) => void;
  onArtboardChange: (patch: Partial<ArtboardSize>) => void;
  onBackgroundChange: (background?: SlideBackground) => void;
  onDisplaySettingsChange: (patch: Partial<CanvasDisplaySettings>) => void;
};

const defaultPaperColor = '#ffffff';

function getBackgroundDisplayValue(background?: SlideBackground): string {
  return background?.fill?.value ?? defaultPaperColor;
}

function patchBackground(
  background: SlideBackground | undefined,
  patch: {
    fill?: SlideBackground['fill'] | null;
    image?: BackgroundImage | null;
  },
): SlideBackground | undefined {
  return compactSlideBackground({
    fill: patch.fill === null ? undefined : (patch.fill ?? background?.fill),
    image: patch.image === null ? undefined : (patch.image ?? background?.image),
  });
}

/** Parse size input while typing. Null = keep draft, don't commit (empty/invalid). */
export function parseArtboardSizeInput(
  value: string,
  unit: DisplayUnit,
  dpi: DisplayDpi,
): number | null {
  const trimmed = value.trim();
  if (trimmed === '') {
    return null;
  }

  const nextValue = Number(trimmed);
  if (!Number.isFinite(nextValue) || nextValue <= 0) {
    return null;
  }

  return physicalToPx(nextValue, unit, dpi);
}

export function createBackgroundImageLayer(payload: {
  adjustments?: ImageAdjustments;
  src: string;
  vignette?: number;
}): BackgroundImage {
  return {
    src: payload.src,
    fit: 'cover',
    scale: BACKGROUND_SCALE_DEFAULT,
    offsetX: 0,
    offsetY: 0,
    ...(payload.adjustments ? { adjustments: payload.adjustments } : {}),
    ...(payload.vignette != null && payload.vignette !== 0
      ? { vignette: payload.vignette }
      : {}),
  };
}

/** Image-only background; callers that need to preserve fill should merge separately. */
export function createBackgroundImageSelection(payload: {
  adjustments?: ImageAdjustments;
  src: string;
  vignette?: number;
}): SlideBackground {
  return { image: createBackgroundImageLayer(payload) };
}

export function ArtboardInspector({
  artboardSize,
  assetUrlMap = {},
  background,
  displaySettings,
  onApplyPreset,
  onArtboardChange,
  onBackgroundChange,
  onDisplaySettingsChange,
}: ArtboardInspectorProps) {
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const [widthDraft, setWidthDraft] = useState<string | null>(null);
  const [heightDraft, setHeightDraft] = useState<string | null>(null);
  const imageBackground = background?.image;
  const hasImageBackground = Boolean(imageBackground);
  const hasFillBackground = Boolean(background?.fill);
  const currentBackgroundValue = getBackgroundDisplayValue(background);
  const fillPreviewStyle = background?.fill
    ? { background: background.fill.value }
    : { background: defaultPaperColor };
  const backgroundPreviewSrc = imageBackground
    ? resolveDisplaySrc(imageBackground.src, assetUrlMap)
    : undefined;
  const backgroundPreviewImageSize = useImageNaturalSize(backgroundPreviewSrc);
  const imageTransform = imageBackground
    ? normalizeBackgroundTransform({
        fit: imageBackground.fit,
        scale: imageBackground.scale,
        offsetX: imageBackground.offsetX,
        offsetY: imageBackground.offsetY,
      })
    : null;
  const previewArtboard = {
    width: artboardSize.width,
    height: artboardSize.height,
  };
  const imagePreviewStyle =
    imageBackground && backgroundPreviewSrc && backgroundPreviewImageSize
      ? backgroundImageLayerStyle(
          previewArtboard,
          backgroundPreviewImageSize,
          backgroundPreviewSrc,
          backgroundInspectorPreviewTransform(imageBackground),
          { unit: 'percent', adjustments: imageBackground.adjustments },
        )
      : imageBackground && backgroundPreviewSrc
        ? {
            position: 'absolute' as const,
            inset: 0,
            backgroundImage: `url("${backgroundPreviewSrc}")`,
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat' as const,
            backgroundSize: imageBackground.fit ?? 'cover',
            filter: imageAdjustmentsFilter(resolveImageAdjustments(imageBackground)),
          }
        : undefined;
  const backgroundTint = imageBackground
    ? imageTemperatureTint(resolveImageAdjustments(imageBackground))
    : null;
  const backgroundVignetteCss = imageBackground
    ? imageVignetteCss(resolveImageVignette(imageBackground))
    : undefined;
  const backgroundOpacity = imageBackground
    ? resolveImageOpacity(imageBackground)
    : 1;
  const { displayUnit, dpi } = displaySettings;
  const showDpi = isPhysicalUnit(displayUnit);

  useEffect(() => {
    setWidthDraft(null);
    setHeightDraft(null);
  }, [displayUnit, dpi]);

  const handleArtboardFieldChange = (field: keyof ArtboardSize, value: string) => {
    if (field === 'width') {
      setWidthDraft(value);
    } else {
      setHeightDraft(value);
    }
  };

  const handleArtboardFieldBlur = (field: keyof ArtboardSize) => {
    const draft = field === 'width' ? widthDraft : heightDraft;
    if (draft != null) {
      const px = parseArtboardSizeInput(draft, displayUnit, dpi);
      if (px != null) {
        onArtboardChange({ [field]: px });
      }
    }

    if (field === 'width') {
      setWidthDraft(null);
    } else {
      setHeightDraft(null);
    }
  };

  const handleArtboardFieldKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key !== 'Enter') {
      return;
    }
    event.preventDefault();
    event.currentTarget.blur();
  };

  const handleUnitChange = (unit: DisplayUnit) => {
    onDisplaySettingsChange({ displayUnit: unit });
  };

  const handlePresetSelect = (preset: ArtboardPreset) => {
    setWidthDraft(null);
    setHeightDraft(null);
    const resolved = resolvePresetSize(preset, dpi);
    onApplyPreset({
      artboard: { width: resolved.width, height: resolved.height },
      displaySettings: {
        ...displaySettings,
        displayUnit: resolved.displayUnit,
      },
    });
  };

  const handleBackgroundValueChange = (value: string) => {
    onBackgroundChange(
      patchBackground(background, {
        fill: {
          kind: isGradientValue(value) ? 'gradient' : 'color',
          value,
        },
      }),
    );
  };

  const clearFillBackground = () => {
    onBackgroundChange(patchBackground(background, { fill: null }));
  };

  const handleSelectBackgroundImage = (payload: {
    alt: string;
    src: string;
    fit?: 'contain' | 'cover';
  }) => {
    onBackgroundChange(
      patchBackground(background, {
        image: createBackgroundImageLayer(payload),
      }),
    );
  };

  const removeImageBackground = () => {
    onBackgroundChange(patchBackground(background, { image: null }));
  };

  const patchImageBackground = (image: BackgroundImage) => {
    onBackgroundChange(patchBackground(background, { image }));
  };

  return (
    <>
      <div className={inspectorStyles.section}>
        <p>Size</p>
        <ArtboardPresetCascader
          artboardSize={artboardSize}
          dpi={dpi}
          onSelect={handlePresetSelect}
        />
        <div className={styles.sizeRow}>
          <label className={inspectorStyles.field}>
            <span>Width</span>
            <input
              onBlur={() => handleArtboardFieldBlur('width')}
              onChange={(event) => handleArtboardFieldChange('width', event.target.value)}
              onKeyDown={handleArtboardFieldKeyDown}
              step={displayUnit === 'px' ? 1 : 0.01}
              type="number"
              value={
                widthDraft ??
                formatPhysicalValue(artboardSize.width, displayUnit, dpi)
              }
            />
          </label>
          <label className={inspectorStyles.field}>
            <span>Height</span>
            <input
              onBlur={() => handleArtboardFieldBlur('height')}
              onChange={(event) => handleArtboardFieldChange('height', event.target.value)}
              onKeyDown={handleArtboardFieldKeyDown}
              step={displayUnit === 'px' ? 1 : 0.01}
              type="number"
              value={
                heightDraft ??
                formatPhysicalValue(artboardSize.height, displayUnit, dpi)
              }
            />
          </label>
          <label className={`${inspectorStyles.field} ${styles.unitField}`}>
            <span>Unit</span>
            <select
              onChange={(event) => handleUnitChange(event.target.value as DisplayUnit)}
              value={displayUnit}
            >
              {DISPLAY_UNITS.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </label>
        </div>
        {showDpi ? (
          <label className={inspectorStyles.field}>
            <span>DPI</span>
            <select
              onChange={(event) =>
                onDisplaySettingsChange({
                  dpi: Number(event.target.value) as CanvasDisplaySettings['dpi'],
                })
              }
              value={dpi}
            >
              {DISPLAY_DPIS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      <div className={inspectorStyles.section}>
        <p>Background</p>
        <div className={inspectorStyles.field}>
          <span>Color</span>
          <div className={styles.colorRow}>
            <ColorPickerPopover
              allowGradient
              label="Background color"
              onChange={handleBackgroundValueChange}
              placeholder={!hasFillBackground}
              value={currentBackgroundValue}
            />
            <button
              className={styles.secondaryButton}
              disabled={!hasFillBackground}
              onClick={clearFillBackground}
              type="button"
            >
              Clear
            </button>
          </div>
        </div>

        <div className={styles.imageSection}>
          <span className={styles.imageLabel}>Image</span>
          {imageBackground ? (
            <div className={styles.imagePreviewCard}>
              <div
                className={styles.imagePreviewFrame}
                style={{
                  aspectRatio: `${artboardSize.width} / ${artboardSize.height}`,
                  isolation: 'isolate',
                  ...fillPreviewStyle,
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    opacity: backgroundOpacity,
                  }}
                >
                  <div
                    aria-label="Background preview"
                    className={styles.imagePreview}
                    style={imagePreviewStyle}
                  />
                  {backgroundTint ? (
                    <div
                      aria-hidden
                      className={styles.imagePreviewTint}
                      style={{
                        background: backgroundTint.color,
                        opacity: backgroundTint.opacity,
                      }}
                    />
                  ) : null}
                  {backgroundVignetteCss ? (
                    <div
                      aria-hidden
                      className={styles.imagePreviewVignette}
                      style={{ background: backgroundVignetteCss }}
                    />
                  ) : null}
                </div>
                <div className={styles.imageActions}>
                  <button
                    className={styles.secondaryButton}
                    onClick={() => setAssetPickerOpen(true)}
                    type="button"
                  >
                    Replace
                  </button>
                  <button
                    className={styles.secondaryButton}
                    onClick={removeImageBackground}
                    type="button"
                  >
                    Remove
                  </button>
                </div>
              </div>
              <label className={inspectorStyles.field}>
                <span>Fit</span>
                <select
                  onChange={(event) =>
                    patchImageBackground({
                      ...imageBackground,
                      fit: event.target.value as 'contain' | 'cover',
                    })
                  }
                  value={imageBackground.fit ?? 'cover'}
                >
                  <option value="cover">Cover</option>
                  <option value="contain">Contain</option>
                </select>
              </label>
              {imageTransform ? (
                <div className={styles.transformSection}>
                  <label className={inspectorStyles.field}>
                    <span>Zoom ({imageTransform.scale.toFixed(1)}x)</span>
                    <input
                      max={BACKGROUND_SCALE_MAX}
                      min={BACKGROUND_SCALE_MIN}
                      onChange={(event) =>
                        patchImageBackground({
                          ...imageBackground,
                          scale: Number(event.target.value),
                        })
                      }
                      step={0.1}
                      type="range"
                      value={imageTransform.scale}
                    />
                  </label>
                  <label className={inspectorStyles.field}>
                    <span>Horizontal</span>
                    <input
                      max={BACKGROUND_OFFSET_MAX}
                      min={BACKGROUND_OFFSET_MIN}
                      onChange={(event) =>
                        patchImageBackground({
                          ...imageBackground,
                          offsetX: Number(event.target.value),
                        })
                      }
                      step={0.01}
                      type="range"
                      value={imageTransform.offsetX}
                    />
                  </label>
                  <label className={inspectorStyles.field}>
                    <span>Vertical</span>
                    <input
                      max={BACKGROUND_OFFSET_MAX}
                      min={BACKGROUND_OFFSET_MIN}
                      onChange={(event) =>
                        patchImageBackground({
                          ...imageBackground,
                          offsetY: Number(event.target.value),
                        })
                      }
                      step={0.01}
                      type="range"
                      value={imageTransform.offsetY}
                    />
                  </label>
                  <button
                    className={styles.secondaryButton}
                    onClick={() =>
                      patchImageBackground(resetBackgroundTransform(imageBackground))
                    }
                    type="button"
                  >
                    Reset position
                  </button>
                  <ImageAdjustFields
                    asSection={false}
                    onChange={(patch) =>
                      patchImageBackground({
                        ...imageBackground,
                        adjustments:
                          'adjustments' in patch
                            ? patch.adjustments
                            : imageBackground.adjustments,
                        opacity:
                          'opacity' in patch
                            ? patch.opacity
                            : imageBackground.opacity,
                        vignette:
                          'vignette' in patch
                            ? patch.vignette
                            : imageBackground.vignette,
                      })
                    }
                    source={imageBackground}
                  />
                </div>
              ) : null}
            </div>
          ) : (
            <button
              className={styles.primaryButton}
              onClick={() => setAssetPickerOpen(true)}
              type="button"
            >
              Choose from Images
            </button>
          )}
        </div>
      </div>

      {assetPickerOpen ? (
        <BackgroundAssetPicker
          onClose={() => setAssetPickerOpen(false)}
          onSelectImage={handleSelectBackgroundImage}
        />
      ) : null}
    </>
  );
}
