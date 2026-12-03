import type { CSSProperties } from 'react';
import type { ImageElement } from '../../lib/canvasModel';
import { chartBoxShadowCss } from '../../lib/chartBoxStyle';
import {
  imageAdjustmentsFilter,
  imageBlurInset,
  imageCropBackgroundLayout,
  imageTemperatureTint,
  imageVignetteCss,
  isFullImageCrop,
  isGradientImageSrc,
  isSvgDataImageSrc,
  resolveImageAdjustments,
  resolveImageBorder,
  resolveImageOpacity,
  resolveImageVignette,
} from '../../lib/imageStyle';
import styles from './CanvasImageView.module.css';

type CanvasImageViewProps = {
  element: ImageElement;
  /**
   * Resolved display URL, CSS gradient or SVG data URL. Recolored SVG arrives
   * here as a data URL, so layout decisions read `element.src` instead.
   */
  src: string;
};

/** Regular (non-icon) image element: crop, border chrome, adjustments, vignette. */
export function CanvasImageView({ element, src }: CanvasImageViewProps) {
  const border = resolveImageBorder(element);
  const adjustments = resolveImageAdjustments(element);
  const opacity = resolveImageOpacity(element);
  const vignette = resolveImageVignette(element);
  const bleed = imageBlurInset(adjustments);
  const tint = imageTemperatureTint(adjustments);
  const vignetteCss = imageVignetteCss(vignette);
  const shadow = chartBoxShadowCss(border.shadow);
  const isGradient = isGradientImageSrc(src);
  const isSvg = isSvgDataImageSrc(element.src);
  const crop = isGradient || isSvg || isFullImageCrop(element.crop) ? null : element.crop!;
  const layout = crop
    ? imageCropBackgroundLayout(crop, { height: element.height, width: element.width }, bleed)
    : null;

  const layerStyle: CSSProperties = {
    filter: imageAdjustmentsFilter(adjustments),
    inset: -bleed,
    ...(isGradient
      ? { background: src }
      : isSvg
        ? { background: `url("${src}") center / contain no-repeat` }
        : {
            backgroundImage: `url("${src}")`,
            ...(layout
              ? {
                  backgroundPosition: `${layout.positionX}px ${layout.positionY}px`,
                  backgroundSize: `${layout.sizeWidth}px ${layout.sizeHeight}px`,
                }
              : { backgroundPosition: 'center', backgroundSize: 'cover' }),
          }),
  };

  return (
    <div
      aria-label={element.alt || element.name}
      className={styles.frame}
      role="img"
      style={{
        borderRadius: border.radius,
        boxShadow: shadow,
        opacity,
      }}
    >
      <div className={styles.layer} style={layerStyle} />
      {tint ? (
        <div
          aria-hidden
          className={styles.tint}
          style={{ background: tint.color, opacity: tint.opacity }}
        />
      ) : null}
      {vignetteCss ? (
        <div aria-hidden className={styles.vignette} style={{ background: vignetteCss }} />
      ) : null}
      {border.width > 0 ? (
        <div
          aria-hidden
          className={styles.border}
          style={{
            borderColor: border.color,
            borderRadius: border.radius,
            borderWidth: border.width,
          }}
        />
      ) : null}
    </div>
  );
}
