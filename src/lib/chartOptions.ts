/**
 * ECharts option builders for every supported chart kind.
 * Author: Mike
 */
import type { EChartsOption } from 'echarts';
import type { ChartElement, ChartPatternPresetId, ChartSeries } from './canvasModel';
import { chartPatternDecal, type ChartDecal } from './chartPatterns';
import {
  resolveChartSettings,
  type ChartSettings,
  type ChartTextStyle,
  type ChartTitleAlign,
  type ChartTitleStyle,
} from './chartSettings';
import { getChartGroup, isMapChart } from './chartTypes';
import { lightenColor } from './colorPalettes';
import { resolveGeoCoordSync } from './geocodeClient';
import { isMapScopeRegistered, resolveRegionName } from './geoMaps';
import { cssColorToEchartsPaint } from './gradientPaint';
import { computeStaticGraphPositions } from './graphStaticLayout';
import { echartsMapName, resolveMapScope } from './mapScope';

export { isSingleValueChart } from './chartTypes';

type ResolvedPoint = {
  value: number;
  /** Data-item itemStyle color (bars etc.; line-family excludes pointColors) */
  color: string | null;
  /** Whether this point shows a markPoint pin (line-family only) */
  marked: boolean;
  /** markPoint pin color from cell pointColors */
  markColor: string | null;
  pattern: ChartPatternPresetId | null;
};

type ResolvedSeries = {
  name: string;
  color: string | null;
  pattern: ChartPatternPresetId | null;
  points: ResolvedPoint[];
};

/** Labels come from the category column unless a series column is mapped as label source. */
export function resolveChartLabels(chart: ChartElement): string[] {
  const index = chart.labelSeriesIndex;
  if (index !== null && index !== undefined) {
    const source = chart.data.series[index];
    if (source) {
      return source.data.map((value) => String(value));
    }
  }
  return chart.data.xAxis;
}

function resolveMarkFlags(entry: ChartSeries, lineFamily: boolean): boolean[] {
  if (!lineFamily) {
    return entry.data.map(() => false);
  }
  if (entry.markPoints) {
    return entry.data.map((_, index) => Boolean(entry.markPoints?.[index]));
  }
  // Legacy: colored cells count as marked
  return entry.data.map((_, index) => entry.pointColors?.[index] != null);
}

function resolveSeries(chart: ChartElement, entry: ChartSeries): ResolvedSeries {
  const rowColors = chart.data.rowColors;
  const lineFamily = getChartGroup(chart.chartType) === 'line';
  const markFlags = resolveMarkFlags(entry, lineFamily);
  return {
    name: entry.name,
    color: entry.color ?? null,
    pattern: entry.pattern ?? null,
    points: entry.data.map((value, index) => {
      const pointColor = entry.pointColors?.[index] ?? null;
      const rowColor = rowColors?.[index] ?? null;
      return {
        value,
        // Line-family: cell colors feed markPoints only; row colors still tint symbols.
        color: lineFamily ? rowColor : (pointColor ?? rowColor),
        marked: markFlags[index] ?? false,
        markColor: pointColor,
        pattern: chart.data.rowPatterns?.[index] ?? null,
      };
    }),
  };
}

/**
 * ECharts hands out palette entries from a running counter that only advances
 * for series/items *without* an explicit color, so coloring one of them shifts
 * every later one down a slot. Resolve the slot here to keep index → color
 * stable, and to match what the Colors swatches in the inspector report.
 */
function paletteColorAt(ctx: BuildContext, index: number): string {
  return ctx.palette[index % ctx.palette.length] ?? '#4285f4';
}

function toSeriesData(
  points: ResolvedPoint[],
  fallbackColor?: (index: number) => string,
  decalAt?: (index: number, color: string | undefined) => ChartDecal | undefined,
) {
  return points.map((point, index) => {
    const color = point.color ?? fallbackColor?.(index);
    const decal = decalAt?.(index, color);
    return color || decal
      ? {
          value: point.value,
          itemStyle: {
            ...(color ? { color: cssColorToEchartsPaint(color) } : {}),
            ...(decal ? { decal } : {}),
          },
        }
      : point.value;
  });
}

/** Shared Y-axis span for multi-line rotation (matches ECharts value scale). */
function lineChartValueSpan(seriesList: ResolvedSeries[]): number {
  let min = Infinity;
  let max = -Infinity;
  for (const entry of seriesList) {
    for (const point of entry.points) {
      min = Math.min(min, point.value);
      max = Math.max(max, point.value);
    }
  }
  return Math.max(max - min, 1);
}

/** Rotation in degrees for ECharts `symbolRotate` (matches markLine end-symbol math). */
export function lineEndArrowRotate(
  points: ReadonlyArray<Pick<ResolvedPoint, 'value'>>,
  layout?: {
    categoryCount: number;
    plotHeight: number;
    plotWidth: number;
    valueSpan?: number;
    smooth?: boolean;
  },
): number {
  if (points.length < 2) {
    return -90;
  }
  const prev = points[points.length - 2]!;
  const last = points[points.length - 1]!;
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const valueSpan = layout?.valueSpan ?? Math.max(max - min, 1);
  const categoryCount = Math.max(layout?.categoryCount ?? points.length, points.length);
  const steps = Math.max(categoryCount - 1, 1);
  const plotW = layout?.plotWidth ?? steps;
  const plotH = layout?.plotHeight ?? valueSpan;
  let dxScreen = plotW / steps;
  let dyScreen = -((last.value - prev.value) / valueSpan) * plotH;

  if (layout?.smooth && points.length >= 3) {
    const prev2 = points[points.length - 3]!;
    const dxBlend = (plotW / steps) * 2;
    const dyBlend = -((last.value - prev2.value) / valueSpan) * plotH;
    dxScreen = dxScreen * 0.55 + dxBlend * 0.45;
    dyScreen = dyScreen * 0.55 + dyBlend * 0.45;
  }

  const tangentAngleDeg = (Math.atan2(dyScreen, dxScreen) * 180) / Math.PI;
  return -90 - tangentAngleDeg;
}

/** Screen-space offset so the arrow tip sits ahead of the line terminus. */
export function lineEndArrowOffset(rotateDeg: number, distance: number): [number, number] {
  const rad = (-rotateDeg * Math.PI) / 180;
  return [Math.sin(rad) * distance, -Math.cos(rad) * distance];
}

function lineEndArrowSymbolCallbacks(
  entry: ResolvedSeries,
  ctx: BuildContext,
  grid: ReturnType<typeof defaultGrid>,
  options: {
    arrowSize: number;
    pointSize: number;
    showLinePoints: boolean;
    valueSpan: number;
    smooth: boolean;
  },
) {
  const lastIndex = entry.points.length - 1;
  const plotWidth = Math.max(1, ctx.chart.width - grid.left - grid.right);
  const plotHeight = Math.max(1, ctx.chart.height - grid.top - grid.bottom);
  const layout = {
    categoryCount: Math.max(ctx.labels.length, entry.points.length),
    plotWidth,
    plotHeight,
    valueSpan: options.valueSpan,
    smooth: options.smooth,
  };
  const arrowRotate = lineEndArrowRotate(entry.points, layout);
  // Wider than tall so the tip reads flatter / less spike-like.
  const arrowWidth = options.arrowSize * 0.92;
  const arrowHeight = options.arrowSize * 1.35;
  const arrowOffset = lineEndArrowOffset(arrowRotate, arrowHeight * 0.48);

  return {
    symbol: (_value: number, params: { dataIndex: number }) =>
      params.dataIndex === lastIndex ? 'arrow' : 'circle',
    symbolSize: (_value: number, params: { dataIndex: number }) => {
      if (params.dataIndex === lastIndex) {
        return [arrowWidth, arrowHeight];
      }
      return options.showLinePoints ? options.pointSize : 0;
    },
    symbolRotate: (_value: number, params: { dataIndex: number }) =>
      params.dataIndex === lastIndex ? arrowRotate : 0,
    symbolOffset: (_value: number, params: { dataIndex: number }) =>
      params.dataIndex === lastIndex ? arrowOffset : [0, 0],
  };
}

/** Default insert frame — visual scale 1 at this size (matches createDefaultChartElement). */
export const CHART_VISUAL_REF_WIDTH = 420;
export const CHART_VISUAL_REF_HEIGHT = 280;

/**
 * Canva-style content scale from frame size: geometric mean of width/height ratios.
 * Compact previews skip this (see buildChartOption).
 */
export function resolveChartVisualScale(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return 1;
  }
  const scale = Math.sqrt(
    (width / CHART_VISUAL_REF_WIDTH) * (height / CHART_VISUAL_REF_HEIGHT),
  );
  return Math.min(4, Math.max(0.35, Math.round(scale * 1000) / 1000));
}

type BuildContext = {
  chart: ChartElement;
  labels: string[];
  seriesList: ResolvedSeries[];
  style: ChartSettings;
  compact: boolean;
  /** Multiplier for px visual sizes (fonts, strokes, symbols, margins). */
  scale: number;
  palette: string[];
  showTitle: boolean;
  showXAxis: boolean;
  showYAxis: boolean;
  showGrid: boolean;
  barWidth: number;
  lineWidth: number;
  baseTextStyle: { color: string; fontSize: number; fontFamily?: string };
  animationOptions: Partial<EChartsOption>;
  /** Continuous line/ripple motion for mapLines (expensive on world maps). */
  mapMotion: boolean;
  /** When false, map series skip hover hit-testing (silent). */
  mapInteractive: boolean;
};

function mergeAxisLabelStyle(
  fallback: BuildContext['baseTextStyle'],
  style?: ChartTextStyle,
): BuildContext['baseTextStyle'] {
  return {
    color: style?.color ?? fallback.color,
    fontSize: style?.fontSize ?? fallback.fontSize,
    ...(style?.fontFamily ? { fontFamily: style.fontFamily } : {}),
  };
}

/** Value-label text style with chart-scaled fallback size. */
function resolveValueLabelStyle(
  ctx: BuildContext,
  compactSize: number,
  normalSize: number,
): BuildContext['baseTextStyle'] {
  return mergeAxisLabelStyle(
    { color: '#425166', fontSize: sz(ctx, compactSize, normalSize) },
    ctx.style.valueLabelStyle,
  );
}

/** ECharts label formatter with optional prefix / unit (and % for percent stacks). */
function valueLabelAffixFormatter(
  style: ChartSettings,
  opts?: { percent?: boolean },
): string | undefined {
  const prefix = style.valueLabelPrefix ?? '';
  const unit = style.valueLabelUnit ?? '';
  if (opts?.percent) {
    return `${prefix}{c}%${unit}`;
  }
  if (!prefix && !unit) {
    return undefined;
  }
  return `${prefix}{c}${unit}`;
}

/** Format a numeric/string value with optional prefix / unit. */
function formatValueLabelWithAffix(
  value: string | number,
  style: ChartSettings,
  opts?: { percent?: boolean },
): string {
  const prefix = style.valueLabelPrefix ?? '';
  const unit = style.valueLabelUnit ?? '';
  return `${prefix}${value}${opts?.percent ? '%' : ''}${unit}`;
}

/** Scale a design-time px value by the chart frame visual scale. */
function px(ctx: BuildContext, value: number, min = 0.5): number {
  if (ctx.scale === 1) {
    return value;
  }
  return Math.max(min, Math.round(value * ctx.scale * 10) / 10);
}

/** compact vs normal design size, then apply frame scale. */
function sz(ctx: BuildContext, compactValue: number, normalValue: number, min = 0.5): number {
  return px(ctx, ctx.compact ? compactValue : normalValue, min);
}

export type BuildChartOptionExtras = {
  /** Enable mapLines trail + ripple effects. Default false. */
  mapMotion?: boolean;
  /** Enable map hover/tooltip hit-testing. Default true. */
  mapInteractive?: boolean;
};

function titleLeft(align: ChartTitleAlign): 'center' | 'right' | number {
  if (align === 'center') {
    return 'center';
  }
  if (align === 'right') {
    return 'right';
  }
  return 2;
}

function resolveTitleTextStyle(
  ctx: BuildContext,
  style?: ChartTitleStyle,
): {
  color: string;
  fontSize: number;
  fontWeight: number;
  fontFamily?: string;
} {
  return {
    color: style?.color ?? '#182231',
    fontSize: style?.fontSize ?? sz(ctx, 11, 15),
    fontWeight: style?.fontWeight ?? 800,
    ...(style?.fontFamily ? { fontFamily: style.fontFamily } : {}),
  };
}

function titleOption(ctx: BuildContext, centeredDefault: boolean) {
  if (!ctx.showTitle || !ctx.chart.title.trim()) {
    return undefined;
  }
  const align: ChartTitleAlign =
    ctx.style.titleAlign ?? (centeredDefault ? 'center' : 'left');
  const centered = align === 'center';
  return {
    text: ctx.chart.title,
    left: titleLeft(align),
    top: centered ? sz(ctx, 2, 6) : 0,
    textStyle: resolveTitleTextStyle(ctx, ctx.style.titleStyle),
  };
}

function legendOption(ctx: BuildContext, show: boolean) {
  if (!show) {
    return undefined;
  }
  const align = ctx.style.legendAlign ?? 'center';
  const vertical = ctx.style.legendVerticalAlign ?? 'bottom';
  const onTop = vertical === 'top';
  return {
    left: align,
    ...(onTop
      ? { top: ctx.showTitle ? sz(ctx, 28, 36) : 0 }
      : { bottom: 0 }),
    textStyle: mergeAxisLabelStyle(ctx.baseTextStyle, ctx.style.legendStyle),
    icon: 'circle',
    itemWidth: px(ctx, 12),
    itemHeight: px(ctx, 12),
    itemGap: px(ctx, 10),
  };
}

function baseOption(ctx: BuildContext, centered = false): EChartsOption {
  return {
    ...ctx.animationOptions,
    backgroundColor: 'transparent',
    // Convert CSS gradients in the palette; ECharts' `color` option does not
    // understand raw `linear-gradient(...)` / `radial-gradient(...)` strings.
    color: ctx.palette.map((entry) => cssColorToEchartsPaint(entry)),
    title: titleOption(ctx, centered),
  };
}

function categoryAxis(
  ctx: BuildContext,
  data: string[],
  show: boolean,
  labelStyle?: ChartTextStyle,
) {
  return {
    type: 'category' as const,
    data,
    show,
    axisLine: {
      show: ctx.style.showAxisLine ?? false,
      lineStyle: { color: '#dfe4ee', width: px(ctx, 1) },
    },
    axisLabel: mergeAxisLabelStyle(ctx.baseTextStyle, labelStyle),
    axisTick: { show: false },
  };
}

function gridLineStyle(ctx: BuildContext) {
  return {
    color: ctx.style.gridLineColor ?? '#edf1f7',
    width: px(ctx, ctx.style.gridLineWidth ?? 1),
  };
}

function valueAxis(
  ctx: BuildContext,
  extra: Record<string, unknown> = {},
  show = ctx.showYAxis,
  labelStyle?: ChartTextStyle,
) {
  return {
    type: 'value' as const,
    show,
    axisLine: {
      show: ctx.style.showAxisLine ?? false,
      lineStyle: { color: '#dfe4ee', width: px(ctx, 1) },
    },
    axisLabel: mergeAxisLabelStyle(ctx.baseTextStyle, labelStyle),
    splitLine: {
      show: ctx.showGrid,
      lineStyle: gridLineStyle(ctx),
    },
    ...extra,
  };
}

function legendOnTop(ctx: BuildContext, showLegend: boolean): boolean {
  return showLegend && (ctx.style.legendVerticalAlign ?? 'bottom') === 'top';
}

function defaultGrid(ctx: BuildContext, showLegend: boolean, horizontal = false) {
  const onTop = legendOnTop(ctx, showLegend);
  const onBottom = showLegend && !onTop;
  let top = ctx.showTitle ? sz(ctx, 34, 42) : sz(ctx, 14, 18);
  if (onTop) {
    top = ctx.showTitle ? sz(ctx, 52, 64) : sz(ctx, 34, 42);
  }
  return {
    left: px(ctx, horizontal ? 72 : 40),
    right: px(ctx, horizontal ? 28 : 18),
    top,
    bottom: px(ctx, onBottom ? 40 : 28),
    containLabel: false,
  };
}

/* ------------------------------ Bar charts ------------------------------ */

const HORIZONTAL_BAR_KINDS = new Set([
  'horizontalBar',
  'categoryHorizontalBar',
  'groupedHorizontalBar',
  'stackedHorizontalBar',
  'percentStackedHorizontalBar',
  'horizontalWaterfall',
]);

const WATERFALL_TOTAL_LABELS = new Set(['total', '合计', '总计']);

export type WaterfallDisplay = {
  labels: string[];
  values: number[];
  placeholder: number[];
};

/** Resolve Total index + reorder categories for waterfall rendering. */
export function prepareWaterfallDisplay(
  labels: string[],
  values: number[],
  position: 'left' | 'right',
): WaterfallDisplay {
  const n = Math.max(labels.length, values.length);
  if (n === 0) {
    return { labels: [], values: [], placeholder: [] };
  }

  const safeLabels = Array.from({ length: n }, (_, i) => labels[i] ?? `Item ${i + 1}`);
  const safeValues = Array.from({ length: n }, (_, i) => values[i] ?? 0);

  let totalIndex = safeLabels.findIndex((label) =>
    WATERFALL_TOTAL_LABELS.has(label.trim().toLowerCase()),
  );
  if (totalIndex < 0) {
    totalIndex = position === 'left' ? 0 : n - 1;
  }

  const totalLabel = safeLabels[totalIndex];
  const totalValue = safeValues[totalIndex];
  const partLabels = safeLabels.filter((_, i) => i !== totalIndex);
  const partValues = safeValues.filter((_, i) => i !== totalIndex);

  const orderedLabels =
    position === 'left' ? [totalLabel, ...partLabels] : [...partLabels, totalLabel];
  const orderedValues =
    position === 'left' ? [totalValue, ...partValues] : [...partValues, totalValue];

  const placeholder = new Array<number>(orderedValues.length).fill(0);
  if (position === 'left') {
    // Decomposition: Total from baseline; each part floats on the sum of following parts.
    for (let i = 1; i < orderedValues.length; i += 1) {
      let sum = 0;
      for (let j = i + 1; j < orderedValues.length; j += 1) {
        sum += orderedValues[j];
      }
      placeholder[i] = sum;
    }
  } else {
    // Build-up: parts stack from zero; Total sits on baseline.
    let running = 0;
    for (let i = 0; i < orderedValues.length - 1; i += 1) {
      placeholder[i] = running;
      running += orderedValues[i];
    }
    placeholder[orderedValues.length - 1] = 0;
  }

  return { labels: orderedLabels, values: orderedValues, placeholder };
}

function toPercentValues(seriesList: ResolvedSeries[]): ResolvedSeries[] {
  const rowCount = Math.max(...seriesList.map((entry) => entry.points.length), 0);
  const totals = Array.from({ length: rowCount }, (_, rowIndex) =>
    seriesList.reduce((sum, entry) => sum + Math.abs(entry.points[rowIndex]?.value ?? 0), 0),
  );
  return seriesList.map((entry) => ({
    ...entry,
    points: entry.points.map((point, rowIndex) => ({
      ...point,
      value: totals[rowIndex] > 0 ? Math.round((point.value / totals[rowIndex]) * 1000) / 10 : 0,
    })),
  }));
}

function buildBarOption(ctx: BuildContext): EChartsOption {
  const kind = ctx.chart.chartType;
  const horizontal = HORIZONTAL_BAR_KINDS.has(kind);
  const isCategoryColored = kind === 'categoryBar' || kind === 'categoryHorizontalBar';
  const forcePlainBar = kind === 'bar' || kind === 'horizontalBar';
  const isStacked =
    kind === 'stackedBar' ||
    kind === 'stackedHorizontalBar' ||
    kind === 'percentStackedBar' ||
    kind === 'percentStackedHorizontalBar' ||
    ((kind === 'bar' || kind === 'horizontalBar') && Boolean(ctx.style.stacked) && !forcePlainBar);
  const isPercent = kind === 'percentStackedBar' || kind === 'percentStackedHorizontalBar';

  let seriesList = ctx.seriesList;
  if (isCategoryColored) {
    seriesList = seriesList.slice(0, 1);
  }
  if (isPercent) {
    seriesList = toPercentValues(seriesList);
  }

  const showLegend = forcePlainBar ? false : (ctx.style.showLegend ?? seriesList.length > 1);
  const stack = forcePlainBar ? undefined : isStacked ? 'total' : undefined;
  const showLabels = forcePlainBar
    ? (ctx.style.showValueLabels ?? true)
    : (ctx.style.showValueLabels ?? (horizontal && !stack));
  const labelFormatter = valueLabelAffixFormatter(ctx.style, { percent: isPercent });
  const headRadius = px(ctx, ctx.style.barBorderRadius ?? 6);
  const bottomRadius = px(ctx, ctx.style.barBottomRadius ?? 2);
  const valueLabelStyle = mergeAxisLabelStyle(
    { color: '#425166', fontSize: sz(ctx, 9, 11) },
    ctx.style.valueLabelStyle,
  );
  const xLabelStyle = ctx.style.xAxisLabelStyle;
  const yLabelStyle = ctx.style.yAxisLabelStyle;
  const lineSeriesIndexes = new Set(
    kind === 'groupedBar' ? (ctx.style.lineSeriesIndexes ?? []) : [],
  );
  let stackHeadSeriesIndex = -1;
  if (stack) {
    for (let i = seriesList.length - 1; i >= 0; i--) {
      if (!lineSeriesIndexes.has(i)) {
        stackHeadSeriesIndex = i;
        break;
      }
    }
  }

  const catAxis = categoryAxis(
    ctx,
    ctx.labels,
    horizontal ? ctx.showYAxis : ctx.showXAxis,
    horizontal ? yLabelStyle : xLabelStyle,
  );
  const valAxis = valueAxis(
    ctx,
    isPercent
      ? {
          max: 100,
          axisLabel: {
            ...mergeAxisLabelStyle(ctx.baseTextStyle, horizontal ? xLabelStyle : yLabelStyle),
            formatter: '{value}%',
          },
        }
      : {},
    horizontal ? ctx.showXAxis : ctx.showYAxis,
    horizontal ? xLabelStyle : yLabelStyle,
  );

  return {
    ...baseOption(ctx),
    grid: defaultGrid(ctx, showLegend, horizontal),
    tooltip: { trigger: 'axis' },
    legend: legendOption(ctx, showLegend),
    xAxis: horizontal ? valAxis : catAxis,
    yAxis: horizontal ? catAxis : valAxis,
    series: seriesList.map((entry, index) => {
      const asLine = lineSeriesIndexes.has(index);
      // Category-colored kinds paint per data item, so the series must not
      // carry a color of its own.
      const seriesFill = isCategoryColored ? null : (entry.color ?? paletteColorAt(ctx, index));
      const seriesColor = seriesFill ? cssColorToEchartsPaint(seriesFill) : null;
      const patternScale = ctx.style.patternScale;
      const seriesDecal =
        seriesFill && !asLine
          ? chartPatternDecal(entry.pattern, seriesFill, patternScale)
          : undefined;
      if (asLine) {
        return {
          name: entry.name,
          type: 'line' as const,
          smooth: ctx.style.smooth ?? true,
          symbolSize: sz(ctx, 5, 7),
          lineStyle: {
            width: ctx.lineWidth,
            ...(seriesColor ? { color: seriesColor } : {}),
          },
          itemStyle: seriesColor ? { color: seriesColor } : undefined,
          label: showLabels
            ? {
                show: true,
                position: 'top' as const,
                color: valueLabelStyle.color,
                fontSize: valueLabelStyle.fontSize,
                ...(valueLabelStyle.fontFamily ? { fontFamily: valueLabelStyle.fontFamily } : {}),
                ...(labelFormatter ? { formatter: labelFormatter } : {}),
              }
            : undefined,
          data: toSeriesData(entry.points),
        };
      }
      return {
        name: entry.name,
        type: 'bar' as const,
        stack,
        barWidth: ctx.barWidth,
        colorBy: isCategoryColored ? ('data' as const) : ('series' as const),
        itemStyle: {
          // Stacked: only the outer tip gets head radius; bottom radius is ignored.
          borderRadius: stack
            ? index === stackHeadSeriesIndex
              ? horizontal
                ? [0, headRadius, headRadius, 0]
                : [headRadius, headRadius, 0, 0]
              : 0
            : horizontal
              ? [bottomRadius, headRadius, headRadius, bottomRadius]
              : [headRadius, headRadius, bottomRadius, bottomRadius],
          ...(seriesColor ? { color: seriesColor } : {}),
          ...(seriesDecal ? { decal: seriesDecal } : {}),
        },
        label: showLabels
          ? {
              show: true,
              position: stack ? ('inside' as const) : horizontal ? ('right' as const) : ('top' as const),
              color: stack ? '#fff' : valueLabelStyle.color,
              fontSize: valueLabelStyle.fontSize,
              ...(valueLabelStyle.fontFamily ? { fontFamily: valueLabelStyle.fontFamily } : {}),
              ...(labelFormatter ? { formatter: labelFormatter } : {}),
            }
          : undefined,
        data: toSeriesData(
          entry.points,
          isCategoryColored ? (pointIndex) => paletteColorAt(ctx, pointIndex) : undefined,
          isCategoryColored
            ? (pointIndex, color) =>
                chartPatternDecal(
                  ctx.chart.data.rowPatterns?.[pointIndex],
                  color ?? paletteColorAt(ctx, pointIndex),
                  patternScale,
                )
            : undefined,
        ),
      };
    }) as EChartsOption['series'],
  };
}

function buildWaterfallOption(ctx: BuildContext): EChartsOption {
  const kind = ctx.chart.chartType;
  const horizontal = kind === 'horizontalWaterfall';
  const position = ctx.style.waterfallTotalPosition ?? 'left';
  const primary =
    ctx.seriesList[0] ?? { name: ctx.chart.seriesLabel, color: null, pattern: null, points: [] };
  const rawValues = primary.points.map((point) => point.value);
  const display = prepareWaterfallDisplay(ctx.labels, rawValues, position);
  const showLabels = ctx.style.showValueLabels ?? true;
  const valueLabelStyle = mergeAxisLabelStyle(
    { color: '#425166', fontSize: sz(ctx, 9, 11) },
    ctx.style.valueLabelStyle,
  );
  const labelFormatter = valueLabelAffixFormatter(ctx.style);
  const xLabelStyle = ctx.style.xAxisLabelStyle;
  const yLabelStyle = ctx.style.yAxisLabelStyle;
  const seriesFill = primary.color ?? ctx.palette[0] ?? '#4285f4';
  const seriesColor = cssColorToEchartsPaint(seriesFill);
  const seriesDecal = chartPatternDecal(primary.pattern, seriesFill, ctx.style.patternScale);

  const catAxis = categoryAxis(
    ctx,
    display.labels,
    horizontal ? ctx.showYAxis : ctx.showXAxis,
    horizontal ? yLabelStyle : xLabelStyle,
  );
  const valAxis = valueAxis(
    ctx,
    {},
    horizontal ? ctx.showXAxis : ctx.showYAxis,
    horizontal ? xLabelStyle : yLabelStyle,
  );

  return {
    ...baseOption(ctx),
    grid: defaultGrid(ctx, false, horizontal),
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [params];
        const visible = list.find(
          (entry) =>
            entry &&
            typeof entry === 'object' &&
            'seriesName' in entry &&
            (entry as { seriesName?: string }).seriesName !== 'Placeholder',
        ) as { name?: string; seriesName?: string; value?: number } | undefined;
        if (!visible) {
          return '';
        }
        return `${visible.name ?? ''}<br/>${visible.seriesName ?? ''}: ${visible.value ?? ''}`;
      },
    },
    legend: { show: false },
    xAxis: horizontal ? valAxis : catAxis,
    yAxis: horizontal ? catAxis : valAxis,
    series: [
      {
        name: 'Placeholder',
        type: 'bar' as const,
        stack: 'Total',
        silent: true,
        itemStyle: {
          borderColor: 'transparent',
          color: 'transparent',
        },
        emphasis: { itemStyle: { borderColor: 'transparent', color: 'transparent' } },
        tooltip: { show: false },
        data: display.placeholder,
      },
      {
        name: primary.name,
        type: 'bar' as const,
        stack: 'Total',
        barWidth: ctx.barWidth,
        itemStyle: {
          color: seriesColor,
          borderRadius: 0,
          ...(seriesDecal ? { decal: seriesDecal } : {}),
        },
        label: showLabels
          ? {
              show: true,
              // Vertical: above the column. Horizontal (H-Waterfall): inside the bar.
              position: horizontal ? ('inside' as const) : ('top' as const),
              color: horizontal ? '#fff' : valueLabelStyle.color,
              fontSize: valueLabelStyle.fontSize,
              ...(valueLabelStyle.fontFamily ? { fontFamily: valueLabelStyle.fontFamily } : {}),
              ...(labelFormatter ? { formatter: labelFormatter } : {}),
            }
          : { show: false },
        data: display.values.map((value, index) => {
          const sourceIndex = ctx.labels.indexOf(display.labels[index]);
          const point = sourceIndex >= 0 ? primary.points[sourceIndex] : null;
          const pointColor = point?.color ?? null;
          const pointDecal = chartPatternDecal(
            point?.pattern,
            pointColor ?? seriesFill,
            ctx.style.patternScale,
          );
          return pointColor || pointDecal
            ? {
                value,
                itemStyle: {
                  ...(pointColor ? { color: cssColorToEchartsPaint(pointColor) } : {}),
                  ...(pointDecal ? { decal: pointDecal } : {}),
                },
              }
            : value;
        }),
      },
    ] as EChartsOption['series'],
  };
}

function buildDivergingBarOption(ctx: BuildContext): EChartsOption {
  const primary =
    ctx.seriesList[0] ?? { name: ctx.chart.seriesLabel, color: null, pattern: null, points: [] };
  const rightColor =
    ctx.style.divergingRightColor ?? primary.color ?? ctx.palette[0] ?? '#4285f4';
  const leftColor = ctx.style.divergingLeftColor ?? ctx.palette[3] ?? '#ea4335';
  const positiveColor = cssColorToEchartsPaint(rightColor);
  const negativeColor = cssColorToEchartsPaint(leftColor);
  const leftDecal = chartPatternDecal(
    ctx.style.divergingLeftPattern,
    leftColor,
    ctx.style.patternScale,
  );
  const rightDecal = chartPatternDecal(
    ctx.style.divergingRightPattern,
    rightColor,
    ctx.style.patternScale,
  );
  const showValueLabels = ctx.style.showValueLabels ?? true;
  const valueLabelStyle = mergeAxisLabelStyle(
    { color: '#425166', fontSize: sz(ctx, 9, 11) },
    ctx.style.valueLabelStyle,
  );
  const labelFormatter = valueLabelAffixFormatter(ctx.style) ?? '{c}';
  const categoryLabelStyle = mergeAxisLabelStyle(
    { color: '#425166', fontSize: sz(ctx, 9, 11) },
    ctx.style.yAxisLabelStyle,
  );

  const barData = primary.points.map((point) => {
    const negative = point.value < 0;
    const roleDecal = negative ? leftDecal : rightDecal;
    return {
      value: point.value,
      itemStyle: {
        color: point.color
          ? cssColorToEchartsPaint(point.color)
          : negative
            ? negativeColor
            : positiveColor,
        borderRadius: negative
          ? [px(ctx, 6), 0, 0, px(ctx, 6)]
          : [0, px(ctx, 6), px(ctx, 6), 0],
        ...(roleDecal ? { decal: roleDecal } : {}),
      },
    };
  });

  return {
    ...baseOption(ctx),
    grid: { ...defaultGrid(ctx, false, true), left: px(ctx, 28) },
    tooltip: { trigger: 'axis' },
    xAxis: valueAxis(
      ctx,
      {
        position: 'top',
        splitLine: {
          show: ctx.showGrid,
          lineStyle: { ...gridLineStyle(ctx), type: 'dashed' as const },
        },
      },
      ctx.showXAxis,
    ),
    yAxis: {
      type: 'category' as const,
      data: ctx.labels,
      show: false,
      axisLine: { show: false },
      axisLabel: { show: false },
      axisTick: { show: false },
      splitLine: { show: false },
    },
    series: [
      {
        name: primary.name,
        type: 'bar',
        barWidth: ctx.barWidth,
        label: showValueLabels
          ? {
              show: true,
              formatter: labelFormatter,
              color: valueLabelStyle.color,
              fontSize: valueLabelStyle.fontSize,
              ...(valueLabelStyle.fontFamily ? { fontFamily: valueLabelStyle.fontFamily } : {}),
            }
          : { show: false },
        data: primary.points.map((point, index) => ({
          ...barData[index],
          label: {
            // Tip of the bar: left for negative, right for positive.
            position: point.value < 0 ? ('left' as const) : ('right' as const),
          },
        })),
      },
      {
        // Overlay: category names anchored at the center (zero) axis.
        name: '__divergingCategories',
        type: 'bar',
        barGap: '-100%',
        barWidth: ctx.barWidth,
        silent: true,
        tooltip: { show: false },
        itemStyle: { color: 'transparent', borderWidth: 0 },
        label: {
          show: true,
          formatter: '{b}',
          color: categoryLabelStyle.color,
          fontSize: categoryLabelStyle.fontSize,
          ...(categoryLabelStyle.fontFamily ? { fontFamily: categoryLabelStyle.fontFamily } : {}),
        },
        data: primary.points.map((point) => ({
          value: point.value,
          label: {
            // Toward the center axis: right for negative, left for positive.
            position: point.value < 0 ? ('right' as const) : ('left' as const),
          },
        })),
      },
    ] as EChartsOption['series'],
  };
}

/* ------------------------------ Line charts ----------------------------- */

function buildLineOption(ctx: BuildContext): EChartsOption {
  const kind = ctx.chart.chartType;
  const isArea = kind === 'area' || kind === 'stackedArea';
  const isStacked = kind === 'stackedArea';
  const showLegend = ctx.style.showLegend ?? ctx.seriesList.length > 1;
  const showLinePoints = ctx.style.showLinePoints ?? true;
  const showEndArrow =
    (kind === 'line' || kind === 'multiLine') && (ctx.style.showLineEndArrow ?? false);
  const lineDashed =
    (kind === 'line' || kind === 'multiLine') && (ctx.style.lineDashed ?? false);
  const valueLabelStyle = mergeAxisLabelStyle(
    { color: '#425166', fontSize: sz(ctx, 9, 11) },
    ctx.style.valueLabelStyle,
  );
  const labelFormatter = valueLabelAffixFormatter(ctx.style);
  const xLabelStyle = ctx.style.xAxisLabelStyle;
  const yLabelStyle = ctx.style.yAxisLabelStyle;
  const pointSize = sz(ctx, 5, 7);
  const arrowSize = Math.max(sz(ctx, 10, 14), ctx.lineWidth * 3);
  const pinSize = sz(ctx, 42, 56);
  const hasMarkPoints = ctx.seriesList.some((entry) =>
    entry.points.some((point) => point.marked),
  );
  const grid = defaultGrid(ctx, showLegend);
  // Pin tip sits on the data point; body extends up/out and gets clipped otherwise.
  if (hasMarkPoints) {
    grid.top += Math.ceil(pinSize * 0.9);
    grid.left += Math.ceil(pinSize * 0.45);
    grid.right += Math.ceil(pinSize * 0.45);
  }
  const valueSpan = lineChartValueSpan(ctx.seriesList);
  const smooth = ctx.style.smooth ?? true;

  return {
    ...baseOption(ctx),
    grid,
    tooltip: { trigger: 'axis' },
    legend: legendOption(ctx, showLegend),
    xAxis: {
      ...categoryAxis(ctx, ctx.labels, ctx.showXAxis, xLabelStyle),
      boundaryGap: !isArea,
    },
    yAxis: valueAxis(ctx, {}, ctx.showYAxis, yLabelStyle),
    series: ctx.seriesList.map((entry, seriesIndex) => {
      const resolvedColor = entry.color ?? paletteColorAt(ctx, seriesIndex);
      const seriesColor = cssColorToEchartsPaint(resolvedColor);
      const markData = entry.points
        .map((point, index) => {
          if (!point.marked) {
            return null;
          }
          const label = ctx.labels[index] ?? String(index);
          const pinColor = point.markColor ?? resolvedColor;
          return {
            name: label,
            coord: [label, point.value] as [string, number],
            value: point.value,
            itemStyle: { color: cssColorToEchartsPaint(pinColor) },
            label: { show: true, formatter: labelFormatter ?? '{c}' },
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      return {
        name: entry.name,
        type: 'line',
        smooth: ctx.style.smooth ?? true,
        stack: isStacked ? 'total' : undefined,
        // Allow pin overflow into the extra grid padding.
        ...(markData.length > 0 ? { clip: false } : {}),
        showSymbol: showLinePoints || showEndArrow,
        ...(showEndArrow && entry.points.length >= 2
          ? lineEndArrowSymbolCallbacks(entry, ctx, grid, {
              arrowSize,
              pointSize,
              showLinePoints,
              valueSpan,
              smooth,
            })
          : { symbolSize: showLinePoints ? pointSize : 0 }),
        lineStyle: {
          width: ctx.lineWidth,
          ...(lineDashed ? { type: 'dashed' as const } : {}),
          ...(showEndArrow ? { cap: 'butt' as const } : {}),
          color: seriesColor,
        },
        ...(isArea
          ? { areaStyle: { opacity: isStacked ? 0.6 : 0.28, color: seriesColor } }
          : {}),
        itemStyle: { color: seriesColor },
        label: ctx.style.showValueLabels
          ? {
              show: true,
              position: 'top' as const,
              color: valueLabelStyle.color,
              fontSize: valueLabelStyle.fontSize,
              ...(valueLabelStyle.fontFamily ? { fontFamily: valueLabelStyle.fontFamily } : {}),
              ...(labelFormatter ? { formatter: labelFormatter } : {}),
            }
          : undefined,
        data: toSeriesData(entry.points),
        ...(markData.length > 0
          ? {
              markPoint: {
                symbol: 'pin',
                symbolSize: pinSize,
                label: {
                  show: true,
                  color: '#ffffff',
                  fontSize: sz(ctx, 10, 12),
                },
                data: markData,
              },
            }
          : {}),
      };
    }) as EChartsOption['series'],
  };
}

/* ------------------------------- Pie charts ----------------------------- */

function singleValueItems(ctx: BuildContext) {
  const valueIndex = ctx.chart.valueSeriesIndex ?? 0;
  const primary =
    ctx.seriesList[valueIndex] ??
    ctx.seriesList[0] ??
    ({
      name: ctx.chart.seriesLabel,
      color: null,
      pattern: null,
      points: [],
    } satisfies ResolvedSeries);
  return {
    primary,
    items: ctx.labels.map((label, index) => {
      const point = primary.points[index];
      const fill = point?.color ?? paletteColorAt(ctx, index);
      const decal = chartPatternDecal(point?.pattern, fill, ctx.style.patternScale);
      return {
        name: label,
        value: point?.value ?? 0,
        itemStyle: {
          color: cssColorToEchartsPaint(fill),
          ...(decal ? { decal } : {}),
        },
      };
    }),
  };
}

/**
 * Size the half-donut from the element frame so the arc fills width/height
 * instead of sitting in a full-circle slot with empty bands on top/sides.
 */
function halfDonutGeometry(
  width: number,
  height: number,
  showLegend: boolean,
  compact: boolean,
  showLabels: boolean,
  scale: number,
  legendOnTopEdge = false,
): { center: [number, number]; radius: [number, number] } {
  const s = (n: number) => (scale === 1 ? n : Math.max(0.5, Math.round(n * scale * 10) / 10));
  const legendH = s(showLegend ? (compact ? 20 : 26) : 4);
  const topPad = s(showLabels ? (compact ? 12 : 18) : compact ? 6 : 10) + (legendOnTopEdge ? legendH : 0);
  const bottomLegend = showLegend && !legendOnTopEdge ? legendH : s(4);
  const sidePad = s(showLabels ? (compact ? 24 : 36) : compact ? 8 : 12);
  const maxRByWidth = Math.max(s(16), (width - sidePad * 2) / 2);
  const maxRByHeight = Math.max(s(16), height - bottomLegend - topPad);
  const outer = Math.min(maxRByWidth, maxRByHeight);
  const inner = outer * 0.67;
  // Prefer flat edge just above the bottom legend; clamp so the arc peak keeps topPad.
  const cy = Math.min(height - bottomLegend, topPad + outer);
  return {
    center: [width / 2, cy],
    radius: [inner, outer],
  };
}

function buildPieOption(ctx: BuildContext): EChartsOption {
  const kind = ctx.chart.chartType;
  const { primary, items } = singleValueItems(ctx);
  const showLegend = ctx.style.showLegend ?? true;
  const isHalf = kind === 'halfDonut';
  const showLabels = ctx.style.showValueLabels ?? true;
  const valueLabelStyle = mergeAxisLabelStyle(
    { color: '#425166', fontSize: sz(ctx, 9, 11) },
    ctx.style.valueLabelStyle,
  );
  const halfGeometry = isHalf
    ? halfDonutGeometry(
        ctx.chart.width,
        ctx.chart.height,
        showLegend,
        ctx.compact,
        showLabels,
        ctx.scale,
        legendOnTop(ctx, showLegend),
      )
    : null;
  const radius =
    kind === 'pie'
      ? (ctx.compact ? '62%' : '68%')
      : kind === 'donut'
        ? ctx.compact
          ? ['48%', '70%']
          : ['52%', '76%']
        : isHalf && halfGeometry
          ? halfGeometry.radius
          : ctx.compact
            ? ['20%', '68%']
            : ['24%', '72%'];

  return {
    ...baseOption(ctx, true),
    tooltip: { trigger: 'item' },
    legend: legendOption(ctx, showLegend),
    series: [
      {
        name: primary.name,
        type: 'pie',
        radius,
        center: halfGeometry
          ? halfGeometry.center
          : (['50%', ctx.compact ? '48%' : '50%'] as [string, string]),
        ...(isHalf ? { startAngle: 180, endAngle: 360 } : {}),
        roseType: kind === 'rose' ? ('radius' as const) : undefined,
        padAngle: ctx.style.padAngle ?? 0,
        itemStyle: {
          borderRadius: px(ctx, ctx.style.borderRadius ?? (kind === 'pie' ? 4 : 8)),
        },
        label: {
          show: showLabels,
          color: valueLabelStyle.color,
          fontSize: valueLabelStyle.fontSize,
          ...(valueLabelStyle.fontFamily ? { fontFamily: valueLabelStyle.fontFamily } : {}),
        },
        labelLine: {
          lineStyle: { color: valueLabelStyle.color },
        },
        data: items,
      },
    ] as EChartsOption['series'],
  };
}

/* ----------------------------- Scatter charts --------------------------- */

type XyPoint = [number, number];

function scatterXValues(labels: string[]): number[] {
  const numeric = labels.map((label) => Number(label));
  const allNumeric = numeric.length > 0 && numeric.every((value) => Number.isFinite(value));
  return allNumeric ? numeric : labels.map((_, index) => index + 1);
}

function linearFit(points: XyPoint[]): (x: number) => number {
  const n = points.length;
  const sx = points.reduce((sum, [x]) => sum + x, 0);
  const sy = points.reduce((sum, [, y]) => sum + y, 0);
  const sxx = points.reduce((sum, [x]) => sum + x * x, 0);
  const sxy = points.reduce((sum, [x, y]) => sum + x * y, 0);
  const denom = n * sxx - sx * sx;
  const slope = denom === 0 ? 0 : (n * sxy - sx * sy) / denom;
  const intercept = n === 0 ? 0 : (sy - slope * sx) / n;
  return (x) => slope * x + intercept;
}

function exponentialFit(points: XyPoint[]): (x: number) => number {
  const usable = points.filter(([, y]) => y > 0);
  if (usable.length < 2) {
    return linearFit(points);
  }
  const logFit = linearFit(usable.map(([x, y]) => [x, Math.log(y)] as XyPoint));
  return (x) => Math.exp(logFit(x));
}

/** Least-squares polynomial fit (degree 2/3) via Gaussian elimination. */
function polynomialFit(points: XyPoint[], degree = 2): (x: number) => number {
  const terms = degree + 1;
  if (points.length < terms) {
    return linearFit(points);
  }
  const matrix: number[][] = Array.from({ length: terms }, () => Array(terms + 1).fill(0));
  for (let row = 0; row < terms; row += 1) {
    for (let col = 0; col < terms; col += 1) {
      matrix[row][col] = points.reduce((sum, [x]) => sum + x ** (row + col), 0);
    }
    matrix[row][terms] = points.reduce((sum, [x, y]) => sum + y * x ** row, 0);
  }
  for (let pivot = 0; pivot < terms; pivot += 1) {
    let best = pivot;
    for (let row = pivot + 1; row < terms; row += 1) {
      if (Math.abs(matrix[row][pivot]) > Math.abs(matrix[best][pivot])) {
        best = row;
      }
    }
    [matrix[pivot], matrix[best]] = [matrix[best], matrix[pivot]];
    if (Math.abs(matrix[pivot][pivot]) < 1e-12) {
      return linearFit(points);
    }
    for (let row = pivot + 1; row < terms; row += 1) {
      const factor = matrix[row][pivot] / matrix[pivot][pivot];
      for (let col = pivot; col <= terms; col += 1) {
        matrix[row][col] -= factor * matrix[pivot][col];
      }
    }
  }
  const coeffs = Array(terms).fill(0);
  for (let row = terms - 1; row >= 0; row -= 1) {
    let sum = matrix[row][terms];
    for (let col = row + 1; col < terms; col += 1) {
      sum -= matrix[row][col] * coeffs[col];
    }
    coeffs[row] = sum / matrix[row][row];
  }
  return (x) => coeffs.reduce((sum, coeff, power) => sum + coeff * x ** power, 0);
}

function buildScatterOption(ctx: BuildContext): EChartsOption {
  const kind = ctx.chart.chartType;
  const xValues = scatterXValues(ctx.labels);
  const showLabels = ctx.style.showValueLabels ?? false;
  const valueLabelStyle = mergeAxisLabelStyle(
    { color: '#425166', fontSize: sz(ctx, 9, 11) },
    ctx.style.valueLabelStyle,
  );
  const xLabelStyle = ctx.style.xAxisLabelStyle;
  const yLabelStyle = ctx.style.yAxisLabelStyle;
  const labelConfig = showLabels
    ? {
        show: true,
        position: 'top' as const,
        formatter: (params: { value?: number | number[] }) => {
          const value = params.value;
          const y = Array.isArray(value) ? value[1] : value;
          return y == null ? '' : formatValueLabelWithAffix(y, ctx.style);
        },
        color: valueLabelStyle.color,
        fontSize: valueLabelStyle.fontSize,
        ...(valueLabelStyle.fontFamily ? { fontFamily: valueLabelStyle.fontFamily } : {}),
      }
    : undefined;

  if (kind === 'bubble') {
    const showLegend = ctx.style.showLegend ?? true;
    const bubbleMax = Math.max(
      1,
      ...ctx.seriesList.flatMap((entry) => entry.points.map((point) => Math.abs(point.value))),
    );
    return {
      ...baseOption(ctx),
      grid: {
        ...defaultGrid(ctx, showLegend),
        // Extra inset so large edge bubbles are not clipped by the frame.
        left: px(ctx, 48),
        right: px(ctx, 40),
      },
      tooltip: { trigger: 'item' },
      legend: legendOption(ctx, showLegend),
      xAxis: valueAxis(ctx, { scale: true }, ctx.showXAxis, xLabelStyle),
      yAxis: valueAxis(ctx, { scale: true }, ctx.showYAxis, yLabelStyle),
      series: ctx.seriesList.map((entry, seriesIndex) => {
        const seriesColor =
          entry.color ?? ctx.palette[seriesIndex % ctx.palette.length] ?? '#4285f4';
        const points: XyPoint[] = entry.points.map((point, index) => [
          xValues[index] ?? index + 1,
          point.value,
        ]);
        return {
          name: entry.name,
          type: 'scatter' as const,
          symbolSize: (value: number | number[]) => {
            const y = Array.isArray(value) ? (value[1] ?? 0) : (value ?? 0);
            return sz(ctx, 10, 12) + Math.round((Math.abs(y) / bubbleMax) * sz(ctx, 22, 36));
          },
          itemStyle: {
            opacity: 0.7,
            color: cssColorToEchartsPaint(seriesColor),
          },
          label: labelConfig,
          data: points,
        };
      }) as EChartsOption['series'],
    };
  }

  const primary =
    ctx.seriesList[0] ?? { name: ctx.chart.seriesLabel, color: null, pattern: null, points: [] };
  const points: XyPoint[] = primary.points.map((point, index) => [
    xValues[index] ?? index + 1,
    point.value,
  ]);

  let fit: ((x: number) => number) | null = null;
  let fitName = '';
  if (kind === 'scatterLinear') {
    fit = linearFit(points);
    fitName = 'Linear fit';
  } else if (kind === 'scatterExponential') {
    fit = exponentialFit(points);
    fitName = 'Exponential fit';
  } else if (kind === 'scatterPolynomial') {
    fit = polynomialFit(points, 2);
    fitName = 'Polynomial fit';
  }

  let fitLine: XyPoint[] = [];
  if (fit && points.length > 1) {
    const xs = points.map(([x]) => x);
    const min = Math.min(...xs);
    const max = Math.max(...xs);
    const steps = 40;
    fitLine = Array.from({ length: steps + 1 }, (_, index) => {
      const x = min + ((max - min) * index) / steps;
      return [x, fit(x)] as XyPoint;
    });
  }

  return {
    ...baseOption(ctx),
    grid: defaultGrid(ctx, false),
    tooltip: { trigger: 'item' },
    legend: undefined,
    xAxis: valueAxis(ctx, { scale: true }, ctx.showXAxis, xLabelStyle),
    yAxis: valueAxis(ctx, { scale: true }, ctx.showYAxis, yLabelStyle),
    series: [
      {
        name: primary.name,
        type: 'scatter',
        symbolSize:
          kind === 'scatter'
            ? px(ctx, ctx.style.symbolSize ?? 12)
            : sz(ctx, 8, 12),
        itemStyle: {
          opacity: 0.85,
          ...(primary.color ? { color: cssColorToEchartsPaint(primary.color) } : {}),
        },
        label: labelConfig,
        data: points,
      },
      ...(fitLine.length > 0
        ? [
            {
              name: fitName,
              type: 'line' as const,
              smooth: true,
              showSymbol: false,
              lineStyle: { width: ctx.lineWidth, type: 'dashed' as const },
              color: cssColorToEchartsPaint(ctx.palette[1] ?? '#34a853'),
              data: fitLine,
            },
          ]
        : []),
    ] as EChartsOption['series'],
  };
}

/* ----------------------------- Heatmap charts --------------------------- */

function heatColorRange(ctx: BuildContext): string[] {
  return [
    ctx.style.visualMapMinColor ?? '#eef3fd',
    ctx.style.visualMapMaxColor ?? ctx.palette[0] ?? '#4285f4',
  ];
}

function buildHeatmapOption(ctx: BuildContext): EChartsOption {
  const values: [number, number, number][] = [];
  let max = 0;
  ctx.seriesList.forEach((entry, yIndex) => {
    entry.points.forEach((point, xIndex) => {
      values.push([xIndex, yIndex, point.value]);
      max = Math.max(max, point.value);
    });
  });
  const scaleMax = Math.max(max, 1);
  const xLabelStyle = ctx.style.xAxisLabelStyle;
  const yLabelStyle = ctx.style.yAxisLabelStyle;
  const showVisualMap = ctx.style.showVisualMap ?? true;
  const visualMapOrient = ctx.style.visualMapOrient ?? 'horizontal';
  const horizontal = visualMapOrient === 'horizontal';

  return {
    ...baseOption(ctx),
    grid: {
      ...defaultGrid(ctx, false),
      left: 64,
      right: showVisualMap && !horizontal ? 72 : px(ctx, 18),
      // Leave room under the plot so the color scale is not cramped against cells.
      bottom: showVisualMap && horizontal ? 88 : 28,
    },
    tooltip: { position: 'top' },
    xAxis: {
      ...categoryAxis(ctx, ctx.labels, ctx.showXAxis, xLabelStyle),
      splitArea: { show: true },
    },
    yAxis: {
      ...categoryAxis(
        ctx,
        ctx.seriesList.map((entry) => entry.name),
        ctx.showYAxis,
        yLabelStyle,
      ),
      splitArea: { show: true },
    },
    visualMap: {
      show: showVisualMap,
      min: 0,
      max: scaleMax,
      calculable: false,
      orient: visualMapOrient,
      left: horizontal ? 'center' : undefined,
      right: horizontal ? undefined : 0,
      bottom: horizontal ? 0 : 'center',
      itemWidth: horizontal ? undefined : px(ctx, 12),
      itemHeight: sz(ctx, 60, 90),
      text: [String(scaleMax), '0'],
      textStyle: ctx.baseTextStyle,
      inRange: { color: heatColorRange(ctx) },
    },
    series: [
      {
        name: ctx.chart.seriesLabel,
        type: 'heatmap',
        label: {
          show: ctx.style.showValueLabels ?? !ctx.compact,
          fontSize: sz(ctx, 8, 10),
        },
        data: values,
      },
    ] as EChartsOption['series'],
  };
}

function buildCalendarHeatmapOption(ctx: BuildContext): EChartsOption {
  const vertical = ctx.chart.chartType === 'verticalCalendarHeatmap';
  const primary =
    ctx.seriesList[0] ?? { name: ctx.chart.seriesLabel, color: null, pattern: null, points: [] };
  const data: [string, number][] = [];
  let max = 0;
  ctx.labels.forEach((label, index) => {
    const date = label.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return;
    }
    const value = primary.points[index]?.value ?? 0;
    data.push([date, value]);
    max = Math.max(max, value);
  });

  const dates = data.map(([date]) => date).sort();
  const range =
    dates.length > 0 ? [dates[0], dates[dates.length - 1]] : ['2026-01-01', '2026-03-31'];
  const scaleMax = Math.max(max, 1);
  const showVisualMap = ctx.style.showVisualMap ?? true;
  const visualMapOrient = ctx.style.visualMapOrient ?? 'horizontal';
  const horizontalScale = visualMapOrient === 'horizontal';

  return {
    ...baseOption(ctx, true),
    tooltip: { position: 'top' },
    visualMap: {
      show: showVisualMap,
      min: 0,
      max: scaleMax,
      calculable: false,
      orient: visualMapOrient,
      left: horizontalScale ? 'center' : undefined,
      right: horizontalScale ? undefined : 0,
      bottom: horizontalScale ? 0 : 'center',
      itemWidth: horizontalScale ? undefined : px(ctx, 12),
      itemHeight: sz(ctx, 60, 90),
      text: [String(scaleMax), '0'],
      textStyle: ctx.baseTextStyle,
      inRange: { color: heatColorRange(ctx) },
    },
    calendar: {
      orient: vertical ? 'vertical' : 'horizontal',
      range,
      top: vertical ? (ctx.showTitle ? 72 : 44) : ctx.showTitle ? 64 : 40,
      left: vertical ? 'center' : 46,
      right: showVisualMap && !horizontalScale ? 72 : vertical ? undefined : 16,
      bottom: showVisualMap && horizontalScale ? 72 : 16,
      cellSize: ['auto', 'auto'],
      dayLabel: { ...ctx.baseTextStyle, firstDay: 1 },
      monthLabel: ctx.baseTextStyle,
      yearLabel: { show: false },
      itemStyle: { borderWidth: 2, borderColor: '#ffffff' },
      splitLine: { show: false, lineStyle: { color: '#dfe4ee', width: px(ctx, 1) } },
    },
    series: [
      {
        name: primary.name,
        type: 'heatmap',
        coordinateSystem: 'calendar',
        data,
      },
    ] as EChartsOption['series'],
  };
}

/* --------------------------- Relationship charts ------------------------ */

type EdgeList = {
  nodes: string[];
  links: { source: string; target: string; value: number; color: string | null }[];
};

/** Prefer edgeTargets rows (source/target/value); fall back to adjacency matrix. */
function resolveEdges(ctx: BuildContext): EdgeList {
  const edgeTargets = ctx.chart.data.edgeTargets;
  if (edgeTargets) {
    const nodes: string[] = [];
    const seen = new Set<string>();
    const pushNode = (name: string) => {
      const trimmed = name.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        nodes.push(trimmed);
      }
    };
    const valueSeries = ctx.chart.data.series[0];
    const links: EdgeList['links'] = [];
    ctx.chart.data.xAxis.forEach((fromLabel, index) => {
      const source = fromLabel.trim();
      const target = (edgeTargets[index] ?? '').trim();
      const value = valueSeries?.data[index] ?? 0;
      pushNode(source);
      pushNode(target);
      if (source && target && source !== target && value > 0) {
        links.push({
          source,
          target,
          value,
          color: valueSeries?.pointColors?.[index] ?? null,
        });
      }
    });
    return { nodes, links };
  }

  const nodes: string[] = [];
  const seen = new Set<string>();
  const pushNode = (name: string) => {
    const trimmed = name.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      nodes.push(trimmed);
    }
  };
  ctx.labels.forEach(pushNode);
  ctx.seriesList.forEach((entry) => pushNode(entry.name));

  const links: EdgeList['links'] = [];
  ctx.seriesList.forEach((entry, seriesIndex) => {
    const rawSeries = ctx.chart.data.series[seriesIndex];
    entry.points.forEach((point, rowIndex) => {
      const source = ctx.labels[rowIndex]?.trim();
      const target = entry.name.trim();
      if (source && target && source !== target && point.value > 0) {
        links.push({
          source,
          target,
          value: point.value,
          color: rawSeries?.pointColors?.[rowIndex] ?? null,
        });
      }
    });
  });
  return { nodes, links };
}

/**
 * Node colors from the data table.
 * Edge list: row color paints the source node (later rows win on overlap).
 * Adjacency matrix: column color, then row color wins on overlap.
 */
function resolveGraphNodeColors(ctx: BuildContext): Map<string, string> {
  const colors = new Map<string, string>();
  if (ctx.chart.data.edgeTargets) {
    ctx.labels.forEach((label, index) => {
      const name = label.trim();
      const rowColor = ctx.chart.data.rowColors?.[index];
      if (name && rowColor) {
        colors.set(name, rowColor);
      }
    });
    return colors;
  }
  ctx.chart.data.series.forEach((entry) => {
    const name = entry.name.trim();
    if (name && entry.color) {
      colors.set(name, entry.color);
    }
  });
  ctx.labels.forEach((label, index) => {
    const name = label.trim();
    const rowColor = ctx.chart.data.rowColors?.[index];
    if (name && rowColor) {
      colors.set(name, rowColor);
    }
  });
  return colors;
}

/** mapLines: prefer edgeTargets (From/To rows); fall back to adjacency matrix. */
function resolveMapLineLinks(ctx: BuildContext): EdgeList['links'] {
  const edgeTargets = ctx.chart.data.edgeTargets;
  if (edgeTargets) {
    const links: EdgeList['links'] = [];
    ctx.chart.data.xAxis.forEach((fromLabel, index) => {
      const source = fromLabel.trim();
      const target = (edgeTargets[index] ?? '').trim();
      if (source && target && source !== target) {
        links.push({ source, target, value: 1, color: null });
      }
    });
    return links;
  }
  return resolveEdges(ctx).links;
}

/**
 * Circular layout places nodes in data order around the ring.
 * Group same colors into contiguous arcs so the ring reads as color blocks.
 */
function orderNodesByColor(nodes: string[], colorByName: Map<string, string>): string[] {
  const groups = new Map<string, string[]>();
  const colorOrder: string[] = [];
  for (const name of nodes) {
    const color = colorByName.get(name) ?? '';
    if (!groups.has(color)) {
      colorOrder.push(color);
      groups.set(color, []);
    }
    groups.get(color)!.push(name);
  }
  return colorOrder.flatMap((color) => groups.get(color) ?? []);
}

function buildGraphOption(ctx: BuildContext): EChartsOption {
  const circular = ctx.chart.chartType === 'circularGraph';
  const { nodes, links } = resolveEdges(ctx);
  const nodeColors = resolveGraphNodeColors(ctx);
  const weight = new Map<string, number>();
  links.forEach((link) => {
    weight.set(link.source, (weight.get(link.source) ?? 0) + link.value);
    weight.set(link.target, (weight.get(link.target) ?? 0) + link.value);
  });
  const maxWeight = Math.max(...weight.values(), 1);
  const colorByName = new Map(
    nodes.map((name, index) => [
      name,
      nodeColors.get(name) ?? ctx.palette[index % ctx.palette.length],
    ]),
  );
  const displayNodes = circular ? orderNodesByColor(nodes, colorByName) : nodes;
  const staticPositions = circular ? null : computeStaticGraphPositions(nodes, links);
  const valueLabelStyle = resolveValueLabelStyle(ctx, 9, 11);

  return {
    ...baseOption(ctx, true),
    ...(circular
      ? {}
      : { animation: false, animationDuration: 0, animationDurationUpdate: 0 }),
    tooltip: {},
    series: [
      {
        name: ctx.chart.seriesLabel,
        type: 'graph',
        // Basic Relationship: bake force positions once (layout none) like ECharts demos.
        layout: circular ? 'circular' : 'none',
        ...(circular ? { circular: { rotateLabel: true } } : {}),
        top: ctx.showTitle
          ? sz(ctx, circular ? 48 : 36, circular ? 64 : 52)
          : px(ctx, circular ? 36 : 28),
        bottom: px(ctx, circular ? 36 : 28),
        left: px(ctx, circular ? 48 : 36),
        right: px(ctx, circular ? 48 : 36),
        roam: false,
        label: {
          show: ctx.style.showValueLabels ?? true,
          color: valueLabelStyle.color,
          fontSize: valueLabelStyle.fontSize,
          ...(valueLabelStyle.fontFamily ? { fontFamily: valueLabelStyle.fontFamily } : {}),
          ...(circular ? {} : { distance: px(ctx, 6) }),
        },
        lineStyle: { curveness: 0.3, opacity: 0.65 },
        edgeSymbol: ['none', 'arrow'],
        edgeSymbolSize: px(ctx, 6),
        data: displayNodes.map((name) => {
          // Circular layout pins every node on one ring — keep disks small so neighbors
          // don't visually collide (canvas zoom scales the whole series uniformly).
          const symbolSize = circular
            ? sz(ctx, 8, 10) + Math.round(((weight.get(name) ?? 1) / maxWeight) * sz(ctx, 6, 8))
            : sz(ctx, 8, 9) + Math.round(((weight.get(name) ?? 1) / maxWeight) * sz(ctx, 10, 16));
          const point = staticPositions?.get(name);
          const color = colorByName.get(name) ?? ctx.palette[0]!;
          return {
            name,
            symbolSize,
            ...(point ? { x: point.x, y: point.y } : {}),
            itemStyle: { color: cssColorToEchartsPaint(color) },
          };
        }),
        links: links.map((link) => {
          const edgeColor = link.color ?? colorByName.get(link.source) ?? ctx.palette[0]!;
          return {
            source: link.source,
            target: link.target,
            value: link.value,
            lineStyle: {
              width: px(ctx, 1 + Math.log(link.value + 1)),
              color: cssColorToEchartsPaint(edgeColor),
            },
          };
        }),
      },
    ] as EChartsOption['series'],
  };
}

function buildSankeyOption(ctx: BuildContext): EChartsOption {
  const vertical = ctx.chart.chartType === 'verticalSankey';
  const { nodes, links } = resolveEdges(ctx);
  const nodeColors = resolveGraphNodeColors(ctx);
  const valueLabelStyle = resolveValueLabelStyle(ctx, 9, 11);

  return {
    ...baseOption(ctx, true),
    tooltip: { trigger: 'item', triggerOn: 'mousemove' },
    series: [
      {
        name: ctx.chart.seriesLabel,
        type: 'sankey',
        orient: vertical ? 'vertical' : 'horizontal',
        top: ctx.showTitle ? sz(ctx, 30, 44) : px(ctx, 16),
        left: vertical ? px(ctx, 36) : px(ctx, 56),
        right: vertical ? px(ctx, 36) : px(ctx, 88),
        bottom: vertical ? px(ctx, 48) : px(ctx, 16),
        nodeGap: 10,
        ...(vertical ? {} : { nodeWidth: px(ctx, 14) }),
        emphasis: { focus: 'adjacency' },
        label: {
          show: ctx.style.showValueLabels ?? true,
          color: valueLabelStyle.color,
          fontSize: valueLabelStyle.fontSize,
          ...(valueLabelStyle.fontFamily ? { fontFamily: valueLabelStyle.fontFamily } : {}),
          ...(vertical ? { position: 'top' as const } : {}),
        },
        lineStyle: { color: 'gradient', curveness: 0.5, opacity: 0.35 },
        data: nodes.map((name, index) => {
          const color = nodeColors.get(name) ?? ctx.palette[index % ctx.palette.length];
          return {
            name,
            itemStyle: { color: cssColorToEchartsPaint(color) },
          };
        }),
        links: links.map((link) => ({
          source: link.source,
          target: link.target,
          value: link.value,
          ...(link.color
            ? { lineStyle: { color: cssColorToEchartsPaint(link.color) } }
            : {}),
        })),
      },
    ] as EChartsOption['series'],
  };
}

/* ------------------------------ Tree charts ----------------------------- */

type TreeNode = {
  name: string;
  value?: number;
  children?: TreeNode[];
  itemStyle?: { color: ReturnType<typeof cssColorToEchartsPaint> };
};

function countHierarchyLeaves(nodes: TreeNode[]): number {
  let count = 0;
  const walk = (node: TreeNode) => {
    if (!node.children || node.children.length === 0) {
      count += 1;
      return;
    }
    node.children.forEach(walk);
  };
  nodes.forEach(walk);
  return Math.max(count, 1);
}

/**
 * Treemap: leaves that share the same parent get the same palette color.
 * Explicit leaf itemStyle.color (from data-table point/row colors) is kept as override.
 */
function applyTreemapSiblingLeafColors(nodes: TreeNode[], palette: string[]): void {
  const groupColor = new Map<string, string>();
  let nextIndex = 0;

  const walk = (node: TreeNode, parentPath: string) => {
    if (!node.children || node.children.length === 0) {
      if (node.itemStyle?.color != null) {
        return;
      }
      let color = groupColor.get(parentPath);
      if (!color) {
        color = palette[nextIndex % Math.max(palette.length, 1)] ?? '#0d9488';
        nextIndex += 1;
        groupColor.set(parentPath, color);
      }
      node.itemStyle = { color: cssColorToEchartsPaint(color) };
      return;
    }
    const path = parentPath ? `${parentPath}/${node.name}` : node.name;
    node.children.forEach((child) => walk(child, path));
  };

  nodes.forEach((node) => walk(node, ''));
}

const SUNBURST_ROOT_COLOR = '#e5e7eb';
const SUNBURST_FADE_STEP = 0.18;
const SUNBURST_FADE_MAX = 0.72;

/** Level-2 group names (children of level-1 roots), in first-appearance order. */
function collectSunburstGroups(roots: TreeNode[]): string[] {
  const names: string[] = [];
  roots.forEach((root) => {
    (root.children ?? []).forEach((child) => {
      if (!names.includes(child.name)) {
        names.push(child.name);
      }
    });
  });
  return names;
}

/**
 * Color a sunburst hierarchy per the chosen mode. Nodes that already carry an
 * explicit itemStyle.color (data-table cell colors) are left untouched.
 * - `level`: one color per depth (index 0 = innermost), palette fallback.
 * - `group`: level-2 groups get a base color; descendants fade lighter with depth.
 */
function applySunburstColors(roots: TreeNode[], ctx: BuildContext): void {
  const mode =
    ctx.style.sunburstColorMode ??
    (ctx.chart.chartType === 'sunburstLevel' ? 'level' : 'group');
  const palette = ctx.palette.length > 0 ? ctx.palette : ['#14b8a6'];
  const paint = (node: TreeNode, color: string) => {
    if (node.itemStyle?.color == null) {
      node.itemStyle = { color: cssColorToEchartsPaint(color) };
    }
  };

  if (mode === 'level') {
    const levelColors = ctx.style.sunburstLevelColors ?? [];
    const walk = (node: TreeNode, depth: number) => {
      paint(node, levelColors[depth] ?? palette[depth % palette.length]);
      (node.children ?? []).forEach((child) => walk(child, depth + 1));
    };
    roots.forEach((root) => walk(root, 0));
    return;
  }

  const groupColors = ctx.style.sunburstGroupColors ?? {};
  const groupNames = collectSunburstGroups(roots);
  const walk = (node: TreeNode, depth: number, base: string | null) => {
    let nodeBase = base;
    if (depth === 0) {
      paint(node, SUNBURST_ROOT_COLOR);
    } else if (depth === 1) {
      const index = groupNames.indexOf(node.name);
      nodeBase = groupColors[node.name] ?? palette[(index < 0 ? 0 : index) % palette.length];
      paint(node, nodeBase);
    } else if (nodeBase) {
      const amount = Math.min(SUNBURST_FADE_MAX, SUNBURST_FADE_STEP * (depth - 1));
      paint(node, lightenColor(nodeBase, amount));
    }
    (node.children ?? []).forEach((child) => walk(child, depth + 1, nodeBase));
  };
  roots.forEach((root) => walk(root, 0, null));
}

/** Category cells hold "/"-separated paths; values attach to leaf nodes. */
function buildHierarchy(ctx: BuildContext): TreeNode[] {
  const primary =
    ctx.seriesList[0] ?? { name: ctx.chart.seriesLabel, color: null, pattern: null, points: [] };
  const root: TreeNode = { name: '', children: [] };
  ctx.labels.forEach((path, index) => {
    const parts = path
      .split('/')
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length === 0) {
      return;
    }
    let node = root;
    for (const part of parts) {
      node.children ??= [];
      let child = node.children.find((candidate) => candidate.name === part);
      if (!child) {
        child = { name: part };
        node.children.push(child);
      }
      node = child;
    }
    node.value = (node.value ?? 0) + (primary.points[index]?.value ?? 0);
    const leafColor = primary.points[index]?.color;
    if (leafColor) {
      node.itemStyle = { color: cssColorToEchartsPaint(leafColor) };
    }
  });
  return root.children ?? [];
}

function buildSunburstOption(ctx: BuildContext): EChartsOption {
  const roots = buildHierarchy(ctx);
  const data: TreeNode[] =
    roots.length === 1 ? roots : [{ name: ctx.chart.seriesLabel || 'Root', children: roots }];
  const hierarchy = roots.length > 0 ? roots : data;
  applySunburstColors(hierarchy, ctx);
  const labelStyle = resolveValueLabelStyle(ctx, 8, 10);
  const showLabels = ctx.style.showValueLabels ?? true;
  const solid = ctx.style.sunburstSolid ?? true;
  const borderRadius = ctx.style.sunburstBorderRadius ?? 4;
  const borderWidth = ctx.style.sunburstBorderWidth ?? 2;
  const borderColor = ctx.style.sunburstBorderColor ?? '#ffffff';
  const center: [string, string] = ['50%', ctx.showTitle ? '55%' : '50%'];
  const labelRotate =
    ctx.style.sunburstLabelRotate === 'none'
      ? 0
      : ctx.style.sunburstLabelRotate === 'tangential'
        ? ('tangential' as const)
        : ('radial' as const);
  const innerRadius = solid ? 0 : ctx.compact ? '18%' : '20%';
  const outerRadius = ctx.compact ? '80%' : '85%';

  return {
    ...baseOption(ctx, true),
    tooltip: {},
    series: [
      {
        name: ctx.chart.seriesLabel,
        type: 'sunburst' as const,
        center,
        sort: undefined as undefined,
        data: hierarchy,
        nodeClick: false as const,
        radius: [innerRadius, outerRadius],
        itemStyle: {
          borderRadius: px(ctx, borderRadius),
          borderWidth: px(ctx, borderWidth),
          borderColor,
        },
        label: {
          show: showLabels,
          rotate: labelRotate,
          color: labelStyle.color,
          fontSize: labelStyle.fontSize,
          ...(labelStyle.fontFamily ? { fontFamily: labelStyle.fontFamily } : {}),
        },
      },
    ] as EChartsOption['series'],
  };
}

function buildTreeOption(ctx: BuildContext): EChartsOption {
  const kind = ctx.chart.chartType;
  const roots = buildHierarchy(ctx);
  const data: TreeNode[] =
    roots.length === 1 ? roots : [{ name: ctx.chart.seriesLabel || 'Root', children: roots }];
  const valueLabelStyle = resolveValueLabelStyle(ctx, 9, 11);

  if (kind === 'treemap') {
    const treemapRoots = roots.length > 0 ? roots : data;
    applyTreemapSiblingLeafColors(treemapRoots, ctx.palette);
    return {
      ...baseOption(ctx, true),
      tooltip: {},
      series: [
        {
          name: ctx.chart.seriesLabel,
          type: 'treemap',
          top: ctx.showTitle ? sz(ctx, 26, 38) : px(ctx, 8),
          left: 4,
          right: 4,
          bottom: 8,
          roam: false,
          nodeClick: false,
          breadcrumb: { show: false },
          label: {
            show: ctx.style.showValueLabels ?? true,
            color: valueLabelStyle.color,
            fontSize: valueLabelStyle.fontSize,
            ...(valueLabelStyle.fontFamily ? { fontFamily: valueLabelStyle.fontFamily } : {}),
          },
          itemStyle: { borderColor: '#fff', borderWidth: 2, gapWidth: 2 },
          data: treemapRoots,
        },
      ] as EChartsOption['series'],
    };
  }

  const orientMap: Record<string, string> = {
    treeLR: 'LR',
    treeRL: 'RL',
    treeTB: 'TB',
    treeBT: 'BT',
  };
  const radial = kind === 'radialTree';
  const orient = orientMap[kind] ?? 'LR';
  const horizontalTree = orient === 'LR' || orient === 'RL';
  const verticalTree = orient === 'TB' || orient === 'BT';
  const treeLabelStyle = resolveValueLabelStyle(ctx, radial ? 7 : 9, radial ? 9 : 11);
  const configuredNodeSize = ctx.style.treeNodeSize ?? (radial ? 7 : 10);
  const nodeColor = ctx.style.treeNodeColor ?? ctx.palette[0] ?? '#10b981';
  const lineColor = ctx.style.treeLineColor ?? '#c6d2e8';
  const leafCount = countHierarchyLeaves(data);
  // ECharts packs leaves into the series box; shrink disks when centers would collide.
  const plotSpan = radial
    ? Math.PI * Math.max(40, Math.min(ctx.chart.width, ctx.chart.height) * 0.35)
    : horizontalTree
      ? Math.max(40, ctx.chart.height - (ctx.showTitle ? 70 : 40) - 48)
      : Math.max(40, ctx.chart.width - 80);
  const availableGap = plotSpan / leafCount;
  // px() multiplies by visual scale — reserve design size so the painted diameter still fits.
  const scaleMul = ctx.scale === 1 ? 1 : ctx.scale;
  const maxDesignNode = Math.max(4, (availableGap * 0.72) / scaleMul);
  const designNode = Math.min(configuredNodeSize, maxDesignNode);
  const nodeSize = px(ctx, designNode);
  const denseScale = designNode / configuredNodeSize;
  const hasCustomLabelSize = ctx.style.valueLabelStyle?.fontSize != null;
  const labelSize = hasCustomLabelSize
    ? treeLabelStyle.fontSize
    : denseScale < 1
      ? Math.max(7, Math.round(treeLabelStyle.fontSize * Math.max(0.65, denseScale)))
      : treeLabelStyle.fontSize;

  const verticalLabel = (position: 'top' | 'bottom', align: 'left' | 'right') => ({
    position,
    rotate: -90 as const,
    verticalAlign: 'middle' as const,
    align,
  });

  return {
    ...baseOption(ctx, true),
    tooltip: { trigger: 'item', triggerOn: 'mousemove' },
    series: [
      {
        name: ctx.chart.seriesLabel,
        type: 'tree',
        ...(radial ? { layout: 'radial' as const } : { orient }),
        top: ctx.showTitle
          ? sz(ctx, radial ? 52 : verticalTree ? 36 : 30, radial ? 68 : verticalTree ? 52 : 46)
          : px(ctx, radial ? 44 : verticalTree ? 36 : 22),
        // LR leaves label to the right; RL to the left — keep room so text isn't clipped.
        left: radial
          ? px(ctx, 64)
          : horizontalTree
            ? orient === 'RL'
              ? 140
              : 88
            : px(ctx, 36),
        right: radial
          ? px(ctx, 64)
          : horizontalTree
            ? orient === 'LR'
              ? 140
              : 88
            : px(ctx, 36),
        bottom: radial ? px(ctx, 52) : verticalTree ? px(ctx, 80) : px(ctx, 48),
        symbol: radial ? 'emptyCircle' : 'circle',
        symbolSize: nodeSize,
        expandAndCollapse: false,
        initialTreeDepth: -1,
        itemStyle: {
          color: cssColorToEchartsPaint(nodeColor),
          borderColor: cssColorToEchartsPaint(nodeColor),
          borderWidth: radial ? px(ctx, 1) : 0,
        },
        lineStyle: {
          color: cssColorToEchartsPaint(lineColor),
          width: px(ctx, 1.5),
          curveness: radial ? 0.5 : 0,
        },
        label: {
          show: ctx.style.showValueLabels ?? true,
          color: treeLabelStyle.color,
          fontSize: labelSize,
          ...(treeLabelStyle.fontFamily ? { fontFamily: treeLabelStyle.fontFamily } : {}),
          ...(radial
            ? { distance: px(ctx, 4) }
            : orient === 'LR'
              ? { position: 'left' as const, verticalAlign: 'middle' as const, align: 'right' as const }
              : orient === 'RL'
                ? { position: 'right' as const, verticalAlign: 'middle' as const, align: 'left' as const }
                : orient === 'TB'
                  ? verticalLabel('top', 'right')
                  : verticalLabel('bottom', 'right')),
        },
        leaves: radial
          ? {
              label: {
                distance: px(ctx, 8),
              },
            }
          : {
              label:
                orient === 'LR'
                  ? { position: 'right' as const, verticalAlign: 'middle' as const, align: 'left' as const }
                  : orient === 'RL'
                    ? { position: 'left' as const, verticalAlign: 'middle' as const, align: 'right' as const }
                    : orient === 'TB'
                      ? verticalLabel('bottom', 'left')
                      : verticalLabel('top', 'left'),
            },
        data,
      },
    ] as EChartsOption['series'],
  };
}

/* ------------------------------- Map charts ----------------------------- */

function mapNameFor(ctx: BuildContext): string {
  return echartsMapName(resolveMapScope(ctx.chart.mapScope));
}

function geoComponent(ctx: BuildContext) {
  const areaColor = ctx.style.mapAreaColor ?? '#e8eef8';
  const borderColor = ctx.style.mapBorderColor ?? '#9aadc8';
  return {
    map: mapNameFor(ctx),
    roam: false,
    silent: !ctx.mapInteractive,
    top: ctx.showTitle ? sz(ctx, 30, 44) : px(ctx, 14),
    bottom: 14,
    label: { show: false },
    itemStyle: { areaColor, borderColor, borderWidth: 0.8 },
    emphasis: ctx.mapInteractive
      ? { itemStyle: { areaColor: '#dce8fb' }, label: { show: false } }
      : { disabled: true },
    select: { disabled: true },
  };
}

function buildMapOption(ctx: BuildContext): EChartsOption {
  const scope = resolveMapScope(ctx.chart.mapScope);
  const mapName = echartsMapName(scope);

  if (!isMapScopeRegistered(scope)) {
    return {
      ...baseOption(ctx, true),
      graphic: {
        type: 'text',
        left: 'center',
        top: 'middle',
        style: { text: 'Loading map…', fill: '#748094', fontSize: sz(ctx, 10, 13) },
      },
    };
  }

  const kind = ctx.chart.chartType;
  const primary = ctx.seriesList[ctx.chart.valueSeriesIndex ?? 0] ?? ctx.seriesList[0];
  const getCoord = (label: string) => resolveGeoCoordSync(label, scope);

  if (kind === 'map') {
    const data: { name: string; value: number }[] = [];
    let max = 0;
    ctx.labels.forEach((label, index) => {
      const region = resolveRegionName(mapName, label);
      const value = primary?.points[index]?.value ?? 0;
      if (region) {
        data.push({ name: region, value });
        max = Math.max(max, value);
      }
    });
    const showVisualMap = ctx.style.showVisualMap ?? true;
    const visualMapOrient = ctx.style.visualMapOrient ?? 'horizontal';
    const horizontal = visualMapOrient === 'horizontal';
    const scaleMax = Math.max(max, 1);
    const mapLayout =
      showVisualMap && !horizontal
        ? {
            // Aspect-fit centering leaves a wide right gutter next to a vertical scale;
            // enlarge and nudge the map toward the bar so they sit closer.
            layoutCenter: [
              '54%',
              ctx.showTitle ? '54%' : '50%',
            ] as [string, string],
            layoutSize: '132%',
          }
        : {
            top: ctx.showTitle ? sz(ctx, 30, 44) : px(ctx, 14),
            bottom: showVisualMap && horizontal ? 64 : 14,
          };
    return {
      ...baseOption(ctx, true),
      tooltip: { trigger: 'item' },
      visualMap: {
        show: showVisualMap,
        min: 0,
        max: scaleMax,
        orient: visualMapOrient,
        left: horizontal ? 'center' : undefined,
        right: horizontal ? undefined : 0,
        bottom: horizontal ? 0 : 'center',
        itemWidth: horizontal ? undefined : px(ctx, 12),
        itemHeight: sz(ctx, 60, 90),
        // ECharts: text[0] = max end, text[1] = min end
        text: [String(scaleMax), '0'],
        textStyle: ctx.baseTextStyle,
        inRange: {
          color: [
            ctx.style.visualMapMinColor ?? '#eef3fd',
            ctx.style.visualMapMaxColor ?? ctx.palette[0] ?? '#4285f4',
          ],
        },
      },
      series: [
        {
          name: primary?.name ?? ctx.chart.seriesLabel,
          type: 'map',
          map: mapName,
          ...mapLayout,
          roam: false,
          silent: !ctx.mapInteractive,
          label: { show: false },
          itemStyle: {
            areaColor: ctx.style.mapAreaColor ?? '#e8eef8',
            borderColor: ctx.style.mapBorderColor ?? '#9aadc8',
            borderWidth: 0.8,
          },
          // Labels on emphasis force text layout for every hovered country — costly on world maps.
          emphasis: ctx.mapInteractive
            ? {
                label: { show: false },
                itemStyle: { areaColor: ctx.palette[2] ?? '#fbbc04' },
              }
            : { disabled: true },
          select: { disabled: true },
          data,
        },
      ] as EChartsOption['series'],
    };
  }

  if (kind === 'mapScatter') {
    const data: {
      name: string;
      value: [number, number, number];
      itemStyle?: { color: ReturnType<typeof cssColorToEchartsPaint> };
    }[] = [];
    let max = 0;
    ctx.labels.forEach((label, index) => {
      const coord = getCoord(label);
      const point = primary?.points[index];
      const value = point?.value ?? 0;
      if (coord) {
        const pointColor = point?.color;
        data.push({
          name: label.trim(),
          value: [coord[0], coord[1], value],
          ...(pointColor
            ? { itemStyle: { color: cssColorToEchartsPaint(pointColor) } }
            : {}),
        });
        max = Math.max(max, value);
      }
    });
    const seriesColor = primary?.color ?? ctx.palette[0] ?? '#4285f4';
    return {
      ...baseOption(ctx, true),
      tooltip: {
        trigger: 'item',
        formatter: (params) => {
          const single = Array.isArray(params) ? params[0] : params;
          const value = single?.value;
          const metric = Array.isArray(value) ? value[2] : value;
          return `${single?.name ?? ''}: ${metric ?? ''}`;
        },
      } as EChartsOption['tooltip'],
      geo: geoComponent(ctx),
      series: [
        {
          name: primary?.name ?? ctx.chart.seriesLabel,
          type: 'scatter',
          coordinateSystem: 'geo',
          silent: !ctx.mapInteractive,
          symbolSize: (value: number[]) =>
            sz(ctx, 6, 6) + Math.round(((value?.[2] ?? 0) / Math.max(max, 1)) * sz(ctx, 14, 22)),
          itemStyle: { color: cssColorToEchartsPaint(seriesColor), opacity: 0.85 },
          label: ctx.style.showValueLabels
            ? {
                show: true,
                formatter: '{b}',
                position: 'right' as const,
                fontSize: sz(ctx, 8, 10),
                color: '#425166',
              }
            : undefined,
          data,
        },
      ] as EChartsOption['series'],
    };
  }

  if (kind === 'mapLines') {
    const links = resolveMapLineLinks(ctx);
    const lineData: { coords: [number, number][]; value: number }[] = [];
    const pointNames = new Set<string>();
    links.forEach((link) => {
      const from = getCoord(link.source);
      const to = getCoord(link.target);
      if (from && to) {
        lineData.push({ coords: [from, to], value: link.value });
        pointNames.add(link.source);
        pointNames.add(link.target);
      }
    });
    const pointData = [...pointNames]
      .map((name) => {
        const coord = getCoord(name);
        return coord ? { name, value: [coord[0], coord[1], 0] as [number, number, number] } : null;
      })
      .filter((point): point is NonNullable<typeof point> => point !== null);

    return {
      ...baseOption(ctx, true),
      geo: geoComponent(ctx),
      series: [
        {
          name: ctx.chart.seriesLabel,
          type: 'lines',
          coordinateSystem: 'geo',
          zlevel: 2,
          silent: !ctx.mapInteractive,
          symbol: ['none', 'arrow'],
          symbolSize: [0, Math.max(px(ctx, 8), ctx.lineWidth * 3)],
          lineStyle: {
            color: ctx.style.mapLineColor ?? ctx.palette[0] ?? '#4338ca',
            width: ctx.lineWidth,
            opacity: 0.5,
            curveness: 0.25,
          },
          data: lineData,
        },
        {
          name: 'Cities',
          type: 'scatter' as const,
          coordinateSystem: 'geo',
          zlevel: 2,
          silent: !ctx.mapInteractive,
          symbolSize: sz(ctx, 5, 7),
          itemStyle: { color: ctx.palette[3] ?? '#ea4335' },
          label: {
            show: ctx.style.showValueLabels ?? true,
            formatter: '{b}',
            position: 'right' as const,
            fontSize: sz(ctx, 8, 10),
            color: '#425166',
          },
          data: pointData,
        },
      ] as EChartsOption['series'],
    };
  }

  // mapPie: one small pie per category row placed at the city's geo coords
  const pieSeries = ctx.labels
    .map((label, rowIndex) => {
      const coord = getCoord(label);
      if (!coord) {
        return null;
      }
      return {
        name: label.trim(),
        type: 'pie' as const,
        coordinateSystem: 'geo' as const,
        center: coord,
        radius: sz(ctx, 8, 14),
        tooltip: { formatter: `${label.trim()}<br/>{b}: {c} ({d}%)` },
        label: { show: false },
        labelLine: { show: false },
        itemStyle: { borderColor: '#fff', borderWidth: px(ctx, 1) },
        data: ctx.seriesList.map((entry) => {
          const point = entry.points[rowIndex];
          const sliceColor = point?.color ?? entry.color;
          return {
            name: entry.name,
            value: point?.value ?? 0,
            ...(sliceColor
              ? { itemStyle: { color: cssColorToEchartsPaint(sliceColor) } }
              : {}),
          };
        }),
      };
    })
    .filter((series): series is NonNullable<typeof series> => series !== null);

  const showLegend = ctx.style.showLegend ?? true;
  const onTop = legendOnTop(ctx, showLegend);
  return {
    ...baseOption(ctx, true),
    tooltip: { trigger: 'item' },
    legend: showLegend
      ? {
          ...legendOption(ctx, true),
          // Sit clearly under the map (geo reserves matching bottom inset).
          ...(onTop ? {} : { bottom: px(ctx, 2) }),
        }
      : undefined,
    geo: {
      ...geoComponent(ctx),
      ...(onTop
        ? { top: showLegend ? sz(ctx, 34, 42) : 14 }
        : { bottom: showLegend ? sz(ctx, 34, 42) : 14 }),
    },
    series: pieSeries as EChartsOption['series'],
  };
}

/* ------------------------------ Other charts ---------------------------- */

function findSeriesByName(ctx: BuildContext, keywords: string[], fallbackIndex: number) {
  const found = ctx.seriesList.find((entry) =>
    keywords.some((keyword) => entry.name.trim().toLowerCase() === keyword),
  );
  return found ?? ctx.seriesList[fallbackIndex];
}

function buildCandlestickOption(ctx: BuildContext): EChartsOption {
  const open = findSeriesByName(ctx, ['open', '开盘'], 0);
  const close = findSeriesByName(ctx, ['close', '收盘'], 1);
  const low = findSeriesByName(ctx, ['low', 'lowest', '最低'], 2);
  const high = findSeriesByName(ctx, ['high', 'highest', '最高'], 3);
  const data = ctx.labels.map((_, index) => [
    open?.points[index]?.value ?? 0,
    close?.points[index]?.value ?? 0,
    low?.points[index]?.value ?? 0,
    high?.points[index]?.value ?? 0,
  ]);
  const xLabelStyle = ctx.style.xAxisLabelStyle;
  const yLabelStyle = ctx.style.yAxisLabelStyle;

  return {
    ...baseOption(ctx),
    grid: defaultGrid(ctx, false),
    tooltip: { trigger: 'axis', axisPointer: { type: 'cross' } },
    xAxis: categoryAxis(ctx, ctx.labels, ctx.showXAxis, xLabelStyle),
    yAxis: valueAxis(ctx, { scale: true }, ctx.showYAxis, yLabelStyle),
    series: [
      {
        name: ctx.chart.seriesLabel,
        type: 'candlestick',
        barWidth: ctx.barWidth,
        itemStyle: {
          color: ctx.style.candlestickRisingColor ?? '#34a853',
          color0: ctx.style.candlestickFallingColor ?? '#ea4335',
          borderColor: ctx.style.candlestickRisingColor ?? '#34a853',
          borderColor0: ctx.style.candlestickFallingColor ?? '#ea4335',
        },
        data,
      },
    ] as EChartsOption['series'],
  };
}

function buildRadarOption(ctx: BuildContext): EChartsOption {
  const max = Math.max(
    ...ctx.seriesList.flatMap((entry) => entry.points.map((point) => point.value)),
    1,
  );
  const showLegend = ctx.style.showLegend ?? ctx.seriesList.length > 1;
  const showValueLabels = ctx.style.showValueLabels ?? false;
  const valueLabelStyle = resolveValueLabelStyle(ctx, 9, 11);

  return {
    ...baseOption(ctx, true),
    tooltip: { trigger: 'item' },
    legend: legendOption(ctx, showLegend),
    radar: {
      indicator: ctx.labels.map((label) => ({ name: label, max: Math.ceil(max * 1.2) })),
      center: ['50%', ctx.showTitle ? '54%' : '50%'],
      radius: ctx.compact ? '58%' : '62%',
      axisName: ctx.baseTextStyle,
      splitLine: { show: ctx.showGrid, lineStyle: { color: '#dfe4ee' } },
      splitArea: { show: ctx.showGrid, areaStyle: { color: ['#fbfcff', '#f2f6fd'] } },
      axisLine: { show: ctx.showXAxis, lineStyle: { color: '#dfe4ee' } },
    },
    series: [
      {
        name: ctx.chart.seriesLabel,
        type: 'radar',
        symbolSize: sz(ctx, 3, 5),
        lineStyle: { width: ctx.lineWidth * 0.7 },
        label: {
          show: showValueLabels,
          color: valueLabelStyle.color,
          fontSize: valueLabelStyle.fontSize,
          ...(valueLabelStyle.fontFamily ? { fontFamily: valueLabelStyle.fontFamily } : {}),
        },
        data: ctx.seriesList.map((entry, index) => {
          const seriesColor = cssColorToEchartsPaint(entry.color ?? paletteColorAt(ctx, index));
          return {
            name: entry.name,
            value: entry.points.map((point) => point.value),
            areaStyle: { opacity: 0.15 },
            itemStyle: { color: seriesColor },
            lineStyle: { color: seriesColor },
          };
        }),
      },
    ] as EChartsOption['series'],
  };
}

function buildFunnelOption(ctx: BuildContext): EChartsOption {
  const { primary, items } = singleValueItems(ctx);
  const showLegend = ctx.style.showLegend ?? true;
  const onTop = legendOnTop(ctx, showLegend);
  const valueLabelStyle = mergeAxisLabelStyle(
    { color: '#fff', fontSize: sz(ctx, 9, 11) },
    ctx.style.valueLabelStyle,
  );
  return {
    ...baseOption(ctx, true),
    tooltip: { trigger: 'item' },
    legend: legendOption(ctx, showLegend),
    series: [
      {
        name: primary.name,
        type: 'funnel',
        left: '12%',
        width: '76%',
        top: onTop
          ? showLegend
            ? sz(ctx, 36, 48)
            : ctx.showTitle
              ? sz(ctx, 26, 40)
              : px(ctx, 12)
          : ctx.showTitle
            ? sz(ctx, 26, 40)
            : px(ctx, 12),
        bottom: onTop
          ? sz(ctx, 8, 12)
          : showLegend
            ? sz(ctx, 24, 32)
            : sz(ctx, 8, 12),
        sort: ctx.chart.chartType === 'pyramid' ? 'ascending' : 'descending',
        gap: px(ctx, 3),
        label: {
          show: ctx.style.showValueLabels ?? true,
          position: 'inside',
          color: valueLabelStyle.color,
          fontSize: valueLabelStyle.fontSize,
          ...(valueLabelStyle.fontFamily ? { fontFamily: valueLabelStyle.fontFamily } : {}),
          fontWeight: 700,
        },
        itemStyle: { borderRadius: px(ctx, 4) },
        data: items,
      },
    ] as EChartsOption['series'],
  };
}

function gaugeMax(value: number): number {
  if (value <= 1) {
    return 1;
  }
  if (value <= 100) {
    return 100;
  }
  const magnitude = 10 ** Math.ceil(Math.log10(value));
  return value <= magnitude / 2 ? magnitude / 2 : magnitude;
}

function buildGaugeOption(ctx: BuildContext): EChartsOption {
  const primary = ctx.seriesList[ctx.chart.valueSeriesIndex ?? 0] ?? ctx.seriesList[0];
  const value = primary?.points[0]?.value ?? 0;
  const name = ctx.labels[0] ?? primary?.name ?? ctx.chart.seriesLabel;
  const startAngle = ctx.style.startAngle ?? 180;
  const showTicks = ctx.style.showGaugeTicks ?? true;
  const showCategoryName = ctx.style.showCategoryName ?? true;
  const showValueLabel = ctx.style.showValueLabels ?? true;
  const valueLabelStyle = resolveValueLabelStyle(ctx, 14, 22);
  const ringWidth = px(ctx, ctx.style.gaugeLineWidth ?? 16);
  const color =
    primary?.points[0]?.color != null
      ? cssColorToEchartsPaint(primary.points[0].color)
      : cssColorToEchartsPaint(ctx.palette[0] ?? '#4285f4');

  return {
    ...baseOption(ctx, true),
    series: [
      {
        name: primary?.name ?? ctx.chart.seriesLabel,
        type: 'gauge',
        center: ['50%', ctx.showTitle ? '60%' : '55%'],
        radius: ctx.compact ? '78%' : '84%',
        startAngle,
        endAngle: 0,
        min: 0,
        max: gaugeMax(value),
        progress: { show: true, width: ringWidth, roundCap: true },
        pointer: { length: '58%', width: sz(ctx, 3, 5), itemStyle: { color: 'auto' } },
        axisLine: { roundCap: true, lineStyle: { width: ringWidth, color: [[1, '#edf1f7']] } },
        axisTick: { show: showTicks, distance: sz(ctx, -14, -22, -100), lineStyle: { color: '#c6d2e8' } },
        splitLine: { show: showTicks, distance: sz(ctx, -16, -26, -100), length: sz(ctx, 6, 10), lineStyle: { color: '#c6d2e8', width: px(ctx, 2) } },
        axisLabel: { show: showTicks, distance: sz(ctx, -4, -8, -100), color: '#748094', fontSize: sz(ctx, 8, 10) },
        anchor: { show: true, size: sz(ctx, 10, 16), itemStyle: { borderWidth: sz(ctx, 3, 5), borderColor: color } },
        title: {
          show: showCategoryName,
          offsetCenter: [0, '38%'],
          fontSize: sz(ctx, 9, 12),
          color: '#748094',
        },
        detail: {
          show: showValueLabel,
          valueAnimation: !ctx.compact,
          offsetCenter: [0, '68%'],
          fontSize: valueLabelStyle.fontSize,
          fontWeight: 800,
          color: valueLabelStyle.color,
          formatter: '{value}%',
          ...(valueLabelStyle.fontFamily ? { fontFamily: valueLabelStyle.fontFamily } : {}),
        },
        itemStyle: { color },
        data: [{ value, name }],
      },
    ] as EChartsOption['series'],
  };
}

function buildGaugeRingOption(ctx: BuildContext): EChartsOption {
  const primary = ctx.seriesList[ctx.chart.valueSeriesIndex ?? 0] ?? ctx.seriesList[0];
  const showTicks = ctx.style.showGaugeTicks ?? false;
  const showCategoryName = ctx.style.showCategoryName ?? true;
  const showValueLabel = ctx.style.showValueLabels ?? true;
  const valueLabelStyle = resolveValueLabelStyle(ctx, 11, 15);
  const ringWidth = px(ctx, ctx.style.gaugeLineWidth ?? 18);
  const rings = ctx.labels.slice(0, 3).map((label, index) => {
    const pointColor = primary?.points[index]?.color;
    const color =
      pointColor != null
        ? cssColorToEchartsPaint(pointColor)
        : cssColorToEchartsPaint(ctx.palette[index % ctx.palette.length] ?? '#4285f4');
    return {
      value: primary?.points[index]?.value ?? 0,
      name: label,
      title: {
        show: showCategoryName,
        offsetCenter: [0, `${-32 + index * 32}%`],
        fontSize: sz(ctx, 8, 10),
        color: '#748094',
      },
      detail: {
        show: showValueLabel,
        offsetCenter: [0, `${-18 + index * 32}%`],
        fontSize: valueLabelStyle.fontSize,
        fontWeight: 800 as const,
        color: valueLabelStyle.color,
        formatter: '{value}%',
        ...(valueLabelStyle.fontFamily ? { fontFamily: valueLabelStyle.fontFamily } : {}),
      },
      itemStyle: { color },
    };
  });

  return {
    ...baseOption(ctx, true),
    series: [
      {
        name: primary?.name ?? ctx.chart.seriesLabel,
        type: 'gauge',
        center: ['50%', ctx.showTitle ? '56%' : '50%'],
        radius: ctx.compact ? '80%' : '86%',
        startAngle: 360,
        endAngle: 0,
        min: 0,
        max: 100,
        pointer: { show: false },
        progress: {
          show: true,
          overlap: false,
          roundCap: true,
          clip: false,
          width: ringWidth,
          itemStyle: { borderWidth: 0 },
        },
        axisLine: { lineStyle: { width: ringWidth, color: [[1, '#edf1f7']] } },
        axisTick: { show: showTicks, distance: sz(ctx, -14, -22, -100), lineStyle: { color: '#c6d2e8' } },
        splitLine: {
          show: showTicks,
          distance: sz(ctx, -16, -26, -100),
          length: sz(ctx, 6, 10),
          lineStyle: { color: '#c6d2e8', width: px(ctx, 2) },
        },
        axisLabel: {
          show: showTicks,
          distance: sz(ctx, -4, -8, -100),
          color: '#748094',
          fontSize: sz(ctx, 8, 10),
        },
        data: rings.length > 0 ? rings : [{ value: 0, name: ctx.chart.seriesLabel }],
      },
    ] as EChartsOption['series'],
  };
}

function buildProgressBarOption(ctx: BuildContext): EChartsOption {
  const primary = ctx.seriesList[ctx.chart.valueSeriesIndex ?? 0] ?? ctx.seriesList[0];
  const showValueLabel = ctx.style.showValueLabels ?? true;
  const valueLabelStyle = resolveValueLabelStyle(ctx, 9, 11);
  const barHeight = Math.max(px(ctx, ctx.style.barWidth ?? 16), 2);
  const radius = Math.ceil(barHeight / 2);

  return {
    ...baseOption(ctx),
    grid: {
      left: px(ctx, 20),
      right: px(ctx, 48),
      top: ctx.showTitle ? sz(ctx, 34, 42) : sz(ctx, 18, 24),
      bottom: sz(ctx, 12, 16),
      containLabel: false,
    },
    tooltip: { trigger: 'axis', axisPointer: { type: 'none' } },
    xAxis: {
      type: 'value' as const,
      min: 0,
      max: 100,
      show: false,
      splitLine: { show: false },
    },
    yAxis: {
      type: 'category' as const,
      data: ctx.labels,
      inverse: true,
      show: false,
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      {
        name: primary?.name ?? ctx.chart.seriesLabel,
        type: 'bar' as const,
        barWidth: barHeight,
        showBackground: true,
        backgroundStyle: {
          color: '#edf1f7',
          borderRadius: radius,
        },
        itemStyle: {
          borderRadius: radius,
        },
        label: showValueLabel
          ? {
              show: true,
              position: 'right' as const,
              offset: [8, 0],
              color: valueLabelStyle.color,
              fontSize: valueLabelStyle.fontSize,
              fontWeight: 700,
              ...(valueLabelStyle.fontFamily ? { fontFamily: valueLabelStyle.fontFamily } : {}),
              formatter: '{c}%',
            }
          : { show: false },
        data: (primary?.points ?? []).map((point, index) => ({
          value: point.value,
          itemStyle: {
            color: point.color
              ? cssColorToEchartsPaint(point.color)
              : cssColorToEchartsPaint(ctx.palette[index % ctx.palette.length] ?? '#4285f4'),
            borderRadius: radius,
          },
        })),
      },
    ] as EChartsOption['series'],
  };
}

const PICTORIAL_SYMBOLS = ['circle', 'rect', 'roundRect', 'triangle', 'diamond', 'pin', 'arrow'];

function buildPictorialBarOption(ctx: BuildContext): EChartsOption {
  const primary = ctx.seriesList[ctx.chart.valueSeriesIndex ?? 0] ?? ctx.seriesList[0];
  const symbolSize = sz(ctx, 10, 16);
  const showValueLabel = ctx.style.showValueLabels ?? true;
  const valueLabelStyle = resolveValueLabelStyle(ctx, 9, 11);
  const yLabelStyle = mergeAxisLabelStyle(ctx.baseTextStyle, ctx.style.yAxisLabelStyle);

  return {
    ...baseOption(ctx),
    grid: { ...defaultGrid(ctx, false, true), left: 84, right: 48 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'none' } },
    xAxis: {
      ...valueAxis(ctx, {}, false),
      show: false,
      splitLine: { show: false },
    },
    yAxis: {
      ...categoryAxis(ctx, ctx.labels, ctx.showYAxis, ctx.style.yAxisLabelStyle),
      inverse: true,
      axisLine: { show: false },
      axisLabel: { ...yLabelStyle, margin: px(ctx, 12) },
    },
    series: [
      {
        name: primary?.name ?? ctx.chart.seriesLabel,
        type: 'pictorialBar',
        symbolRepeat: true,
        symbolClip: false,
        symbolSize: [symbolSize, symbolSize],
        symbolMargin: 2,
        symbolBoundingData: Math.max(...(primary?.points.map((point) => point.value) ?? [1]), 1),
        label: showValueLabel
          ? {
              show: true,
              position: 'right' as const,
              offset: [8, 0],
              color: valueLabelStyle.color,
              fontSize: valueLabelStyle.fontSize,
              fontWeight: 700,
              ...(valueLabelStyle.fontFamily ? { fontFamily: valueLabelStyle.fontFamily } : {}),
            }
          : { show: false },
        data: (primary?.points ?? []).map((point, index) => ({
          value: point.value,
          symbol: PICTORIAL_SYMBOLS[index % PICTORIAL_SYMBOLS.length],
          itemStyle: {
            color: point.color
              ? cssColorToEchartsPaint(point.color)
              : cssColorToEchartsPaint(ctx.palette[index % ctx.palette.length] ?? '#4285f4'),
          },
        })),
      },
    ] as EChartsOption['series'],
  };
}

/* -------------------------------- Entry --------------------------------- */

export function buildChartOption(
  chart: ChartElement,
  compact = false,
  forExport = false,
  extras: BuildChartOptionExtras = {},
): EChartsOption {
  const style = resolveChartSettings(chart);
  const kind = chart.chartType;
  // Map polygons are expensive to morph; keep them static like the official demos.
  const disableAnimation = forExport || isMapChart(kind);
  const scale = compact ? 1 : resolveChartVisualScale(chart.width, chart.height);
  const ctx: BuildContext = {
    chart,
    labels: resolveChartLabels(chart),
    seriesList: chart.data.series.map((entry) => resolveSeries(chart, entry)),
    style,
    compact,
    scale,
    palette: chart.palette,
    showTitle: style.showTitle ?? true,
    showXAxis: style.showXAxis ?? true,
    showYAxis: style.showYAxis ?? true,
    showGrid: style.showGridLines ?? true,
    barWidth: scale === 1
      ? (style.barWidth ?? (compact ? 12 : 18))
      : Math.max(0.5, Math.round((style.barWidth ?? (compact ? 12 : 18)) * scale * 10) / 10),
    lineWidth: scale === 1
      ? (style.lineWidth ?? 3)
      : Math.max(0.5, Math.round((style.lineWidth ?? 3) * scale * 10) / 10),
    baseTextStyle: {
      color: '#748094',
      fontSize:
        scale === 1
          ? compact
            ? 9
            : 11
          : Math.max(0.5, Math.round((compact ? 9 : 11) * scale * 10) / 10),
    },
    animationOptions: disableAnimation
      ? { animation: false, animationDuration: 0 }
      : { animationDuration: 700 },
    mapMotion: extras.mapMotion ?? false,
    mapInteractive: extras.mapInteractive ?? true,
  };

  const group = getChartGroup(kind);

  if (kind === 'divergingBar') {
    return buildDivergingBarOption(ctx);
  }
  if (kind === 'waterfall' || kind === 'horizontalWaterfall') {
    return buildWaterfallOption(ctx);
  }
  if (group === 'bar') {
    return buildBarOption(ctx);
  }
  if (group === 'line') {
    return buildLineOption(ctx);
  }
  if (group === 'pie') {
    return buildPieOption(ctx);
  }
  if (group === 'scatter') {
    return buildScatterOption(ctx);
  }
  if (kind === 'heatmap') {
    return buildHeatmapOption(ctx);
  }
  if (kind === 'calendarHeatmap' || kind === 'verticalCalendarHeatmap') {
    return buildCalendarHeatmapOption(ctx);
  }
  if (kind === 'graph' || kind === 'circularGraph') {
    return buildGraphOption(ctx);
  }
  if (kind === 'sankey' || kind === 'verticalSankey') {
    return buildSankeyOption(ctx);
  }
  if (group === 'tree') {
    return buildTreeOption(ctx);
  }
  if (group === 'sunburst') {
    return buildSunburstOption(ctx);
  }
  if (isMapChart(kind)) {
    return buildMapOption(ctx);
  }
  if (kind === 'candlestick') {
    return buildCandlestickOption(ctx);
  }
  if (kind === 'radar') {
    return buildRadarOption(ctx);
  }
  if (kind === 'funnel' || kind === 'pyramid') {
    return buildFunnelOption(ctx);
  }
  if (kind === 'gauge') {
    return buildGaugeOption(ctx);
  }
  if (kind === 'gaugeRing') {
    return buildGaugeRingOption(ctx);
  }
  if (kind === 'progressBar') {
    return buildProgressBarOption(ctx);
  }
  if (kind === 'pictorialBar') {
    return buildPictorialBarOption(ctx);
  }

  return buildBarOption(ctx);
}
