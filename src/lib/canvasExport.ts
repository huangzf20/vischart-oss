import * as echarts from 'echarts';
import { getChartInstance } from './chartInstanceRegistry';
import { buildChartOption } from './chartOptions';
import { isMapChart } from './chartTypes';
import { ensureMapRegistered } from './geoMaps';
import { prefetchGeoCoords } from './geocodeClient';
import { collectMapPlaceNames } from './mapPlaceNames';
import { resolveMapScope } from './mapScope';
import { computeBackgroundDrawRect } from './backgroundTransform';
import { loadCachedImageElement } from './imageElementCache';
import { SITE_URL } from './siteMeta';
import type {
  ArtboardSize,
  CanvasDocument,
  CanvasElement,
  CanvasSlide,
  ChartElement,
  ImageElement,
  ShapeElement,
  SlideBackground,
  TextElement,
} from './canvasModel';
import { getActiveCanvasElements, getActiveCanvasSlide, isLineLikeShape } from './canvasModel';
import { loadCanvasFontAssets } from './brandFonts';
import {
  collectAssetRefs,
  createPublicUserAssetUrlMap,
  resolveDocumentAssetUrls,
} from './userAssets';
import {
  CHART_BOX_SHADOW_CANVAS,
  getChartBoxInnerSize,
  resolveChartBoxStyle,
  type ChartBoxShadowPreset,
} from './chartBoxStyle';
import {
  arrowHeadSize,
  arrowShaftEnds,
  buildArrowHeadPath,
  evenOddShapeKinds,
  isPathShape,
  resolveShapeStrokeStyle,
  shapePathBuilders,
  shapeStrokeDashPattern,
  strokePathBuilders,
  type ArrowDirection,
} from './canvasShapes';
import {
  CANVAS_BODY_FONT_FAMILY,
  buildCanvasContextFont,
  canvasFontFace,
  collectCanvasFontRequests,
  ensureCanvasTextFontsLoaded,
} from './fonts';
import {
  measureShapeTextHeight,
  shapeTextAsTextElement,
  shapeTextVerticalOffset,
} from './shapeText';
import {
  resolveTextLetterSpacing,
  resolveTextLineHeightPx,
  wrapTextLines,
} from './textMeasure';
import { getFallbackSolidColor, resolveCanvasFillStyle } from './gradientPaint';
import { drawCurvedTextElement } from './curvedText';
import { isGradientValue } from './colorPalettes';
import { drawStraightTextDecorationLines } from './textDecoration';
import { isCanvasIconSrc, styledCanvasIconToObjectUrl } from './canvasIconSvg';
import {
  fetchRecoloredSvgSrc,
  hasSvgColorOverrides,
  isSvgImageSrc,
} from './canvasSvgImage';
import {
  IMAGE_VIGNETTE_INNER_STOP,
  imageAdjustmentsFilter,
  imageBlurInset,
  imageCropSourceRect,
  imageTemperatureTint,
  imageVignetteAlpha,
  isFullImageCrop,
  isGradientImageSrc,
  isSvgDataImageSrc,
  resolveImageAdjustments,
  resolveImageBorder,
  resolveImageOpacity,
  resolveImageVignette,
  type ResolvedImageAdjustments,
  type ResolvedImageBorder,
} from './imageStyle';
import { getShapeFillPaintBounds } from './shapeFillBounds';
import { drawPatternTile, patternTile } from './patternTiles';
import { shapeFillPattern } from './shapePattern';

export type ExportFormat = 'png' | 'jpeg' | 'pptx';
export type ExportBackground = 'transparent' | 'opaque';

export type ExportRequest = {
  format: ExportFormat;
  scale: number;
  background: ExportBackground;
};

export type ExportContext = {
  document: CanvasDocument;
  artboardSize: { width: number; height: number };
  filename: string;
};

const SLIDE_WIDTH_INCHES = 10;
const DEFAULT_ARTBOARD_PAPER_COLOR = '#ffffff';

function getChartInnerSize(chart: ChartElement) {
  return getChartBoxInnerSize(chart, resolveChartBoxStyle(chart));
}

function getChartContentOrigin(chart: ChartElement) {
  const padding = resolveChartBoxStyle(chart).padding ?? 0;
  return {
    x: chart.x + padding,
    y: chart.y + padding,
  };
}

async function awaitChartRender(instance: echarts.ECharts): Promise<void> {
  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) {
        return;
      }
      settled = true;
      resolve();
    };

    instance.on('finished', done);
    globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(done));
    globalThis.setTimeout(done, 120);
  });
  instance.resize();
}

function readChartCanvas(instance: echarts.ECharts): HTMLCanvasElement | null {
  return instance.getDom().querySelector('canvas');
}

export type ExportQuality = 'normal' | 'high' | 'quality';

export function resolveExportQuality(quality: ExportQuality): number {
  switch (quality) {
    case 'normal':
      return 1;
    case 'high':
      return 1.5;
    case 'quality':
      return 2;
    default:
      return 1.5;
  }
}

export function resolveExportFilename(name: string): string {
  return name.trim().replace(/[^\w\u4e00-\u9fff-]+/g, '-').replace(/^-+|-+$/g, '') || 'canvas-export';
}

export function getExportExtension(format: ExportFormat): string {
  return format === 'pptx' ? 'pptx' : format;
}

export function supportsTransparentBackground(format: ExportFormat): boolean {
  return format === 'png';
}

function pxToSlideX(px: number, artboardWidth: number): number {
  return (px / artboardWidth) * SLIDE_WIDTH_INCHES;
}

function pxToSlideY(px: number, artboardWidth: number, artboardHeight: number): number {
  const slideHeight = SLIDE_WIDTH_INCHES * (artboardHeight / artboardWidth);
  return (px / artboardHeight) * slideHeight;
}

function pxToSlideW(px: number, artboardWidth: number): number {
  return (px / artboardWidth) * SLIDE_WIDTH_INCHES;
}

function pxToSlideH(px: number, artboardWidth: number, artboardHeight: number): number {
  const slideHeight = SLIDE_WIDTH_INCHES * (artboardHeight / artboardWidth);
  return (px / artboardHeight) * slideHeight;
}

function textFontSizePt(fontSizePx: number, artboardWidth: number): number {
  return Math.max(8, Math.round((fontSizePx * 72 * SLIDE_WIDTH_INCHES) / artboardWidth));
}

async function withElementTransform(
  context: CanvasRenderingContext2D,
  element: CanvasElement,
  draw: () => void | Promise<void>,
) {
  if (element.rotation === 0) {
    await draw();
    return;
  }

  const centerX = element.x + element.width / 2;
  const centerY = element.y + element.height / 2;
  context.save();
  context.translate(centerX, centerY);
  context.rotate((element.rotation * Math.PI) / 180);
  context.translate(-centerX, -centerY);
  await draw();
  context.restore();
}

async function drawSlideBackground(
  context: CanvasRenderingContext2D,
  background: SlideBackground,
  width: number,
  height: number,
) {
  if (background.fill) {
    context.fillStyle = resolveCanvasFillStyle(
      context,
      background.fill.value,
      0,
      0,
      width,
      height,
    );
    context.fillRect(0, 0, width, height);
  } else {
    // Paper under letterboxed contain fits when there is no fill.
    drawArtboardBackground(context, width, height);
  }

  if (!background.image) {
    return;
  }

  const image = await loadImageElement(background.image.src);
  if (!image) {
    return;
  }

  const adjustments = resolveImageAdjustments(background.image);
  const filter = imageAdjustmentsFilter(adjustments);
  const bleed = imageBlurInset(adjustments);
  const rect = computeBackgroundDrawRect(
    { width, height },
    { width: image.width, height: image.height },
    {
      fit: background.image.fit,
      scale: background.image.scale,
      offsetX: background.image.offsetX,
      offsetY: background.image.offsetY,
    },
  );

  const previousAlpha = context.globalAlpha;
  context.globalAlpha = previousAlpha * resolveImageOpacity(background.image);

  context.save();
  if (filter) {
    context.filter = filter;
  }
  context.drawImage(
    image,
    rect.x - bleed,
    rect.y - bleed,
    rect.width + bleed * 2,
    rect.height + bleed * 2,
  );
  context.restore();

  const frame = { x: 0, y: 0, width, height };
  drawImageTemperature(context, frame, adjustments);
  drawImageVignette(context, frame, resolveImageVignette(background.image));
  context.globalAlpha = previousAlpha;
}

function drawArtboardBackground(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
) {
  context.fillStyle = DEFAULT_ARTBOARD_PAPER_COLOR;
  context.fillRect(0, 0, width, height);
}

function drawDecorativeGradient(
  context: CanvasRenderingContext2D,
  element: ImageElement,
) {
  const { x, y, width, height } = element;
  const gradient = context.createLinearGradient(x, y, x + width, y + height);
  gradient.addColorStop(0, 'rgba(66, 133, 244, 0.86)');
  gradient.addColorStop(1, 'rgba(52, 168, 83, 0.72)');
  context.fillStyle = gradient;
  context.fillRect(x, y, width, height);

  const highlight = context.createRadialGradient(
    x + width * 0.3,
    y + height * 0.3,
    0,
    x + width * 0.3,
    y + height * 0.3,
    width * 0.22,
  );
  highlight.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  highlight.addColorStop(0.12, 'rgba(255, 255, 255, 0.95)');
  highlight.addColorStop(0.13, 'transparent');
  context.fillStyle = highlight;
  context.fillRect(x, y, width, height);
}

async function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  if (src.startsWith('linear-gradient')) {
    return null;
  }

  return loadCachedImageElement(src);
}

/** Icons keep their `fit`; SVG artwork is scaled to fit, bitmaps always fill. */
function usesContainFit(element: ImageElement): boolean {
  if (isCanvasIconSrc(element.src)) {
    return element.fit === 'contain';
  }
  return isSvgDataImageSrc(element.src);
}

function drawImageBitmap(
  context: CanvasRenderingContext2D,
  element: ImageElement,
  image: HTMLImageElement,
  adjustments: ResolvedImageAdjustments,
) {
  const sourceWidth = image.naturalWidth;
  const sourceHeight = image.naturalHeight;
  const filter = imageAdjustmentsFilter(adjustments);
  // Blurred edges are pushed outside the clipped frame so they stay opaque.
  const bleed = imageBlurInset(adjustments);
  const targetX = element.x - bleed;
  const targetY = element.y - bleed;
  const targetWidth = element.width + bleed * 2;
  const targetHeight = element.height + bleed * 2;

  context.save();
  if (filter) {
    context.filter = filter;
  }

  const crop = isFullImageCrop(element.crop) ? null : element.crop!;
  if (crop) {
    const source = imageCropSourceRect(crop, {
      width: sourceWidth,
      height: sourceHeight,
    });
    context.drawImage(
      image,
      source.x,
      source.y,
      source.width,
      source.height,
      targetX,
      targetY,
      targetWidth,
      targetHeight,
    );
    context.restore();
    return;
  }

  const scale = usesContainFit(element)
    ? Math.min(targetWidth / sourceWidth, targetHeight / sourceHeight)
    : Math.max(targetWidth / sourceWidth, targetHeight / sourceHeight);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  context.drawImage(
    image,
    targetX + (targetWidth - drawWidth) / 2,
    targetY + (targetHeight - drawHeight) / 2,
    drawWidth,
    drawHeight,
  );
  context.restore();
}

function drawImageTemperature(
  context: CanvasRenderingContext2D,
  frame: { height: number; width: number; x: number; y: number },
  adjustments: ResolvedImageAdjustments,
) {
  const tint = imageTemperatureTint(adjustments);
  if (!tint) {
    return;
  }

  context.save();
  context.globalCompositeOperation = 'overlay';
  context.globalAlpha = context.globalAlpha * tint.opacity;
  context.fillStyle = tint.color;
  context.fillRect(frame.x, frame.y, frame.width, frame.height);
  context.restore();
}

function drawImageVignette(
  context: CanvasRenderingContext2D,
  frame: { height: number; width: number; x: number; y: number },
  amount: number,
) {
  if (amount <= 0) {
    return;
  }

  // Matches the CSS `radial-gradient(ellipse at center …)` used on the canvas:
  // the ellipse shares the frame aspect and reaches its farthest corner.
  const radiusX = (frame.width / 2) * Math.SQRT2;
  const radiusY = (frame.height / 2) * Math.SQRT2;
  if (radiusX <= 0 || radiusY <= 0) {
    return;
  }

  context.save();
  context.translate(frame.x + frame.width / 2, frame.y + frame.height / 2);
  context.scale(radiusX, radiusY);
  const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(IMAGE_VIGNETTE_INNER_STOP, 'rgba(0, 0, 0, 0)');
  gradient.addColorStop(1, `rgba(0, 0, 0, ${imageVignetteAlpha(amount)})`);
  context.fillStyle = gradient;
  context.fillRect(-1, -1, 2, 2);
  context.restore();
}

function drawImageChromeShadow(
  context: CanvasRenderingContext2D,
  element: ImageElement,
  border: ResolvedImageBorder,
) {
  if (border.shadow === 'none') {
    return;
  }

  const shadow = CHART_BOX_SHADOW_CANVAS[border.shadow];
  context.save();
  context.shadowOffsetX = shadow.offsetX;
  context.shadowOffsetY = shadow.offsetY;
  context.shadowBlur = shadow.blur;
  context.shadowColor = shadow.color;
  pathRoundedRect(context, element.x, element.y, element.width, element.height, border.radius);
  // Near-invisible fill so the shadow still casts under the opaque image.
  context.fillStyle = 'rgba(255, 255, 255, 0.01)';
  context.fill();
  context.restore();
}

function drawImageChromeBorder(
  context: CanvasRenderingContext2D,
  element: ImageElement,
  border: ResolvedImageBorder,
) {
  if (border.width <= 0) {
    return;
  }

  context.save();
  context.strokeStyle = border.color;
  context.lineWidth = border.width;
  pathRoundedRect(
    context,
    element.x + border.width / 2,
    element.y + border.width / 2,
    Math.max(0, element.width - border.width),
    Math.max(0, element.height - border.width),
    Math.max(0, border.radius - border.width / 2),
  );
  context.stroke();
  context.restore();
}

/**
 * Paint an image element exactly like `CanvasImageView`: crop, adjustments,
 * temperature tint and vignette inside the rounded frame, border chrome on top.
 */
function paintImageElement(
  context: CanvasRenderingContext2D,
  element: ImageElement,
  image: HTMLImageElement | null,
) {
  const border = resolveImageBorder(element);
  const adjustments = resolveImageAdjustments(element);
  const previousAlpha = context.globalAlpha;
  context.globalAlpha = previousAlpha * resolveImageOpacity(element);

  drawImageChromeShadow(context, element, border);

  context.save();
  pathRoundedRect(context, element.x, element.y, element.width, element.height, border.radius);
  context.clip();

  if (isGradientImageSrc(element.src)) {
    drawDecorativeGradient(context, element);
  } else if (image) {
    drawImageBitmap(context, element, image, adjustments);
  } else {
    context.fillStyle = '#edf1f7';
    context.fillRect(element.x, element.y, element.width, element.height);
  }

  drawImageTemperature(context, element, adjustments);
  drawImageVignette(context, element, resolveImageVignette(element));
  context.restore();

  drawImageChromeBorder(context, element, border);
  context.globalAlpha = previousAlpha;
}

async function loadCanvasIconElement(element: ImageElement): Promise<HTMLImageElement | null> {
  const objectUrl = await styledCanvasIconToObjectUrl(element.src, {
    color: element.color,
    colorMap: element.colorMap,
  });

  if (!objectUrl) {
    return null;
  }

  try {
    return await loadImageElement(objectUrl);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Bitmap for an image element, with any canvas-only color edits applied:
 * library icons through the icon pipeline, other SVG artwork through its
 * `colorMap`. Gradients paint procedurally and have no bitmap.
 */
async function loadImageElementBitmap(
  element: ImageElement,
): Promise<HTMLImageElement | null> {
  if (isGradientImageSrc(element.src)) {
    return null;
  }

  if (isCanvasIconSrc(element.src)) {
    return loadCanvasIconElement(element);
  }

  if (isSvgImageSrc(element.src) && hasSvgColorOverrides(element.colorMap)) {
    const recolored = await fetchRecoloredSvgSrc(element.src, element.colorMap);
    if (recolored) {
      return loadImageElement(recolored);
    }
  }

  return loadImageElement(element.src);
}

function mountOffscreenChart(chart: ChartElement): {
  dispose: () => void;
  instance: echarts.ECharts;
} {
  const innerSize = getChartInnerSize(chart);
  const container = globalThis.document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-10000px';
  container.style.top = '0';
  container.style.width = `${innerSize.width}px`;
  container.style.height = `${innerSize.height}px`;
  container.style.visibility = 'hidden';
  container.style.pointerEvents = 'none';
  globalThis.document.body.appendChild(container);

  const instance = echarts.init(container, null, {
    renderer: 'canvas',
    width: innerSize.width,
    height: innerSize.height,
  });
  instance.setOption(buildChartOption(chart, false, true), true);

  return {
    instance,
    dispose: () => {
      instance.dispose();
      container.remove();
    },
  };
}

async function resolveChartInstance(chart: ChartElement): Promise<{
  dispose: () => void;
  instance: echarts.ECharts;
  ownsInstance: boolean;
}> {
  const live = getChartInstance(chart.id);
  if (live) {
    return { instance: live, ownsInstance: false, dispose: () => undefined };
  }

  if (isMapChart(chart.chartType)) {
    const scope = resolveMapScope(chart.mapScope);
    await ensureMapRegistered(scope);
    await prefetchGeoCoords(collectMapPlaceNames(chart), scope);
  }

  const mounted = mountOffscreenChart(chart);
  return {
    instance: mounted.instance,
    ownsInstance: true,
    dispose: mounted.dispose,
  };
}

async function renderChartDataUrl(
  chart: ChartElement,
  pixelRatio: number,
  transparent: boolean,
): Promise<string> {
  const { instance, dispose, ownsInstance } = await resolveChartInstance(chart);

  try {
    await awaitChartRender(instance);
    return instance.getDataURL({
      type: 'png',
      pixelRatio: Math.max(1, pixelRatio),
      backgroundColor: transparent ? 'transparent' : '#ffffff',
    });
  } finally {
    if (ownsInstance) {
      dispose();
    }
  }
}

async function drawChartCanvas(
  context: CanvasRenderingContext2D,
  element: ChartElement,
  pixelRatio: number,
): Promise<boolean> {
  const { instance, dispose, ownsInstance } = await resolveChartInstance(element);
  const innerSize = getChartInnerSize(element);
  const origin = getChartContentOrigin(element);
  const neededWidth = innerSize.width * Math.max(1, pixelRatio);
  const neededHeight = innerSize.height * Math.max(1, pixelRatio);

  try {
    await awaitChartRender(instance);
    const chartCanvas = readChartCanvas(instance);
    const liveIsSharpEnough =
      Boolean(chartCanvas) &&
      chartCanvas!.width > 0 &&
      chartCanvas!.height > 0 &&
      chartCanvas!.width >= neededWidth * 0.95 &&
      chartCanvas!.height >= neededHeight * 0.95;

    // Prefer the live canvas only when it already has enough pixels for this
    // export scale. Otherwise upscaling a zoomed-out preview looks soft.
    if (liveIsSharpEnough && chartCanvas) {
      context.drawImage(
        chartCanvas,
        origin.x,
        origin.y,
        innerSize.width,
        innerSize.height,
      );
      return true;
    }

    const dataUrl = await instance.getDataURL({
      type: 'png',
      pixelRatio: Math.max(1, pixelRatio),
      backgroundColor: 'transparent',
    });
    const image = await loadDataUrlImage(dataUrl);
    context.drawImage(
      image,
      origin.x,
      origin.y,
      innerSize.width,
      innerSize.height,
    );
    return true;
  } finally {
    if (ownsInstance) {
      dispose();
    }
  }
}

async function loadDataUrlImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to decode chart image'));
    image.src = dataUrl;
  });
}

function drawTextBackground(context: CanvasRenderingContext2D, element: TextElement) {
  if (!element.backgroundColor || element.backgroundColor === 'transparent') {
    return;
  }

  context.fillStyle = resolveCanvasFillStyle(
    context,
    element.backgroundColor,
    element.x,
    element.y,
    element.width,
    element.height,
  );
  context.fillRect(element.x, element.y, element.width, element.height);
}

function pathRoundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  context.beginPath();
  if (typeof context.roundRect === 'function') {
    context.roundRect(x, y, width, height, r);
    return;
  }
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

function drawChartBackground(context: CanvasRenderingContext2D, element: ChartElement) {
  const box = resolveChartBoxStyle(element);
  const { x, y, width, height } = element;
  const radius = box.borderRadius ?? 0;
  const backgroundColor = box.backgroundColor;
  const hasFill =
    Boolean(backgroundColor) && backgroundColor !== 'transparent';
  const borderWidth = box.borderWidth ?? 0;
  const shadowPreset = box.shadow && box.shadow !== 'none' ? box.shadow : null;

  if (hasFill || shadowPreset) {
    context.save();
    if (shadowPreset) {
      const shadow = CHART_BOX_SHADOW_CANVAS[shadowPreset];
      context.shadowOffsetX = shadow.offsetX;
      context.shadowOffsetY = shadow.offsetY;
      context.shadowBlur = shadow.blur;
      context.shadowColor = shadow.color;
    }
    pathRoundedRect(context, x, y, width, height, radius);
    context.fillStyle = hasFill
      ? resolveCanvasFillStyle(context, backgroundColor!, x, y, width, height)
      : // Near-invisible stand-in so CSS-like box-shadow still casts without a fill.
        'rgba(255, 255, 255, 0.01)';
    context.fill();
    context.restore();
  }

  if (borderWidth > 0) {
    context.save();
    context.strokeStyle = box.borderColor ?? '#d0d7e2';
    context.lineWidth = borderWidth;
    pathRoundedRect(
      context,
      x + borderWidth / 2,
      y + borderWidth / 2,
      Math.max(0, width - borderWidth),
      Math.max(0, height - borderWidth),
      Math.max(0, radius - borderWidth / 2),
    );
    context.stroke();
    context.restore();
  }
}

function drawTextElement(context: CanvasRenderingContext2D, element: TextElement) {
  drawTextBackground(context, element);

  if ((element.curveAmount ?? 0) !== 0) {
    drawCurvedTextElement(context, element);
    return;
  }

  context.font = buildCanvasContextFont(element);
  context.fillStyle = resolveCanvasFillStyle(
    context,
    element.color,
    element.x,
    element.y,
    element.width,
    element.height,
  );
  context.textBaseline = 'top';
  context.letterSpacing = resolveTextLetterSpacing(element.letterSpacing);

  let textX = element.x;
  if (element.align === 'center') {
    context.textAlign = 'center';
    textX = element.x + element.width / 2;
  } else if (element.align === 'right') {
    context.textAlign = 'right';
    textX = element.x + element.width;
  } else {
    context.textAlign = 'left';
  }

  const lineHeightPx = resolveTextLineHeightPx(element.fontSize, element.lineHeight);
  const lines = wrapTextLines(element.content, element.width, (text) =>
    context.measureText(text).width,
  );
  const decorationColor = getFallbackSolidColor(element.color);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    const lineTop = element.y + index * lineHeightPx;
    context.fillText(line, textX, lineTop);

    if (element.underline || element.strikethrough) {
      const lineWidth = context.measureText(line).width;
      let left = textX;
      if (element.align === 'center') {
        left = textX - lineWidth / 2;
      } else if (element.align === 'right') {
        left = textX - lineWidth;
      }
      drawStraightTextDecorationLines(context, {
        left,
        top: lineTop,
        width: lineWidth,
        fontSize: element.fontSize,
        color: decorationColor,
        underline: element.underline,
        strikethrough: element.strikethrough,
      });
    }
  }
}

async function resolveTextData(element: TextElement): Promise<string> {
  await ensureCanvasTextFontsLoaded([element]);

  const canvas = globalThis.document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(element.width));
  canvas.height = Math.max(1, Math.round(element.height));
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Canvas rendering is unavailable');
  }

  drawTextElement(context, {
    ...element,
    x: 0,
    y: 0,
    rotation: 0,
  });

  return canvas.toDataURL('image/png');
}

function drawRoundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.quadraticCurveTo(x + width, y, x + width, y + r);
  context.lineTo(x + width, y + height - r);
  context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  context.lineTo(x + r, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}

/** Fill an arrow head using the same geometry as the on-canvas SVG renderer. */
function drawArrowHead(
  context: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  direction: ArrowDirection,
  size: number,
) {
  context.fill(new Path2D(buildArrowHeadPath(tipX, tipY, direction, size)));
}

/**
 * Shape fill image paint. Shares `computeBackgroundDrawRect` with slide backgrounds so
 * fit / zoom / pan behave identically in both places.
 */
function drawShapeFillImage(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  element: ShapeElement,
  /** Frame origin in the current context, which path shapes have already translated to. */
  origin: { x: number; y: number },
) {
  const rect = computeBackgroundDrawRect(
    { width: element.width, height: element.height },
    {
      width: image.naturalWidth || element.width,
      height: image.naturalHeight || element.height,
    },
    element.fillImage,
  );
  context.drawImage(image, origin.x + rect.x, origin.y + rect.y, rect.width, rect.height);
}

/**
 * Shape fill texture as a repeating paint anchored at the shape origin, matching the
 * live canvas `<pattern patternUnits="userSpaceOnUse">`. The tile is rasterized at the
 * export scale, otherwise a 3x download resamples a 1x tile and the pattern goes soft.
 */
function shapeFillPatternPaint(
  context: CanvasRenderingContext2D,
  element: ShapeElement,
  origin: { x: number; y: number },
): CanvasPattern | null {
  const paint = shapeFillPattern(element);
  const tile = paint ? patternTile(paint.pattern) : undefined;
  if (!paint || !tile) {
    return null;
  }

  const exportScale = Math.abs(context.getTransform?.().a ?? 1) || 1;
  const pixels = paint.scale * exportScale;
  const width = Math.max(1, Math.round(tile.width * pixels));
  const height = Math.max(1, Math.round(tile.height * pixels));
  const tileCanvas = globalThis.document.createElement('canvas');
  tileCanvas.width = width;
  tileCanvas.height = height;
  const tileContext = tileCanvas.getContext('2d');
  if (!tileContext) {
    return null;
  }

  // Scale to the rounded pixel box rather than the exact one, so repeats stay seamless.
  tileContext.scale(width / tile.width, height / tile.height);
  drawPatternTile(tileContext, tile, paint.ink);

  const pattern = context.createPattern(tileCanvas, 'repeat');
  if (!pattern || typeof DOMMatrix === 'undefined') {
    return pattern;
  }

  pattern.setTransform(
    new DOMMatrix()
      .translate(origin.x, origin.y)
      .scale((tile.width * paint.scale) / width, (tile.height * paint.scale) / height),
  );
  return pattern;
}

/**
 * Shape text reuses `drawTextElement` through a synthetic element, so wrapping,
 * alignment and fonts cannot drift from regular text. Vertical alignment is applied
 * here because it needs the wrapped height measured with this context's font.
 */
function drawShapeTextElement(context: CanvasRenderingContext2D, element: ShapeElement) {
  const synthetic = shapeTextAsTextElement(element);
  if (!synthetic || !element.text) {
    return;
  }

  context.save();
  context.font = buildCanvasContextFont(synthetic);
  context.letterSpacing = resolveTextLetterSpacing(synthetic.letterSpacing);
  const textHeight = measureShapeTextHeight(
    synthetic,
    (value) => context.measureText(value).width,
  );
  context.restore();

  const offset = shapeTextVerticalOffset(
    element.text.verticalAlign,
    synthetic.height,
    textHeight,
  );
  drawTextElement(context, { ...synthetic, y: synthetic.y + offset });
}

function paintCanvasBoxShadow(
  context: CanvasRenderingContext2D,
  preset: ChartBoxShadowPreset | undefined,
  paint: () => void,
) {
  if (!preset || preset === 'none') {
    return;
  }
  const shadow = CHART_BOX_SHADOW_CANVAS[preset];
  context.save();
  context.shadowOffsetX = shadow.offsetX;
  context.shadowOffsetY = shadow.offsetY;
  context.shadowBlur = shadow.blur;
  context.shadowColor = shadow.color;
  paint();
  context.restore();
}

async function drawShapeElement(context: CanvasRenderingContext2D, element: ShapeElement) {
  const fillImage = element.fillImage
    ? await loadImageElement(element.fillImage.src)
    : null;
  const previousAlpha = context.globalAlpha;
  context.globalAlpha = previousAlpha * (element.opacity ?? 1);
  const strokeWidth = element.strokeWidth ?? 2;
  context.lineWidth = strokeWidth;
  context.strokeStyle = element.stroke ?? '#4285f4';
  const fillBounds = getShapeFillPaintBounds(element);
  context.fillStyle = resolveCanvasFillStyle(
    context,
    element.fill,
    fillBounds.x,
    fillBounds.y,
    fillBounds.width,
    fillBounds.height,
  );

  const shouldFill = Boolean(element.fill && element.fill !== 'transparent');
  const shouldStroke = strokeWidth > 0 && Boolean(element.stroke);
  const strokeDash = shouldStroke
    ? shapeStrokeDashPattern(resolveShapeStrokeStyle(element), strokeWidth)
    : null;
  if (strokeDash) {
    context.setLineDash(strokeDash);
  }

  if (element.shapeKind === 'rect') {
    context.save();
    drawRoundedRect(context, element.x, element.y, element.width, element.height, element.radius ?? 0);
    paintCanvasBoxShadow(context, element.shadow, () => {
      if (!shouldFill) {
        context.fillStyle = 'rgba(255, 255, 255, 0.01)';
      }
      context.fill();
    });
    if (shouldFill) {
      context.fill();
    }
    const texture = shapeFillPatternPaint(context, element, {
      x: element.x,
      y: element.y,
    });
    if (texture) {
      context.save();
      context.fillStyle = texture;
      context.fill();
      context.restore();
    }
    if (fillImage) {
      context.save();
      context.clip();
      drawShapeFillImage(context, fillImage, element, { x: element.x, y: element.y });
      context.restore();
    }
    if (shouldStroke) {
      context.stroke();
    }
    context.restore();
    context.setLineDash([]);
    context.globalAlpha = previousAlpha;
    drawShapeTextElement(context, element);
    return;
  }

  if (element.shapeKind === 'circle') {
    // Matches the canvas, which draws a true circle from the shorter frame side.
    const radius = Math.max(
      0,
      Math.min(element.width, element.height) / 2 - strokeWidth / 2,
    );
    context.beginPath();
    context.ellipse(
      element.x + element.width / 2,
      element.y + element.height / 2,
      radius,
      radius,
      0,
      0,
      Math.PI * 2,
    );
    paintCanvasBoxShadow(context, element.shadow, () => {
      if (!shouldFill) {
        context.fillStyle = 'rgba(255, 255, 255, 0.01)';
      }
      context.fill();
    });
    if (shouldFill) {
      context.fill();
    }
    const texture = shapeFillPatternPaint(context, element, {
      x: element.x,
      y: element.y,
    });
    if (texture) {
      context.save();
      context.fillStyle = texture;
      context.fill();
      context.restore();
    }
    if (fillImage) {
      context.save();
      context.clip();
      drawShapeFillImage(context, fillImage, element, { x: element.x, y: element.y });
      context.restore();
    }
    if (shouldStroke) {
      context.stroke();
    }
    context.setLineDash([]);
    context.globalAlpha = previousAlpha;
    drawShapeTextElement(context, element);
    return;
  }

  if (isPathShape(element.shapeKind)) {
    const inset = strokeWidth / 2;
    const path = new Path2D(
      shapePathBuilders[element.shapeKind](
        element.width,
        element.height,
        inset,
        element.radius ?? 0,
      ),
    );
    const fillRule = evenOddShapeKinds.has(element.shapeKind) ? 'evenodd' : 'nonzero';
    context.save();
    context.translate(element.x, element.y);
    context.lineJoin = 'round';
    paintCanvasBoxShadow(context, element.shadow, () => {
      if (!shouldFill) {
        context.fillStyle = 'rgba(255, 255, 255, 0.01)';
      }
      context.fill(path, fillRule);
    });
    if (shouldFill) {
      context.fill(path, fillRule);
    }
    // The context is already at the frame origin, so the tile anchors at 0,0.
    const texture = shapeFillPatternPaint(context, element, { x: 0, y: 0 });
    if (texture) {
      context.save();
      context.fillStyle = texture;
      context.fill(path, fillRule);
      context.restore();
    }
    if (fillImage) {
      context.save();
      context.clip(path, fillRule);
      drawShapeFillImage(context, fillImage, element, { x: 0, y: 0 });
      context.restore();
    }
    if (shouldStroke) {
      context.stroke(path);
    }
    context.restore();
    context.setLineDash([]);
    context.globalAlpha = previousAlpha;
    drawShapeTextElement(context, element);
    return;
  }

  if (!isLineLikeShape(element.shapeKind)) {
    context.setLineDash([]);
    context.globalAlpha = previousAlpha;
    return;
  }

  // Butt cap for arrows: the head's rounded base fully covers the endpoint,
  // so a round cap would bulge past the tip. Plain/dashed lines keep round.
  context.lineCap = element.shapeKind === 'arrow' ? 'butt' : 'round';
  context.lineJoin = 'round';

  if (element.shapeKind === 'arc' || element.shapeKind === 'curve') {
    const inset = strokeWidth / 2;
    const path = new Path2D(
      strokePathBuilders[element.shapeKind](element.width, element.height, inset),
    );
    context.save();
    context.translate(element.x, element.y);
    if (element.shadow && element.shadow !== 'none') {
      paintCanvasBoxShadow(context, element.shadow, () => {
        context.stroke(path);
      });
    } else {
      context.stroke(path);
    }
    context.restore();
    context.setLineDash([]);
    context.globalAlpha = previousAlpha;
    return;
  }

  const y = element.y + element.height / 2;
  const startX = element.x + strokeWidth / 2;
  const endX = element.x + element.width - strokeWidth / 2;
  const isArrow = element.shapeKind === 'arrow';
  const arrowHead = element.arrowHead ?? 'end';
  const hasStartHead = isArrow && (arrowHead === 'start' || arrowHead === 'both');
  const hasEndHead = isArrow && (arrowHead === 'end' || arrowHead === 'both');
  const headSize = isArrow ? arrowHeadSize(strokeWidth) : 0;
  const shaft = arrowShaftEnds(startX, endX, headSize, {
    start: hasStartHead,
    end: hasEndHead,
  });

  context.beginPath();
  context.moveTo(shaft.startX, y);
  context.lineTo(shaft.endX, y);
  const strokeLine = () => {
    context.stroke();
    if (isArrow) {
      context.fillStyle = element.stroke ?? '#4285f4';
      if (hasStartHead) {
        drawArrowHead(context, startX, y, 'left', headSize);
      }
      if (hasEndHead) {
        drawArrowHead(context, endX, y, 'right', headSize);
      }
    }
  };
  if (element.shadow && element.shadow !== 'none') {
    paintCanvasBoxShadow(context, element.shadow, strokeLine);
  } else {
    strokeLine();
  }
  context.setLineDash([]);

  context.globalAlpha = previousAlpha;
}

async function drawImageElement(context: CanvasRenderingContext2D, element: ImageElement) {
  paintImageElement(context, element, await loadImageElementBitmap(element));
}

async function drawChartElement(
  context: CanvasRenderingContext2D,
  element: ChartElement,
  pixelRatio: number,
) {
  drawChartBackground(context, element);

  const box = resolveChartBoxStyle(element);
  const radius = box.borderRadius ?? 0;
  context.save();
  if (radius > 0) {
    pathRoundedRect(
      context,
      element.x,
      element.y,
      element.width,
      element.height,
      radius,
    );
    context.clip();
  }

  const drewChart = await drawChartCanvas(context, element, pixelRatio);
  if (!drewChart) {
    const dataUrl = await renderChartDataUrl(element, pixelRatio, true);
    const image = await loadDataUrlImage(dataUrl);
    const innerSize = getChartInnerSize(element);
    const origin = getChartContentOrigin(element);
    context.drawImage(
      image,
      origin.x,
      origin.y,
      innerSize.width,
      innerSize.height,
    );
  }
  context.restore();
}

export type SlideRenderInput = {
  artboardSize: ArtboardSize;
  background: ExportBackground;
  elements: CanvasElement[];
  scale: number;
  slideBackground?: SlideBackground;
};

function resolveSlideArtboard(
  document: CanvasDocument,
  slide: CanvasSlide,
  fallback: ArtboardSize,
): ArtboardSize {
  return slide.artboard ?? document.artboard ?? fallback;
}

/** Resolve `asset:` refs to public URLs before rasterizing. */
async function resolveAssetsForRender(
  document: CanvasDocument,
): Promise<CanvasDocument> {
  const refs = collectAssetRefs(document);
  if (refs.length === 0) {
    return document;
  }
  const urlMap = createPublicUserAssetUrlMap(refs);
  return resolveDocumentAssetUrls(document, urlMap);
}

async function resolveSlideAssetsForRender(input: SlideRenderInput): Promise<{
  elements: CanvasElement[];
  slideBackground?: SlideBackground;
}> {
  const stub: CanvasDocument = {
    activeSlideId: 'render',
    selectedElementIds: [],
    slides: [
      {
        id: 'render',
        name: 'render',
        background: input.slideBackground,
        elements: input.elements,
      },
    ],
  };
  const resolved = await resolveAssetsForRender(stub);
  const slide = resolved.slides[0];
  return {
    elements: slide.elements,
    slideBackground: slide.background,
  };
}

export async function renderSlideCanvas(input: SlideRenderInput): Promise<HTMLCanvasElement> {
  const { elements, slideBackground } = await resolveSlideAssetsForRender(input);
  await ensureCanvasTextFontsLoaded(collectCanvasFontRequests(elements));

  const canvas = globalThis.document.createElement('canvas');
  canvas.width = Math.round(input.artboardSize.width * input.scale);
  canvas.height = Math.round(input.artboardSize.height * input.scale);

  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Canvas rendering is unavailable');
  }

  context.scale(input.scale, input.scale);

  if (slideBackground) {
    await drawSlideBackground(
      context,
      slideBackground,
      input.artboardSize.width,
      input.artboardSize.height,
    );
  } else if (input.background === 'opaque') {
    drawArtboardBackground(context, input.artboardSize.width, input.artboardSize.height);
  }

  for (const element of elements) {
    await withElementTransform(context, element, async () => {
      if (element.type === 'text') {
        drawTextElement(context, element);
        return;
      }

      if (element.type === 'chart') {
        await drawChartElement(context, element, input.scale);
        return;
      }

      if (element.type === 'shape') {
        await drawShapeElement(context, element);
        return;
      }

      await drawImageElement(context, element);
    });
  }

  return canvas;
}

async function renderArtboardCanvas(
  canvasDocument: CanvasDocument,
  artboardSize: ArtboardSize,
  scale: number,
  background: ExportBackground,
): Promise<HTMLCanvasElement> {
  await loadCanvasFontAssets(canvasDocument.fontAssets ?? []);
  const slide = getActiveCanvasSlide(canvasDocument);
  return renderSlideCanvas({
    artboardSize,
    background,
    elements: getActiveCanvasElements(canvasDocument),
    scale,
    slideBackground: slide.background,
  });
}

const SLIDE_THUMBNAIL_WIDTH = 64;
const PROJECT_PREVIEW_WIDTH = 480;

export async function renderSlideThumbnailDataUrl(
  document: CanvasDocument,
  slideId: string,
  fallbackArtboard: ArtboardSize,
): Promise<string> {
  const slide = document.slides.find((entry) => entry.id === slideId);
  if (!slide) {
    throw new Error(`Slide not found: ${slideId}`);
  }

  const artboardSize = resolveSlideArtboard(document, slide, fallbackArtboard);
  const scale = SLIDE_THUMBNAIL_WIDTH / artboardSize.width;
  const canvas = await renderSlideCanvas({
    artboardSize,
    background: 'opaque',
    elements: slide.elements,
    scale,
    slideBackground: slide.background,
  });

  return canvas.toDataURL('image/png');
}

/** First-slide raster for the projects list card (async-friendly blob). Author: Mike */
export async function renderProjectPreviewBlob(
  document: CanvasDocument,
  fallbackArtboard: ArtboardSize,
): Promise<Blob> {
  const slide = document.slides[0];
  if (!slide) {
    throw new Error('Document has no slides');
  }

  const artboardSize = resolveSlideArtboard(document, slide, fallbackArtboard);
  const scale = PROJECT_PREVIEW_WIDTH / artboardSize.width;
  const canvas = await renderSlideCanvas({
    artboardSize,
    background: 'opaque',
    elements: slide.elements,
    scale,
    slideBackground: slide.background,
  });

  return canvasToBlob(canvas, 'jpeg', 0.82);
}

/**
 * Draw a "Made with Vischart" corner badge on raster exports.
 * Positioned in the bottom-right with a subtle pill backdrop so text stays
 * readable on both light and dark artboards. Author: Mike
 */
function drawMadeWithBadge(
  context: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
) {
  const text = 'Made with vischart.com';
  const fontSize = 11;
  const padding = 8;
  const margin = 12;
  const backdropRadius = 4;

  context.save();
  context.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif`;
  context.textBaseline = 'top';

  const textMetrics = context.measureText(text);
  const textWidth = textMetrics.width;
  const badgeWidth = textWidth + padding * 2;
  const badgeHeight = fontSize + padding * 2;
  const badgeX = canvasWidth - badgeWidth - margin;
  const badgeY = canvasHeight - badgeHeight - margin;

  // Semi-transparent backdrop for readability on any background
  context.fillStyle = 'rgba(255, 255, 255, 0.92)';
  context.beginPath();
  context.roundRect(badgeX, badgeY, badgeWidth, badgeHeight, backdropRadius);
  context.fill();

  // Subtle border
  context.strokeStyle = 'rgba(0, 0, 0, 0.08)';
  context.lineWidth = 1;
  context.stroke();

  // Text
  context.fillStyle = '#384e70';
  context.fillText(text, badgeX + padding, badgeY + padding);

  context.restore();
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: ExportFormat,
  jpegQuality: number,
): Promise<Blob> {
  const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode canvas'));
          return;
        }
        resolve(blob);
      },
      mimeType,
      format === 'jpeg' ? jpegQuality : undefined,
    );
  });
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = globalThis.document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

async function resolveImageData(element: ImageElement): Promise<string | null> {
  const isGradient = isGradientImageSrc(element.src);
  const image = await loadImageElementBitmap(element);
  if (!image && !isGradient) {
    return null;
  }

  const canvas = globalThis.document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(element.width));
  canvas.height = Math.max(1, Math.round(element.height));
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Canvas rendering is unavailable');
  }

  // The frame-sized canvas clips the drop shadow; everything else matches canvas.
  paintImageElement(context, { ...element, x: 0, y: 0 }, image);
  return canvas.toDataURL('image/png');
}

async function rasterizeSlideBackground(
  background: SlideBackground,
  width: number,
  height: number,
): Promise<string> {
  const canvas = globalThis.document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Canvas rendering is unavailable');
  }

  await drawSlideBackground(context, background, width, height);
  return canvas.toDataURL('image/png');
}

async function resolvePptxSlideBackground(
  background: SlideBackground | undefined,
  width: number,
  height: number,
): Promise<{ color: string } | { data: string }> {
  if (!background?.image && (!background?.fill || background.fill.kind === 'color')) {
    return {
      color: (background?.fill?.value ?? DEFAULT_ARTBOARD_PAPER_COLOR).replace('#', ''),
    };
  }

  return { data: await rasterizeSlideBackground(background!, width, height) };
}

async function resolveShapeData(element: ShapeElement): Promise<string> {
  const canvas = globalThis.document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(element.width));
  canvas.height = Math.max(1, Math.round(element.height));
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Canvas rendering is unavailable');
  }

  await drawShapeElement(context, {
    ...element,
    x: 0,
    y: 0,
    rotation: 0,
  });

  return canvas.toDataURL('image/png');
}

/** Charts carry small axis text, so they are rasterized above 1:1 for PPTX. */
const PPTX_CHART_PIXEL_RATIO = 2;

/**
 * Rasterize a chart with its box chrome (background, border, radius, shadow)
 * so PPTX matches PNG. Rendering the ECharts canvas alone drops everything the
 * chart box adds, and PPTX has no way to express it natively.
 */
async function resolveChartData(element: ChartElement): Promise<string> {
  const canvas = globalThis.document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(element.width * PPTX_CHART_PIXEL_RATIO));
  canvas.height = Math.max(1, Math.round(element.height * PPTX_CHART_PIXEL_RATIO));
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Canvas rendering is unavailable');
  }

  context.scale(PPTX_CHART_PIXEL_RATIO, PPTX_CHART_PIXEL_RATIO);
  await drawChartElement(context, { ...element, x: 0, y: 0, rotation: 0 }, PPTX_CHART_PIXEL_RATIO);

  return canvas.toDataURL('image/png');
}

async function exportToPptx(
  canvasDocument: CanvasDocument,
  artboardSize: { width: number; height: number },
  filename: string,
) {
  await loadCanvasFontAssets(canvasDocument.fontAssets ?? []);
  const resolvedDocument = await resolveAssetsForRender(canvasDocument);
  await ensureCanvasTextFontsLoaded(
    resolvedDocument.slides.flatMap((slide) => collectCanvasFontRequests(slide.elements)),
  );

  const { default: pptxgen } = await import('pptxgenjs');
  const slideHeight = SLIDE_WIDTH_INCHES * (artboardSize.height / artboardSize.width);
  const pptx = new pptxgen();
  pptx.defineLayout({
    name: 'CANVAS',
    width: SLIDE_WIDTH_INCHES,
    height: slideHeight,
  });
  pptx.layout = 'CANVAS';

  for (const canvasSlide of resolvedDocument.slides) {
    const slide = pptx.addSlide();
    slide.background = await resolvePptxSlideBackground(
      canvasSlide.background,
      artboardSize.width,
      artboardSize.height,
    );

    for (const element of canvasSlide.elements) {
      if (element.type === 'text') {
        const hasBackground =
          Boolean(element.backgroundColor) && element.backgroundColor !== 'transparent';
        const needsRaster =
          (element.curveAmount ?? 0) !== 0 ||
          (hasBackground && isGradientValue(element.backgroundColor)) ||
          isGradientValue(element.color);

        if (needsRaster) {
          slide.addImage({
            data: await resolveTextData(element),
            x: pxToSlideX(element.x, artboardSize.width),
            y: pxToSlideY(element.y, artboardSize.width, artboardSize.height),
            w: pxToSlideW(element.width, artboardSize.width),
            h: pxToSlideH(element.height, artboardSize.width, artboardSize.height),
            rotate: element.rotation,
          });
          continue;
        }

        const textFrame = {
          x: pxToSlideX(element.x, artboardSize.width),
          y: pxToSlideY(element.y, artboardSize.width, artboardSize.height),
          w: pxToSlideW(element.width, artboardSize.width),
          h: pxToSlideH(element.height, artboardSize.width, artboardSize.height),
          rotate: element.rotation,
        };

        if (hasBackground && element.backgroundColor) {
          slide.addShape(pptx.ShapeType.rect, {
            ...textFrame,
            fill: { color: element.backgroundColor.replace('#', '') },
            line: { color: element.backgroundColor.replace('#', ''), transparency: 100 },
          });
        }

        slide.addText(element.content, {
          ...textFrame,
          fontFace: canvasFontFace(element.fontFamily, element.role),
          fontSize: textFontSizePt(element.fontSize, artboardSize.width),
          color: element.color.replace('#', ''),
          align: element.align,
          bold: element.fontWeight >= 700,
          valign: 'top',
          ...(element.underline ? { underline: { style: 'sng' as const } } : null),
          ...(element.strikethrough ? { strike: true } : null),
        });
        continue;
      }

      if (element.type === 'chart') {
        slide.addImage({
          data: await resolveChartData(element),
          x: pxToSlideX(element.x, artboardSize.width),
          y: pxToSlideY(element.y, artboardSize.width, artboardSize.height),
          w: pxToSlideW(element.width, artboardSize.width),
          h: pxToSlideH(element.height, artboardSize.width, artboardSize.height),
          rotate: element.rotation,
        });
        continue;
      }

      if (element.type === 'shape') {
        slide.addImage({
          data: await resolveShapeData(element),
          x: pxToSlideX(element.x, artboardSize.width),
          y: pxToSlideY(element.y, artboardSize.width, artboardSize.height),
          w: pxToSlideW(element.width, artboardSize.width),
          h: pxToSlideH(element.height, artboardSize.width, artboardSize.height),
          rotate: element.rotation,
        });
        continue;
      }

      const imageData = await resolveImageData(element);
      if (!imageData) {
        continue;
      }

      slide.addImage({
        data: imageData,
        x: pxToSlideX(element.x, artboardSize.width),
        y: pxToSlideY(element.y, artboardSize.width, artboardSize.height),
        w: pxToSlideW(element.width, artboardSize.width),
        h: pxToSlideH(element.height, artboardSize.width, artboardSize.height),
        rotate: element.rotation,
      });
    }
  }

  await pptx.writeFile({ fileName: `${filename}.pptx` });
}

/** Standalone element downloads use a higher scale than page export. Author: Mike */
const ELEMENT_EXPORT_SCALE = 3;

/**
 * Export a single chart or image element as a standalone PNG, matching how it
 * renders on the canvas (chart box chrome, image fit/crop, icon tint, etc.).
 * Reuses `renderSlideCanvas` so it stays in sync with the full-canvas export
 * paths. Author: Mike
 */
export async function exportCanvasElementAsImage(
  element: ChartElement | ImageElement,
): Promise<void> {
  const canvas = await renderSlideCanvas({
    artboardSize: {
      width: Math.max(1, Math.round(element.width)),
      height: Math.max(1, Math.round(element.height)),
    },
    background: 'transparent',
    elements: [{ ...element, x: 0, y: 0, rotation: 0 }],
    scale: ELEMENT_EXPORT_SCALE,
  });

  // Draw "Made with Vischart" badge on element exports
  const ctx = canvas.getContext('2d');
  if (ctx) {
    drawMadeWithBadge(ctx, canvas.width, canvas.height);
  }

  const blob = await canvasToBlob(canvas, 'png', 0.92);
  downloadBlob(blob, `${resolveExportFilename(element.name || element.type)}.png`);
}

export async function exportCanvas(
  context: ExportContext,
  request: ExportRequest,
): Promise<void> {
  const filename = resolveExportFilename(context.filename);
  const background =
    request.format === 'png' ? request.background : 'opaque';

  if (request.format === 'pptx') {
    await exportToPptx(context.document, context.artboardSize, filename);
    return;
  }

  const canvas = await renderArtboardCanvas(
    context.document,
    context.artboardSize,
    request.scale,
    background,
  );

  // Draw "Made with Vischart" badge on PNG/JPEG exports
  if (request.format === 'png' || request.format === 'jpeg') {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      drawMadeWithBadge(ctx, canvas.width, canvas.height);
    }
  }

  const blob = await canvasToBlob(canvas, request.format, 0.92);
  downloadBlob(blob, `${filename}.${getExportExtension(request.format)}`);
}
