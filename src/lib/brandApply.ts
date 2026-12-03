import { upsertCanvasFontAsset } from './brandFonts';
import {
  isLineLikeShape,
  type CanvasDocument,
  type CanvasElement,
  type ChartElement,
} from './canvasModel';
import {
  appendUniqueBrandColors,
  type BrandChartFontRole,
  type ResolvedBrand,
} from './brandModel';
import { lightenColor } from './colorPalettes';

type ChartTextStyleKey =
  | 'titleStyle'
  | 'legendStyle'
  | 'xAxisLabelStyle'
  | 'yAxisLabelStyle'
  | 'valueLabelStyle';

const CHART_FONT_ROLES: ReadonlyArray<{
  role: BrandChartFontRole;
  styleKey: ChartTextStyleKey;
}> = [
  { role: 'title', styleKey: 'titleStyle' },
  { role: 'legend', styleKey: 'legendStyle' },
  { role: 'xAxis', styleKey: 'xAxisLabelStyle' },
  { role: 'yAxis', styleKey: 'yAxisLabelStyle' },
  { role: 'valueLabel', styleKey: 'valueLabelStyle' },
];

const MAP_CHART_KINDS = new Set<ChartElement['chartType']>([
  'map',
  'mapScatter',
  'mapLines',
  'mapPie',
]);

const VISUAL_MAP_CHART_KINDS = new Set<ChartElement['chartType']>([
  'map',
  'heatmap',
  'calendarHeatmap',
  'verticalCalendarHeatmap',
]);

function applyChartBrand(chart: ChartElement, brand: ResolvedBrand): ChartElement {
  const palette = appendUniqueBrandColors(brand.brandColors, brand.chartExtensionColors);
  let chartSettings = chart.chartSettings;

  for (const { role, styleKey } of CHART_FONT_ROLES) {
    const fontFamily = brand.chartFonts[role] ?? brand.defaultFont?.value;
    if (!fontFamily) {
      continue;
    }
    chartSettings = { ...chartSettings };
    chartSettings[styleKey] = {
      ...(chartSettings[styleKey] ?? {}),
      fontFamily,
    };
  }

  const primaryColor = palette[0];
  if (primaryColor && VISUAL_MAP_CHART_KINDS.has(chart.chartType)) {
    chartSettings = {
      ...chartSettings,
      visualMapMinColor: lightenColor(primaryColor, 0.9),
      visualMapMaxColor: primaryColor,
    };
  }

  if (MAP_CHART_KINDS.has(chart.chartType) && (brand.mapAreaColor || brand.mapBorderColor)) {
    chartSettings = {
      ...chartSettings,
      ...(brand.mapAreaColor ? { mapAreaColor: brand.mapAreaColor } : {}),
      ...(brand.mapBorderColor ? { mapBorderColor: brand.mapBorderColor } : {}),
    };
  }

  return {
    ...chart,
    ...(palette.length > 0 ? { palette } : {}),
    ...(chartSettings !== chart.chartSettings ? { chartSettings } : {}),
  };
}

export function applyBrandToElement(
  element: CanvasElement,
  brand: ResolvedBrand,
): CanvasElement {
  if (element.type === 'text') {
    return {
      ...element,
      ...(brand.textColor ? { color: brand.textColor } : {}),
      ...(brand.defaultFont ? { fontFamily: brand.defaultFont.value } : {}),
    };
  }

  if (element.type === 'shape') {
    const colorPatch = brand.shapeColor
      ? isLineLikeShape(element.shapeKind)
        ? { stroke: brand.shapeColor }
        : { fill: brand.shapeColor }
      : {};
    return {
      ...element,
      ...colorPatch,
      ...(element.text
        ? {
            text: {
              ...element.text,
              ...(brand.textColor ? { color: brand.textColor } : {}),
              ...(brand.defaultFont ? { fontFamily: brand.defaultFont.value } : {}),
            },
          }
        : {}),
    };
  }

  if (element.type === 'chart') {
    return applyChartBrand(element, brand);
  }

  return element;
}

export function applyBrandToNewElement(
  element: CanvasElement,
  brand: ResolvedBrand | null,
): CanvasElement {
  return brand ? applyBrandToElement(element, brand) : element;
}

export function applyBrandToDocument(
  canvasDocument: CanvasDocument,
  brand: ResolvedBrand,
): CanvasDocument {
  let next: CanvasDocument = {
    ...canvasDocument,
    slides: canvasDocument.slides.map((slide) => ({
      ...slide,
      elements: slide.elements.map((element) => applyBrandToElement(element, brand)),
    })),
  };

  if (brand.defaultFont) {
    next = upsertCanvasFontAsset(next, brand.defaultFont);
  }

  // Chart roles can point at an uploaded font that is not the brand default.
  // Without embedding it too, shares and exports fall back to a system face.
  for (const { role } of CHART_FONT_ROLES) {
    const value = brand.chartFonts[role];
    if (!value || value === brand.defaultFont?.value) {
      continue;
    }
    const font = brand.fonts.find((item) => item.value === value);
    if (font) {
      next = upsertCanvasFontAsset(next, font);
    }
  }

  return next;
}
