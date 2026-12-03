import type { MapScope } from './mapScope';
import {
  migrateChartElementBoxStyle,
  type ChartBoxShadowPreset,
  type ChartBoxStyle,
} from './chartBoxStyle';
import {
  getDefaultChartSettings,
  migrateChartSettings,
  type ChartSettings,
  type LegacyChartStyle,
} from './chartSettings';
import {
  normalizeDisplaySettings,
  type CanvasDisplaySettings,
} from './displayUnits';
import type {
  ImageAdjustments,
  ImageBorderStyle,
  ImageCrop,
} from './imageStyle';

export type { ImageAdjustments, ImageBorderStyle, ImageCrop } from './imageStyle';
export type { CanvasDisplaySettings, DisplayDpi, DisplayUnit } from './displayUnits';
export { DEFAULT_DISPLAY_SETTINGS } from './displayUnits';
export type { ChartBoxShadowPreset, ChartBoxStyle } from './chartBoxStyle';

export type ChartKind =
  // Bar
  | 'bar'
  | 'horizontalBar'
  | 'categoryBar'
  | 'categoryHorizontalBar'
  | 'groupedBar'
  | 'groupedHorizontalBar'
  | 'stackedBar'
  | 'stackedHorizontalBar'
  | 'percentStackedBar'
  | 'percentStackedHorizontalBar'
  | 'divergingBar'
  | 'waterfall'
  | 'horizontalWaterfall'
  // Line
  | 'line'
  | 'multiLine'
  | 'area'
  | 'stackedArea'
  // Pie
  | 'pie'
  | 'donut'
  | 'halfDonut'
  | 'rose'
  // Scatter
  | 'scatter'
  | 'bubble'
  | 'scatterExponential'
  | 'scatterLinear'
  | 'scatterPolynomial'
  // Heatmap
  | 'heatmap'
  | 'calendarHeatmap'
  | 'verticalCalendarHeatmap'
  // Relationship
  | 'graph'
  | 'circularGraph'
  | 'sankey'
  | 'verticalSankey'
  // Tree
  | 'treeLR'
  | 'treeRL'
  | 'treeTB'
  | 'treeBT'
  | 'radialTree'
  | 'treemap'
  // Sunburst
  | 'sunburst'
  | 'sunburstLevel'
  // Map
  | 'map'
  | 'mapLines'
  | 'mapScatter'
  | 'mapPie'
  // Other
  | 'candlestick'
  | 'radar'
  | 'funnel'
  | 'pyramid'
  | 'gauge'
  | 'gaugeRing'
  | 'progressBar'
  | 'pictorialBar';
export type CanvasElementType = 'chart' | 'text' | 'image' | 'shape';
export type LayerDirection = 'forward' | 'backward';
export type ShapeKind =
  | 'arc'
  | 'arch'
  | 'arrow'
  | 'arrowDouble'
  | 'blockArrow'
  | 'bookmark'
  | 'burst8'
  | 'burst12'
  | 'chevron'
  | 'circle'
  | 'cloud'
  | 'cross'
  | 'curve'
  | 'diamond'
  | 'flower'
  | 'gear'
  | 'heart'
  | 'hexagon'
  | 'line'
  | 'lineDashed'
  | 'parallelogram'
  | 'pentagon'
  | 'quarterCircle'
  | 'rect'
  | 'rectBottom'
  | 'rectTop'
  | 'rightTriangle'
  | 'ring'
  | 'scallop'
  | 'semicircle'
  | 'speechOval'
  | 'speechRect'
  | 'star'
  | 'star4'
  | 'trapezoid'
  | 'triangle'
  | 'triangleDown';

/** Stroke-only shapes (line / arrow / dashed / open arc / S-curve). */
export type LineLikeShapeKind = 'arc' | 'arrow' | 'curve' | 'line' | 'lineDashed';

/** Shape kinds rendered as a stretched SVG <path> (not the special-cased rect/circle/line-likes) */
export type PathShapeKind = Exclude<ShapeKind, 'circle' | 'rect' | LineLikeShapeKind>;

export function isLineLikeShape(kind: ShapeKind): kind is LineLikeShapeKind {
  return (
    kind === 'arc' ||
    kind === 'arrow' ||
    kind === 'curve' ||
    kind === 'line' ||
    kind === 'lineDashed'
  );
}

export function isPathShapeKind(kind: ShapeKind): kind is PathShapeKind {
  return kind !== 'circle' && kind !== 'rect' && !isLineLikeShape(kind);
}

/** Shapes that can hold inner text and a clipped fill image (PowerPoint-style). */
const RICH_CONTENT_SHAPE_KINDS = new Set<ShapeKind>([
  'arch',
  'blockArrow',
  'bookmark',
  'burst8',
  'burst12',
  'arrowDouble',
  'chevron',
  'circle',
  'cloud',
  'cross',
  'diamond',
  'heart',
  'hexagon',
  'parallelogram',
  'pentagon',
  'quarterCircle',
  'rect',
  'rectBottom',
  'rectTop',
  'rightTriangle',
  'scallop',
  'semicircle',
  'speechOval',
  'speechRect',
  'star',
  'star4',
  'trapezoid',
  'triangle',
  'triangleDown',
]);

export function shapeSupportsRichContent(kind: ShapeKind): boolean {
  return RICH_CONTENT_SHAPE_KINDS.has(kind);
}

export type CanvasFrame = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
};

type CanvasElementBase = CanvasFrame & {
  id: string;
  layoutDetached?: boolean;
  name: string;
  locked?: boolean;
  semanticRole?: string;
  sourceDslNodeId?: string;
};

export type ChartDatum = {
  label: string;
  value: number;
};

export type ChartPatternTextureId =
  | 'dots'
  | 'diagonal'
  | 'crosshatch'
  | 'waves'
  | 'stars'
  | 'diamonds'
  | 'horizontal';

/** Built-in monochrome glyphs tiled as chart fills; path data lives in chartPatterns. */
export type ChartPatternIconId =
  | 'heart'
  | 'droplet'
  | 'leaf'
  | 'bolt'
  | 'triangle'
  | 'hexagon'
  | 'square'
  | 'plus'
  | 'cross'
  | 'check'
  | 'arrow'
  | 'smile'
  | 'unhappy'
  | 'flower'
  | 'bird'
  | 'dollar'
  | 'tree'
  | 'candy'
  | 'play'
  | 'car'
  | 'cat'
  | 'dog'
  | 'man'
  | 'woman'
  | 'home'
  | 'flag'
  | 'pin'
  | 'cloud';

export type ChartPatternPresetId = ChartPatternTextureId | ChartPatternIconId;

export type ChartSeries = {
  name: string;
  data: number[];
  /** Series-level color override (column color); solid hex or CSS gradient */
  color?: string;
  /** Optional fill texture for this series on supported bar charts. */
  pattern?: ChartPatternPresetId | null;
  /**
   * Per-data-point color overrides (cell colors); solid hex or CSS gradient.
   * On line-family charts these color markPoints only; elsewhere they tint data items.
   */
  pointColors?: (string | null)[];
  /**
   * Per-point markPoint flags (line-family charts). When omitted and pointColors
   * exist, colored indices are treated as marked for backward compatibility.
   */
  markPoints?: boolean[];
};

/** Multi-series chart payload used by the canvas renderer */
export type ChartData = {
  xAxis: string[];
  series: ChartSeries[];
  /** Per-row color overrides; solid hex or CSS gradient; applied to every series data point at that index */
  rowColors?: (string | null)[];
  /** Per-row fill textures for category-colored bars and pie-family slices. */
  rowPatterns?: (ChartPatternPresetId | null)[];
  /**
   * Edge-list destination per row, aligned with `xAxis` (source / From).
   * Used by mapLines (From → To) and relationship charts (source → target + value).
   * When present, each row is one edge instead of an adjacency matrix.
   */
  edgeTargets?: string[];
};

export type ChartElement = CanvasElementBase & {
  type: 'chart';
  chartType: ChartKind;
  title: string;
  seriesLabel: string;
  palette: string[];
  data: ChartData;
  /** Outer card chrome: fill, border, radius, shadow */
  boxStyle?: ChartBoxStyle;
  /** Which series feeds single-value charts (donut/rose/funnel/pyramid); default 0 */
  valueSeriesIndex?: number;
  /** Labels source: null/undefined = category column, otherwise a series index */
  labelSeriesIndex?: number | null;
  /** Per-kind display settings; prefer resolveChartSettings() when reading */
  chartSettings?: ChartSettings;
  /** @deprecated Load-only; stripped by normalizeCanvasDocument */
  chartStyle?: LegacyChartStyle;
  /** Geographic scope for map chart kinds; defaults to US when omitted */
  mapScope?: MapScope;
};

/** Build ChartData from legacy single-series label/value pairs */
export function chartDataFromLegacy(data: ChartDatum[], seriesLabel: string): ChartData {
  return {
    xAxis: data.map((datum) => datum.label),
    series: [{ name: seriesLabel, data: data.map((datum) => datum.value) }],
  };
}

/** Normalize ChartData or legacy ChartDatum[] into ChartData */
export function normalizeChartData(
  data: ChartData | ChartDatum[],
  seriesLabel = 'Value',
): ChartData {
  if (Array.isArray(data)) {
    return chartDataFromLegacy(data, seriesLabel);
  }
  return data;
}

export type TextRole = 'body' | 'caption' | 'headline' | 'stat' | 'subheadline';

export type TextElement = CanvasElementBase & {
  align: 'center' | 'left' | 'right';
  /** Optional box fill behind text. Absent or 'transparent' = no fill. */
  backgroundColor?: string;
  color: string;
  content: string;
  /** -100..100; 0 = straight, >0 arcs upward, <0 arcs downward. Display-only (editing stays straight). */
  curveAmount?: number;
  fontFamily?: string;
  fontSize: number;
  fontWeight: number;
  letterSpacing?: number | string;
  lineHeight?: number | string;
  role?: TextRole;
  /** Draw a line through the text. */
  strikethrough?: boolean;
  /** Draw a line under the text. */
  underline?: boolean;
  type: 'text';
};

export type ImageElement = CanvasElementBase & {
  /** Brightness / blur / temperature / hue corrections. */
  adjustments?: ImageAdjustments;
  alt: string;
  /** Border chrome: color, width, corner radius and shadow preset. */
  border?: ImageBorderStyle;
  /** Legacy single tint for `currentColor` icons. Prefer `colorMap`. */
  color?: string;
  /**
   * Canva-style remaps: original SVG color key (`#rrggbb` or `currentColor`) → replacement.
   * Same original color is remapped everywhere in the icon.
   */
  colorMap?: Record<string, string>;
  /** Visible region of the source image (normalized). Absent = whole image, cover-fitted. */
  crop?: ImageCrop;
  /** Icon-only fit mode; regular images always fill their frame. */
  fit: 'contain' | 'cover';
  opacity?: number;
  src: string;
  type: 'image';
  /** 0…100 edge darkening. */
  vignette?: number;
};

/** Typography for text held inside a shape. Field names mirror `TextElement`. */
export type ShapeText = {
  align: 'center' | 'left' | 'right';
  color: string;
  content: string;
  fontFamily?: string;
  fontSize: number;
  fontWeight: number;
  lineHeight?: number | string;
  verticalAlign: 'bottom' | 'middle' | 'top';
};

/**
 * Image clipped to the shape outline. Pan / zoom fields match `BackgroundImage`
 * so both reuse `computeBackgroundDrawRect`.
 */
export type ShapeFillImage = {
  fit?: 'contain' | 'cover';
  /** Horizontal pan: -1 fully left outside … 1 fully right outside. Default 0. */
  offsetX?: number;
  /** Vertical pan: -1 fully top outside … 1 fully bottom outside. Default 0. */
  offsetY?: number;
  /** Zoom relative to fit size. Default 1; range 0.1…5. */
  scale?: number;
  src: string;
};

export type ShapeElement = CanvasElementBase & {
  arrowHead?: 'both' | 'end' | 'none' | 'start';
  fill?: string;
  fillImage?: ShapeFillImage;
  /** Fill texture painted over `fill`. Mutually exclusive with `fillImage`. */
  fillPattern?: ChartPatternPresetId | null;
  /** Pattern ink; falls back to `SHAPE_FILL_PATTERN_COLOR` when unset. */
  fillPatternColor?: string;
  /** Pattern repeat size, 0.5…5 of the base tile. Default 1. */
  fillPatternScale?: number;
  opacity?: number;
  radius?: number;
  /** Same Soft / Medium / Strong presets as chart box and image border. */
  shadow?: ChartBoxShadowPreset;
  shapeKind: ShapeKind;
  stroke?: string;
  /** Border line style; omit → solid, except legacy `lineDashed` → dashed. */
  strokeStyle?: 'solid' | 'dashed' | 'dotted';
  strokeWidth?: number;
  text?: ShapeText;
  type: 'shape';
};

export type CanvasElement = ChartElement | ImageElement | ShapeElement | TextElement;

export type CanvasElementPatch = Partial<CanvasFrame> & {
  adjustments?: ImageElement['adjustments'];
  align?: TextElement['align'];
  alt?: ImageElement['alt'];
  arrowHead?: ShapeElement['arrowHead'];
  backgroundColor?: TextElement['backgroundColor'];
  border?: ImageElement['border'];
  boxStyle?: ChartElement['boxStyle'];
  chartSettings?: ChartElement['chartSettings'];
  chartType?: ChartElement['chartType'];
  color?: ImageElement['color'] | TextElement['color'];
  colorMap?: ImageElement['colorMap'];
  content?: TextElement['content'];
  crop?: ImageElement['crop'];
  curveAmount?: TextElement['curveAmount'];
  data?: ChartData;
  fit?: ImageElement['fit'];
  fill?: ShapeElement['fill'];
  fillImage?: ShapeElement['fillImage'];
  fillPattern?: ShapeElement['fillPattern'];
  fillPatternColor?: ShapeElement['fillPatternColor'];
  fillPatternScale?: ShapeElement['fillPatternScale'];
  fontFamily?: TextElement['fontFamily'];
  fontSize?: TextElement['fontSize'];
  fontWeight?: TextElement['fontWeight'];
  labelSeriesIndex?: ChartElement['labelSeriesIndex'];
  layoutDetached?: boolean;
  letterSpacing?: TextElement['letterSpacing'];
  lineHeight?: TextElement['lineHeight'];
  locked?: boolean;
  mapScope?: ChartElement['mapScope'];
  name?: string;
  opacity?: ImageElement['opacity'] | ShapeElement['opacity'];
  palette?: ChartElement['palette'];
  radius?: ShapeElement['radius'];
  role?: TextRole;
  semanticRole?: string;
  seriesLabel?: ChartElement['seriesLabel'];
  shadow?: ShapeElement['shadow'];
  shapeKind?: ShapeElement['shapeKind'];
  sourceDslNodeId?: string;
  src?: ImageElement['src'];
  strikethrough?: TextElement['strikethrough'];
  stroke?: ShapeElement['stroke'];
  strokeStyle?: ShapeElement['strokeStyle'];
  strokeWidth?: ShapeElement['strokeWidth'];
  text?: ShapeElement['text'];
  title?: ChartElement['title'];
  underline?: TextElement['underline'];
  valueSeriesIndex?: ChartElement['valueSeriesIndex'];
  vignette?: ImageElement['vignette'];
};

export type BackgroundFill = {
  kind: 'color' | 'gradient';
  value: string;
};

export type BackgroundImage = {
  /** Brightness / blur / temperature / hue corrections (same as image elements). */
  adjustments?: ImageAdjustments;
  fit?: 'contain' | 'cover';
  /** Horizontal pan: -1 fully left outside … 1 fully right outside. Default 0. */
  offsetX?: number;
  /** Vertical pan: -1 fully top outside … 1 fully bottom outside. Default 0. */
  offsetY?: number;
  /** 0…1; omit / 1 keeps the background image fully opaque. */
  opacity?: number;
  /** Zoom relative to fit size. Default 1; range 0.1…5. */
  scale?: number;
  src: string;
  /** 0…100 edge darkening. */
  vignette?: number;
};

/** Composite background: fill (color/gradient) and image may coexist. */
export type SlideBackground = {
  fill?: BackgroundFill;
  image?: BackgroundImage;
};

/** @deprecated Load-only legacy discriminated background */
export type LegacySlideBackground =
  | SlideBackground
  | (BackgroundImage & { kind: 'image' })
  | { kind: 'color' | 'gradient'; value: string };

/** Drop empty fill/image so persistence stays compact. */
export function compactSlideBackground(
  background?: SlideBackground | null,
): SlideBackground | undefined {
  if (!background) {
    return undefined;
  }
  const next: SlideBackground = {};
  if (background.fill) {
    next.fill = background.fill;
  }
  if (background.image) {
    next.image = background.image;
  }
  return next.fill || next.image ? next : undefined;
}

/** Migrate legacy `{ kind }` backgrounds and compact empty composites. */
export function normalizeSlideBackground(
  background?: LegacySlideBackground | null,
): SlideBackground | undefined {
  if (background == null || typeof background !== 'object') {
    return undefined;
  }

  if ('kind' in background && background.kind != null) {
    if (background.kind === 'color' || background.kind === 'gradient') {
      return compactSlideBackground({
        fill: { kind: background.kind, value: background.value },
      });
    }
    if (background.kind === 'image') {
      const { kind: _kind, ...image } = background;
      return compactSlideBackground({ image });
    }
  }

  const composite = background as SlideBackground;
  return compactSlideBackground({
    fill: composite.fill,
    image: composite.image,
  });
}

export type CanvasSlide = {
  artboard?: ArtboardSize;
  background?: SlideBackground;
  elements: CanvasElement[];
  id: string;
  name: string;
};

export type ArtboardSize = {
  height: number;
  width: number;
};

export type CanvasFontAsset = {
  family: string;
  faces: Array<{
    weight: number;
    style: 'italic' | 'normal';
    bucket: 'brand-fonts';
    storagePath: string;
  }>;
};

export type CanvasDocument = {
  activeSlideId: string;
  artboard?: ArtboardSize;
  displaySettings?: CanvasDisplaySettings;
  fontAssets?: CanvasFontAsset[];
  selectedElementIds: string[];
  slides: CanvasSlide[];
};

/** @deprecated Legacy field restored when loading older persisted documents */
export type LegacyCanvasDocument = CanvasDocument & {
  selectedElementId?: string | null;
};

function normalizeCanvasFontAssets(value: unknown): CanvasFontAsset[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const assets: CanvasFontAsset[] = [];
  const seenFamilies = new Set<string>();

  for (const candidate of value) {
    if (!candidate || typeof candidate !== 'object') continue;
    const asset = candidate as Partial<CanvasFontAsset>;
    const family = typeof asset.family === 'string' ? asset.family.trim() : '';
    if (!family || family.length > 200 || seenFamilies.has(family.toLowerCase())) continue;
    const faces = Array.isArray(asset.faces)
      ? asset.faces.filter((face): face is CanvasFontAsset['faces'][number] => {
          if (!face || typeof face !== 'object') return false;
          const item = face as Partial<CanvasFontAsset['faces'][number]>;
          return (
            Number.isInteger(item.weight) &&
            Number(item.weight) >= 1 &&
            Number(item.weight) <= 1000 &&
            (item.style === 'normal' || item.style === 'italic') &&
            item.bucket === 'brand-fonts' &&
            typeof item.storagePath === 'string' &&
            /^[^/\\]+\/[^/\\]+\/[^/\\]+\/[^/\\]+\.(woff2|woff|ttf|otf)$/i.test(
              item.storagePath,
            ) &&
            !item.storagePath.includes('..')
          );
        })
      : [];
    if (faces.length === 0) continue;
    seenFamilies.add(family.toLowerCase());
    assets.push({ family, faces });
  }

  return assets.length > 0 ? assets : undefined;
}

export function normalizeCanvasDocument(canvasDocument: LegacyCanvasDocument): CanvasDocument {
  const selectedElementIds = Array.isArray(canvasDocument.selectedElementIds)
    ? canvasDocument.selectedElementIds
    : canvasDocument.selectedElementId
      ? [canvasDocument.selectedElementId]
      : [];

  const slides = canvasDocument.slides.map((slide) => ({
    ...slide,
    background: normalizeSlideBackground(
      slide.background as LegacySlideBackground | undefined,
    ),
    elements: slide.elements.map((element) => {
      if (element.type !== 'chart') {
        return element;
      }
      const { chartStyle, ...rest } = element;
      const chartSettings = migrateChartSettings(
        element.chartType,
        chartStyle,
        element.chartSettings,
      );
      const { boxStyle, chartSettings: settingsWithoutBoxBg } =
        migrateChartElementBoxStyle({
          ...rest,
          chartSettings,
        });
      return {
        ...rest,
        boxStyle,
        chartSettings: settingsWithoutBoxBg ?? chartSettings,
      };
    }),
  }));

  return {
    ...canvasDocument,
    displaySettings: normalizeDisplaySettings(canvasDocument.displaySettings),
    fontAssets: normalizeCanvasFontAssets(canvasDocument.fontAssets),
    selectedElementIds,
    slides,
  };
}

export function resolveDocumentDisplaySettings(
  document: CanvasDocument,
): CanvasDisplaySettings {
  return normalizeDisplaySettings(document.displaySettings);
}

export function updateDocumentDisplaySettings(
  document: CanvasDocument,
  displaySettings: CanvasDisplaySettings,
): CanvasDocument {
  return {
    ...document,
    displaySettings: normalizeDisplaySettings(displaySettings),
  };
}

export function getPrimarySelectedElementId(document: CanvasDocument): string | null {
  const { selectedElementIds } = document;
  return selectedElementIds.length > 0
    ? selectedElementIds[selectedElementIds.length - 1]
    : null;
}

export function isCanvasElementSelected(
  document: CanvasDocument,
  elementId: string,
): boolean {
  return document.selectedElementIds.includes(elementId);
}

export function selectCanvasElements(
  document: CanvasDocument,
  elementIds: string[],
): CanvasDocument {
  return {
    ...document,
    selectedElementIds: elementIds,
  };
}

/** Toggle one element in/out of the selection. Appended id becomes primary. */
export function toggleCanvasElementSelection(
  document: CanvasDocument,
  elementId: string,
): CanvasDocument {
  const { selectedElementIds } = document;
  if (selectedElementIds.includes(elementId)) {
    return selectCanvasElements(
      document,
      selectedElementIds.filter((id) => id !== elementId),
    );
  }
  return selectCanvasElements(document, [...selectedElementIds, elementId]);
}

export function selectAllActiveCanvasElements(document: CanvasDocument): CanvasDocument {
  return selectCanvasElements(
    document,
    getActiveCanvasElements(document).map((element) => element.id),
  );
}

export function moveCanvasElements(
  document: CanvasDocument,
  elementIds: string[],
  delta: { x: number; y: number },
): CanvasDocument {
  if (elementIds.length === 0 || (delta.x === 0 && delta.y === 0)) {
    return document;
  }

  const idSet = new Set(elementIds);
  return updateActiveCanvasSlide(document, (slide) => ({
    ...slide,
    elements: slide.elements.map((element) =>
      idSet.has(element.id)
        ? {
            ...element,
            x: element.x + delta.x,
            y: element.y + delta.y,
            layoutDetached: true,
          }
        : element,
    ),
  }));
}

const defaultChartData: ChartData = {
  xAxis: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
  series: [{ name: 'Revenue', data: [42, 58, 64, 73, 81, 96] }],
};

export const DEFAULT_CHART_PALETTE = ['#4285f4', '#34a853', '#fbbc04', '#ea4335', '#7c3aed'];
const defaultPalette = DEFAULT_CHART_PALETTE;

/** CSS for the fill layer only; image is rendered as a separate absolute layer. */
export function getSlideBackgroundStyle(
  background?: SlideBackground,
): Record<string, string> | undefined {
  if (!background?.fill) {
    return undefined;
  }
  return { background: background.fill.value };
}

export function resolveDocumentArtboard(
  document: CanvasDocument,
  fallback: ArtboardSize,
): ArtboardSize {
  return (
    document.artboard ??
    getActiveCanvasSlide(document).artboard ??
    fallback
  );
}

export function createDefaultCanvasDocument(
  slides: CanvasSlide[] = [{ id: 'slide-1', name: 'Card 1', elements: [] }],
): CanvasDocument {
  const normalizedSlides =
    slides.length > 0 ? slides : [{ id: 'slide-1', name: 'Card 1', elements: [] }];

  return {
    activeSlideId: normalizedSlides[0].id,
    displaySettings: normalizeDisplaySettings(undefined),
    selectedElementIds: [],
    slides: normalizedSlides,
  };
}

export function getActiveCanvasSlide(document: CanvasDocument): CanvasSlide {
  return (
    document.slides.find((slide) => slide.id === document.activeSlideId) ?? document.slides[0]
  );
}

export function getActiveCanvasElements(document: CanvasDocument): CanvasElement[] {
  return getActiveCanvasSlide(document).elements;
}

export function addBlankCanvasSlide(document: CanvasDocument): CanvasDocument {
  const activeSlide = getActiveCanvasSlide(document);
  const activeIndex = document.slides.findIndex((slide) => slide.id === activeSlide.id);
  const insertIndex = activeIndex === -1 ? document.slides.length : activeIndex + 1;
  const artboard = activeSlide.artboard ?? document.artboard;

  const newSlide: CanvasSlide = {
    id: `slide-${Date.now()}`,
    name: `Card ${document.slides.length + 1}`,
    elements: [],
    ...(artboard ? { artboard } : {}),
    ...(activeSlide.background ? { background: activeSlide.background } : {}),
  };

  const nextSlides = [...document.slides];
  nextSlides.splice(insertIndex, 0, newSlide);

  return {
    ...document,
    slides: nextSlides,
    activeSlideId: newSlide.id,
    selectedElementIds: [],
  };
}

export function switchCanvasSlide(document: CanvasDocument, slideId: string): CanvasDocument {
  if (!document.slides.some((slide) => slide.id === slideId)) {
    return document;
  }

  return {
    ...document,
    activeSlideId: slideId,
    selectedElementIds: [],
  };
}

export function duplicateCanvasSlide(document: CanvasDocument, slideId: string): CanvasDocument {
  const index = document.slides.findIndex((slide) => slide.id === slideId);
  if (index === -1) {
    return document;
  }

  const source = document.slides[index];
  const stamp = Date.now();
  const newSlide: CanvasSlide = {
    ...structuredClone(source),
    id: `slide-${stamp}`,
    name: `${source.name} copy`,
    elements: source.elements.map((element, elementIndex) => ({
      ...structuredClone(element),
      id: `el-${stamp}-${elementIndex}`,
    })),
  };

  const nextSlides = [...document.slides];
  nextSlides.splice(index + 1, 0, newSlide);

  return {
    ...document,
    slides: nextSlides,
    activeSlideId: newSlide.id,
    selectedElementIds: [],
  };
}

export function removeCanvasSlide(document: CanvasDocument, slideId: string): CanvasDocument {
  if (document.slides.length <= 1) {
    return document;
  }

  const index = document.slides.findIndex((slide) => slide.id === slideId);
  if (index === -1) {
    return document;
  }

  const nextSlides = document.slides.filter((slide) => slide.id !== slideId);
  const nextActiveSlideId =
    document.activeSlideId === slideId
      ? nextSlides[Math.min(index, nextSlides.length - 1)].id
      : document.activeSlideId;

  return {
    ...document,
    slides: nextSlides,
    activeSlideId: nextActiveSlideId,
    selectedElementIds: [],
  };
}

export function moveCanvasSlide(
  document: CanvasDocument,
  slideId: string,
  direction: 'left' | 'right',
): CanvasDocument {
  const index = document.slides.findIndex((slide) => slide.id === slideId);
  if (index === -1) {
    return document;
  }

  const targetIndex = direction === 'left' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= document.slides.length) {
    return document;
  }

  const nextSlides = [...document.slides];
  [nextSlides[index], nextSlides[targetIndex]] = [nextSlides[targetIndex], nextSlides[index]];

  return {
    ...document,
    slides: nextSlides,
  };
}

function updateActiveCanvasSlide(
  document: CanvasDocument,
  updater: (slide: CanvasSlide) => CanvasSlide,
): CanvasDocument {
  return {
    ...document,
    slides: document.slides.map((slide) =>
      slide.id === document.activeSlideId ? updater(slide) : slide,
    ),
  };
}

export function createDefaultChartElement(
  id: string,
  frame: Partial<CanvasFrame> = {},
): ChartElement {
  return {
    id,
    type: 'chart',
    name: 'Data Chart',
    x: frame.x ?? 180,
    y: frame.y ?? 120,
    width: frame.width ?? 420,
    height: frame.height ?? 280,
    rotation: frame.rotation ?? 0,
    chartType: 'bar',
    title: 'Business Growth Trend',
    seriesLabel: 'Revenue',
    palette: defaultPalette,
    data: defaultChartData,
    chartSettings: {
      ...getDefaultChartSettings('bar'),
      showTitle: false,
    },
  };
}

export function createDefaultTextElement(
  id: string,
  frame: Partial<CanvasFrame> = {},
): TextElement {
  return {
    id,
    type: 'text',
    name: 'Text',
    x: frame.x ?? 96,
    y: frame.y ?? 96,
    width: frame.width ?? 480,
    height: frame.height ?? 110,
    rotation: frame.rotation ?? 0,
    content: 'Edit this text in the right panel',
    color: '#182231',
    fontSize: 36,
    fontWeight: 800,
    align: 'left',
  };
}

export function createDefaultImageElement(
  id: string,
  frame: Partial<CanvasFrame> = {},
): ImageElement {
  return {
    id,
    type: 'image',
    name: 'Image',
    x: frame.x ?? 520,
    y: frame.y ?? 150,
    width: frame.width ?? 260,
    height: frame.height ?? 220,
    rotation: frame.rotation ?? 0,
    alt: 'Abstract data texture',
    fit: 'cover',
    src:
      'linear-gradient(135deg, rgba(66, 133, 244, 0.86), rgba(52, 168, 83, 0.72)), radial-gradient(circle at 30% 30%, #fff 0 10%, transparent 11%)',
  };
}

export function createDefaultShapeElement(
  id: string,
  shapeKind: ShapeKind = 'rect',
  frame: Partial<CanvasFrame> = {},
): ShapeElement {
  const isLineLike = isLineLikeShape(shapeKind);
  const isOpenCurve = shapeKind === 'arc' || shapeKind === 'curve';

  return {
    id,
    type: 'shape',
    name: `${shapeKind[0].toUpperCase()}${shapeKind.slice(1)}`,
    x: frame.x ?? 220,
    y: frame.y ?? 220,
    width: frame.width ?? (isLineLike ? 220 : 180),
    height: frame.height ?? (isOpenCurve ? 100 : isLineLike ? 24 : 120),
    rotation: frame.rotation ?? 0,
    shapeKind,
    fill: isLineLike ? 'transparent' : '#ffffff',
    stroke: '#4285f4',
    strokeStyle: shapeKind === 'lineDashed' ? 'dashed' : 'solid',
    strokeWidth: isLineLike ? 4 : 0,
    radius:
      shapeKind === 'rect' || shapeKind === 'rectTop' || shapeKind === 'rectBottom' ? 20 : 0,
    opacity: 1,
    arrowHead: shapeKind === 'arrow' ? 'end' : 'none',
  };
}

export function createDefaultShapeText(): ShapeText {
  return {
    align: 'center',
    color: '#182231',
    content: 'Text',
    fontSize: 24,
    fontWeight: 600,
    verticalAlign: 'middle',
  };
}

export function addCanvasElement(
  document: CanvasDocument,
  element: CanvasElement,
): CanvasDocument {
  return {
    ...updateActiveCanvasSlide(document, (slide) => ({
      ...slide,
      elements: [...slide.elements, element],
    })),
    selectedElementIds: [element.id],
  };
}

export function addCanvasElements(
  document: CanvasDocument,
  elements: CanvasElement[],
): CanvasDocument {
  if (elements.length === 0) {
    return document;
  }

  return {
    ...updateActiveCanvasSlide(document, (slide) => ({
      ...slide,
      elements: [...slide.elements, ...elements],
    })),
    selectedElementIds: elements.map((element) => element.id),
  };
}

export function updateCanvasElement(
  document: CanvasDocument,
  elementId: string,
  patch: CanvasElementPatch,
): CanvasDocument {
  return {
    ...updateActiveCanvasSlide(document, (slide) => ({
      ...slide,
      elements: slide.elements.map((element) =>
        element.id === elementId
          ? ({ ...element, ...patch, id: element.id, type: element.type } as CanvasElement)
          : element,
      ),
    })),
    selectedElementIds: document.selectedElementIds.includes(elementId)
      ? document.selectedElementIds
      : [elementId],
  };
}

export function updateChartDataCell(
  document: CanvasDocument,
  elementId: string,
  rowIndex: number,
  datum: ChartDatum,
): CanvasDocument {
  return {
    ...updateActiveCanvasSlide(document, (slide) => ({
      ...slide,
      elements: slide.elements.map((element) => {
        if (element.id !== elementId || element.type !== 'chart') {
          return element;
        }

        const nextXAxis = [...element.data.xAxis];
        const nextSeries = element.data.series.map((entry) => ({ ...entry, data: [...entry.data] }));
        if (rowIndex < 0 || rowIndex >= nextXAxis.length || nextSeries.length === 0) {
          return element;
        }

        nextXAxis[rowIndex] = datum.label;
        nextSeries[0].data[rowIndex] = datum.value;

        return {
          ...element,
          data: { xAxis: nextXAxis, series: nextSeries },
        };
      }),
    })),
    selectedElementIds: document.selectedElementIds.includes(elementId)
      ? document.selectedElementIds
      : [elementId],
  };
}

export function updateChartMultiSeriesData(
  document: CanvasDocument,
  elementId: string,
  data: ChartData,
): CanvasDocument {
  return updateCanvasElement(document, elementId, { data });
}

export function removeCanvasElement(
  document: CanvasDocument,
  elementId: string,
): CanvasDocument {
  return removeCanvasElements(document, [elementId]);
}

export function removeCanvasElements(
  document: CanvasDocument,
  elementIds: string[],
): CanvasDocument {
  if (elementIds.length === 0) {
    return document;
  }

  const idSet = new Set(elementIds);
  const activeSlide = getActiveCanvasSlide(document);
  if (!activeSlide.elements.some((element) => idSet.has(element.id))) {
    return document;
  }

  return {
    ...updateActiveCanvasSlide(document, (slide) => ({
      ...slide,
      elements: slide.elements.filter((element) => !idSet.has(element.id)),
    })),
    selectedElementIds: document.selectedElementIds.filter((id) => !idSet.has(id)),
  };
}

/**
 * Point an image element at a new src wherever it lives. Background uploads can
 * finish after the user switched slides, so the active slide is not enough.
 * Returns `document` untouched when the element is already gone.
 */
export function setCanvasImageElementSrc(
  document: CanvasDocument,
  elementId: string,
  src: string,
): CanvasDocument {
  const holdsElement = (slide: CanvasSlide) =>
    slide.elements.some(
      (element) => element.id === elementId && element.type === 'image',
    );

  if (!document.slides.some(holdsElement)) {
    return document;
  }

  return {
    ...document,
    slides: document.slides.map((slide) =>
      holdsElement(slide)
        ? {
            ...slide,
            elements: slide.elements.map((element) =>
              element.id === elementId && element.type === 'image'
                ? { ...element, src }
                : element,
            ),
          }
        : slide,
    ),
  };
}

/** Drop an element from whichever slide holds it; see setCanvasImageElementSrc. */
export function removeCanvasElementAnywhere(
  document: CanvasDocument,
  elementId: string,
): CanvasDocument {
  const holdsElement = (slide: CanvasSlide) =>
    slide.elements.some((element) => element.id === elementId);

  if (!document.slides.some(holdsElement)) {
    return document;
  }

  return {
    ...document,
    selectedElementIds: document.selectedElementIds.filter((id) => id !== elementId),
    slides: document.slides.map((slide) =>
      holdsElement(slide)
        ? {
            ...slide,
            elements: slide.elements.filter((element) => element.id !== elementId),
          }
        : slide,
    ),
  };
}

export function updateActiveSlideBackground(
  document: CanvasDocument,
  background?: SlideBackground,
): CanvasDocument {
  return updateActiveCanvasSlide(document, (slide) => ({
    ...slide,
    background: compactSlideBackground(background),
  }));
}

export function updateDocumentArtboard(
  document: CanvasDocument,
  artboard: ArtboardSize,
): CanvasDocument {
  return {
    ...updateActiveCanvasSlide(document, (slide) => ({
      ...slide,
      artboard,
    })),
    artboard,
  };
}

export function setCanvasElementLayerIndex(
  document: CanvasDocument,
  elementId: string,
  layerIndex: number,
): CanvasDocument {
  const activeElements = getActiveCanvasElements(document);
  const currentIndex = activeElements.findIndex((element) => element.id === elementId);

  if (currentIndex === -1) {
    return document;
  }

  const clampedLayer = Math.min(Math.max(Math.round(layerIndex), 1), activeElements.length);
  const targetIndex = clampedLayer - 1;

  if (targetIndex === currentIndex) {
    return document;
  }

  const nextElements = [...activeElements];
  const [element] = nextElements.splice(currentIndex, 1);
  nextElements.splice(targetIndex, 0, element);

  return {
    ...updateActiveCanvasSlide(document, (slide) => ({
      ...slide,
      elements: nextElements,
    })),
    selectedElementIds: document.selectedElementIds.includes(elementId)
      ? document.selectedElementIds
      : [elementId],
  };
}

export function moveCanvasElementLayer(
  document: CanvasDocument,
  elementId: string,
  direction: LayerDirection,
): CanvasDocument {
  const activeElements = getActiveCanvasElements(document);
  const currentIndex = activeElements.findIndex((element) => element.id === elementId);

  if (currentIndex === -1) {
    return document;
  }

  const targetIndex = direction === 'forward' ? currentIndex + 1 : currentIndex - 1;

  if (targetIndex < 0 || targetIndex >= activeElements.length) {
    return {
      ...document,
      selectedElementIds: document.selectedElementIds.includes(elementId)
        ? document.selectedElementIds
        : [elementId],
    };
  }

  const nextElements = [...activeElements];
  const [element] = nextElements.splice(currentIndex, 1);
  nextElements.splice(targetIndex, 0, element);

  return {
    ...updateActiveCanvasSlide(document, (slide) => ({
      ...slide,
      elements: nextElements,
    })),
    selectedElementIds: document.selectedElementIds.includes(elementId)
      ? document.selectedElementIds
      : [elementId],
  };
}
