/** Author: Mike */

import type { CanvasElementPatch, ChartData, ChartElement, ChartKind, ChartSeries } from './canvasModel';
import { resolveChartSettings } from './chartSettings';
import { isHierarchyTreeChart, isSunburstChart } from './chartTypes';

const VISUAL_MAP_SCALE_MIN_DEFAULT = '#eef3fd';
const VISUAL_MAP_SCALE_MAX_DEFAULT = '#4285f4';
const SLOT_COLOR_DEFAULT = '#4285f4';

const VISUAL_MAP_SCALE_KINDS = new Set<ChartKind>([
  'map',
  'heatmap',
  'calendarHeatmap',
  'verticalCalendarHeatmap',
]);

function usesVisualMapScaleColors(kind: ChartKind): boolean {
  return VISUAL_MAP_SCALE_KINDS.has(kind);
}

function visualMapScaleColors(element: ChartElement): [string, string] {
  const settings = resolveChartSettings(element);
  return [
    settings.visualMapMinColor ?? VISUAL_MAP_SCALE_MIN_DEFAULT,
    settings.visualMapMaxColor ?? VISUAL_MAP_SCALE_MAX_DEFAULT,
  ];
}

const DIVERGING_LEFT_DEFAULT = '#ea4335';
const DIVERGING_RIGHT_DEFAULT = '#4285f4';

/**
 * chartSettings fields that paint a fixed role rather than a palette slot.
 * Every entry here must resolve exactly like the matching `build*Option`
 * expression in chartOptions.ts, or the swatch shows a color the canvas never
 * paints.
 */
export type ChartRoleColorKey =
  | 'candlestickFallingColor'
  | 'candlestickRisingColor'
  | 'divergingLeftColor'
  | 'divergingRightColor'
  | 'mapLineColor'
  | 'treeLineColor'
  | 'treeNodeColor';

const CANDLESTICK_RISING_DEFAULT = '#34a853';
const CANDLESTICK_FALLING_DEFAULT = '#ea4335';
const MAP_LINE_DEFAULT = '#4338ca';
const MAP_POINT_DEFAULT = '#ea4335';
const TREE_NODE_DEFAULT = '#10b981';
const TREE_LINE_DEFAULT = '#c6d2e8';
const SUNBURST_FALLBACK_PALETTE = ['#14b8a6'];

/** Left (negative) / right (positive) roles — matches `buildDivergingBarOption`. */
function divergingRoleColors(element: ChartElement): [string, string] {
  const settings = resolveChartSettings(element);
  const primary = element.data.series[0];
  const left =
    settings.divergingLeftColor ??
    paletteColorAt(element.palette, 3) ??
    DIVERGING_LEFT_DEFAULT;
  const right =
    settings.divergingRightColor ??
    primary?.color ??
    paletteColorAt(element.palette, 0) ??
    DIVERGING_RIGHT_DEFAULT;
  return [left, right];
}

function isUsableColor(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * How a chart kind consumes `element.palette` when no explicit color override
 * is set, mirroring the cycling logic in `chartOptions.ts`'s `build*Option`
 * functions. Kept intentionally simple (series/row counts) — kinds with
 * bespoke or node-based coloring (graph, sankey, tree, sunburst, map pies, …)
 * fall back to `full` and show the whole palette. Area map / heatmaps use
 * visualMap scale colors instead (see `usesVisualMapScaleColors`).
 */
type PaletteUsage =
  | { mode: 'series' }
  | { mode: 'row' }
  | { mode: 'indices'; indices: number[] }
  | { mode: 'full' };

/** One color per series, cycling through the palette by series index. */
const SERIES_CYCLED_KINDS = new Set<ChartKind>([
  'bar',
  'horizontalBar',
  'groupedBar',
  'groupedHorizontalBar',
  'stackedBar',
  'stackedHorizontalBar',
  'percentStackedBar',
  'percentStackedHorizontalBar',
  'line',
  'multiLine',
  'area',
  'stackedArea',
  'bubble',
  'radar',
]);

/** One color per row/category, cycling through the palette by row index. */
const ROW_CYCLED_KINDS = new Set<ChartKind>([
  'pie',
  'donut',
  'halfDonut',
  'rose',
  'categoryBar',
  'categoryHorizontalBar',
  'funnel',
  'pyramid',
  'pictorialBar',
  'progressBar',
]);

/** Kinds that tint from the first data-point color (not series.color). */
const POINT_PRIMARY_KINDS = new Set<ChartKind>(['gauge', 'gaugeRing']);

function resolvePaletteUsage(kind: ChartKind): PaletteUsage {
  switch (kind) {
    case 'scatter':
    case 'gauge':
    case 'waterfall':
    case 'horizontalWaterfall':
    case 'mapScatter':
      return { mode: 'indices', indices: [0] };
    case 'scatterLinear':
    case 'scatterExponential':
    case 'scatterPolynomial':
      return { mode: 'indices', indices: [0, 1] };
    case 'mapLines':
      // Route lines read chartSettings.mapLineColor; only the city dots come
      // from the palette (index 3) — see buildMapLinesOption.
      return { mode: 'indices', indices: [3] };
    case 'divergingBar':
      // Roles live in chartSettings (divergingLeftColor / divergingRightColor),
      // not palette indices — see divergingRoleColors / divergingSlots.
      return { mode: 'indices', indices: [] };
    case 'map':
    case 'heatmap':
    case 'calendarHeatmap':
    case 'verticalCalendarHeatmap':
      // Fill comes from chartSettings visualMap scale colors, not palette.
      return { mode: 'indices', indices: [] };
    case 'candlestick':
      return { mode: 'indices', indices: [] };
    case 'gaugeRing':
      return { mode: 'row' };
    default:
      if (SERIES_CYCLED_KINDS.has(kind)) {
        return { mode: 'series' };
      }
      if (ROW_CYCLED_KINDS.has(kind)) {
        return { mode: 'row' };
      }
      return { mode: 'full' };
  }
}

/** Palette entries actually reachable by the current chart kind + data shape. */
function resolveUsedPaletteColors(element: ChartElement): string[] {
  const { palette } = element;
  if (palette.length === 0) {
    return [];
  }

  const usage = resolvePaletteUsage(element.chartType);
  if (usage.mode === 'full') {
    return palette;
  }
  if (usage.mode === 'indices') {
    return usage.indices
      .map((index) => palette[index])
      .filter((color): color is string => isUsableColor(color));
  }

  const rawCount = usage.mode === 'series' ? element.data.series.length : element.data.xAxis.length;
  // Gauge rings render at most 3 arcs regardless of row count.
  const cappedCount = element.chartType === 'gaugeRing' ? Math.min(rawCount, 3) : rawCount;
  const count = Math.min(Math.max(cappedCount, 0), palette.length);
  return palette.slice(0, count);
}

/**
 * Distinct colors currently in use across a chart's palette (limited to the
 * slots this chart kind + data shape can actually reach), series colors,
 * row colors, and per-cell colors (solid hex or CSS gradient strings).
 * Order follows first appearance so the swatch list stays stable.
 */
export function collectChartColors(element: ChartElement): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  const add = (value: string | null | undefined) => {
    if (!isUsableColor(value) || seen.has(value)) {
      return;
    }
    seen.add(value);
    ordered.push(value);
  };

  if (usesVisualMapScaleColors(element.chartType)) {
    visualMapScaleColors(element).forEach(add);
  } else if (element.chartType === 'divergingBar') {
    divergingRoleColors(element).forEach(add);
  } else {
    resolveUsedPaletteColors(element).forEach(add);
  }
  element.data.series.forEach((series) => {
    add(series.color);
    series.pointColors?.forEach(add);
  });
  element.data.rowColors?.forEach(add);

  return ordered;
}

/** Keeps the caller's null/undefined-ness so `ChartSeries` fields stay assignable. */
function swapColor<T extends string | null | undefined>(value: T, from: string, to: string): T | string {
  return value === from ? to : value;
}

/**
 * Write palette-sourced colors onto series/row/point overrides the same way the
 * data-table color picker does. Gradients only render through those fields
 * (`cssColorToEchartsPaint`); raw CSS gradient strings in `palette` alone are
 * not understood by ECharts' top-level `color` option.
 */
function materializePaletteReplacement(
  element: ChartElement,
  from: string,
  to: string,
  series: ChartSeries[],
  rowColors: (string | null)[] | undefined,
): { series: ChartSeries[]; rowColors: (string | null)[] | undefined } {
  const { palette } = element;
  if (palette.length === 0) {
    return { series, rowColors };
  }

  const usage = resolvePaletteUsage(element.chartType);

  if (usage.mode === 'series') {
    return {
      series: series.map((entry, seriesIndex) => {
        const original = element.data.series[seriesIndex];
        const fallback = palette[seriesIndex % palette.length];
        if ((original?.color ?? fallback) === from) {
          return { ...entry, color: to };
        }
        return entry;
      }),
      rowColors,
    };
  }

  if (usage.mode === 'row') {
    const rowCount =
      element.chartType === 'gaugeRing'
        ? Math.min(element.data.xAxis.length, 3)
        : element.data.xAxis.length;
    const length = Math.max(rowCount, element.data.rowColors?.length ?? 0, rowColors?.length ?? 0);
    const nextRowColors = Array.from({ length }, (_, index) => {
      const original = element.data.rowColors?.[index] ?? null;
      if (index < rowCount) {
        const fallback = palette[index % palette.length];
        if ((original ?? fallback) === from) {
          return to;
        }
      }
      return swapColor(original, from, to) ?? null;
    });
    return { series, rowColors: nextRowColors };
  }

  if (usage.mode === 'indices' && usage.indices.includes(0)) {
    const fallback = palette[0];
    const valueIndex = element.valueSeriesIndex ?? 0;

    if (POINT_PRIMARY_KINDS.has(element.chartType)) {
      return {
        series: series.map((entry, seriesIndex) => {
          if (seriesIndex !== valueIndex && seriesIndex !== 0) {
            return entry;
          }
          const original = element.data.series[seriesIndex];
          const length = Math.max(entry.data.length, original?.pointColors?.length ?? 0, 1);
          const pointColors = Array.from({ length }, (_, index) => {
            const pointOriginal = original?.pointColors?.[index] ?? null;
            const rowOriginal = element.data.rowColors?.[index] ?? null;
            if (index === 0 && (pointOriginal ?? rowOriginal ?? fallback) === from) {
              return to;
            }
            return swapColor(pointOriginal, from, to) ?? null;
          });
          return { ...entry, pointColors };
        }),
        rowColors,
      };
    }

    return {
      series: series.map((entry, seriesIndex) => {
        if (seriesIndex !== 0 && seriesIndex !== valueIndex) {
          return entry;
        }
        const original = element.data.series[seriesIndex];
        if ((original?.color ?? fallback) === from) {
          return { ...entry, color: to };
        }
        return entry;
      }),
      rowColors,
    };
  }

  return { series, rowColors };
}

/**
 * Build a patch that replaces every occurrence of `from` with `to` across
 * the chart's palette, series colors, row colors, and cell colors.
 * Palette-only colors are also written onto series/row/point overrides so
 * gradients render the same way as colors set from the data table.
 */
export function replaceChartColor(
  element: ChartElement,
  from: string,
  to: string,
): CanvasElementPatch {
  const palette = element.palette.map((color) => (color === from ? to : color));

  let series: ChartSeries[] = element.data.series.map((entry) => ({
    ...entry,
    color: swapColor(entry.color, from, to),
    pointColors: entry.pointColors?.map((color) => swapColor(color, from, to)),
  }));
  let rowColors = element.data.rowColors?.map((color) => swapColor(color, from, to) ?? null);

  ({ series, rowColors } = materializePaletteReplacement(
    element,
    from,
    to,
    series,
    rowColors,
  ));

  const data: ChartData = {
    ...element.data,
    series,
    ...(rowColors ? { rowColors } : {}),
  };

  if (usesVisualMapScaleColors(element.chartType)) {
    const [minColor, maxColor] = visualMapScaleColors(element);
    if (minColor === from || maxColor === from) {
      const settings = resolveChartSettings(element);
      return {
        data,
        palette,
        chartSettings: {
          ...settings,
          visualMapMinColor: minColor === from ? to : minColor,
          visualMapMaxColor: maxColor === from ? to : maxColor,
        },
      };
    }
  }

  return { data, palette };
}

/* ----------------------------- Color slots ------------------------------ */

/**
 * Where a swatch writes to. `series` / `row` slots address one paintable
 * position, so two positions that happen to share a color stay independent —
 * unlike `value`, which is a find & replace across the whole chart.
 */
export type ChartColorSlotTarget =
  | { kind: 'series'; seriesIndex: number }
  /** `pointSeriesIndex` is set when a cell color (not the row color) wins. */
  | { kind: 'row'; rowIndex: number; pointSeriesIndex: number | null }
  /** Fixed chartSettings role colors (e.g. diverging left/right bars). */
  | { kind: 'setting'; key: ChartRoleColorKey }
  /** Sunburst ring, indexed from the innermost. */
  | { kind: 'sunburstLevel'; depth: number }
  /** Sunburst second-level branch, addressed by node name. */
  | { kind: 'sunburstGroup'; name: string }
  | { kind: 'value'; color: string };

export type ChartColorSlot = {
  /** Accessible name for the swatch trigger. */
  label: string;
  color: string;
  target: ChartColorSlotTarget;
};

function chartRowCount(element: ChartElement): number {
  return Math.max(
    element.data.xAxis.length,
    ...element.data.series.map((entry) => entry.data.length),
    0,
  );
}

/** The series whose points paint each row on row-cycled kinds. */
function rowColorSeriesIndex(element: ChartElement): number {
  if (element.chartType === 'categoryBar' || element.chartType === 'categoryHorizontalBar') {
    return 0;
  }
  const index = element.valueSeriesIndex ?? 0;
  return index >= 0 && index < element.data.series.length ? index : 0;
}

function paletteColorAt(palette: string[], index: number): string | undefined {
  return palette.length > 0 ? palette[index % palette.length] : undefined;
}

/** Legacy value-based swatches, for kinds without a stable slot layout. */
function valueSlots(colors: string[]): ChartColorSlot[] {
  return colors.map((color) => ({
    label: `Chart color ${color}`,
    color,
    target: { kind: 'value', color },
  }));
}

function seriesSlots(element: ChartElement): ChartColorSlot[] {
  return element.data.series.map((entry, seriesIndex) => ({
    label: `Series color: ${entry.name.trim() || `Series ${seriesIndex + 1}`}`,
    color: entry.color ?? paletteColorAt(element.palette, seriesIndex) ?? SLOT_COLOR_DEFAULT,
    target: { kind: 'series', seriesIndex },
  }));
}

function settingSlot(
  label: string,
  color: string,
  key: ChartRoleColorKey,
): ChartColorSlot {
  return { label, color, target: { kind: 'setting', key } };
}

/** Mirrors the `itemStyle` colors in `buildCandlestickOption`. */
function candlestickSlots(element: ChartElement): ChartColorSlot[] {
  const settings = resolveChartSettings(element);
  return [
    settingSlot(
      'Rising candles',
      settings.candlestickRisingColor ?? CANDLESTICK_RISING_DEFAULT,
      'candlestickRisingColor',
    ),
    settingSlot(
      'Falling candles',
      settings.candlestickFallingColor ?? CANDLESTICK_FALLING_DEFAULT,
      'candlestickFallingColor',
    ),
  ];
}

/** Route lines come from settings; the city dots still read `palette[3]`. */
function mapLinesSlots(element: ChartElement): ChartColorSlot[] {
  const settings = resolveChartSettings(element);
  const pointColor = paletteColorAt(element.palette, 3) ?? MAP_POINT_DEFAULT;
  return [
    settingSlot(
      'Route lines',
      settings.mapLineColor ?? paletteColorAt(element.palette, 0) ?? MAP_LINE_DEFAULT,
      'mapLineColor',
    ),
    { label: 'City points', color: pointColor, target: { kind: 'value', color: pointColor } },
  ];
}

/** Mirrors `nodeColor` / `lineColor` in the node-link tree builder. */
function treeSlots(element: ChartElement): ChartColorSlot[] {
  const settings = resolveChartSettings(element);
  return [
    settingSlot(
      'Nodes',
      settings.treeNodeColor ?? paletteColorAt(element.palette, 0) ?? TREE_NODE_DEFAULT,
      'treeNodeColor',
    ),
    settingSlot('Links', settings.treeLineColor ?? TREE_LINE_DEFAULT, 'treeLineColor'),
  ];
}

/** Category cells hold "/"-separated paths — same parsing as `buildHierarchy`. */
function sunburstPaths(element: ChartElement): string[][] {
  return element.data.xAxis
    .map((label) =>
      label
        .split('/')
        .map((part) => part.trim())
        .filter(Boolean),
    )
    .filter((parts) => parts.length > 0);
}

/**
 * One swatch per ring (level mode) or per second-level branch (group mode),
 * matching `applySunburstColors`. Deeper rings in group mode are lightened
 * from their branch color, so they are not independently paintable.
 */
function sunburstSlots(element: ChartElement): ChartColorSlot[] {
  const settings = resolveChartSettings(element);
  const mode =
    settings.sunburstColorMode ?? (element.chartType === 'sunburstLevel' ? 'level' : 'group');
  const palette = element.palette.length > 0 ? element.palette : SUNBURST_FALLBACK_PALETTE;
  const paths = sunburstPaths(element);

  if (mode === 'level') {
    const levelColors = settings.sunburstLevelColors ?? [];
    const depth = paths.reduce((max, parts) => Math.max(max, parts.length), 0);
    return Array.from({ length: depth }, (_, index) => ({
      label: `Ring ${index + 1}`,
      color: levelColors[index] ?? palette[index % palette.length] ?? SLOT_COLOR_DEFAULT,
      target: { kind: 'sunburstLevel', depth: index },
    }));
  }

  const groupColors = settings.sunburstGroupColors ?? {};
  const names: string[] = [];
  paths.forEach((parts) => {
    const name = parts[1];
    if (name && !names.includes(name)) {
      names.push(name);
    }
  });

  return names.map((name, index) => ({
    label: `Branch color: ${name}`,
    color: groupColors[name] ?? palette[index % palette.length] ?? SLOT_COLOR_DEFAULT,
    target: { kind: 'sunburstGroup', name },
  }));
}

function divergingSlots(element: ChartElement): ChartColorSlot[] {
  const [left, right] = divergingRoleColors(element);
  return [
    {
      label: 'Left bars',
      color: left,
      target: { kind: 'setting', key: 'divergingLeftColor' },
    },
    {
      label: 'Right bars',
      color: right,
      target: { kind: 'setting', key: 'divergingRightColor' },
    },
  ];
}

/**
 * Row / cell colors set from the data table. They paint over the series color
 * on series-cycled kinds, so they still need a swatch — value-based, because
 * one swatch per cell would flood the panel.
 */
function seriesOverrideColors(element: ChartElement): string[] {
  const rowCount = chartRowCount(element);
  const seen = new Set<string>();
  const ordered: string[] = [];

  const add = (value: string | null | undefined) => {
    if (!isUsableColor(value) || seen.has(value)) {
      return;
    }
    seen.add(value);
    ordered.push(value);
  };

  for (let index = 0; index < rowCount; index += 1) {
    add(element.data.rowColors?.[index]);
  }
  element.data.series.forEach((entry) => {
    for (let index = 0; index < rowCount; index += 1) {
      add(entry.pointColors?.[index]);
    }
  });

  return ordered;
}

function rowSlots(element: ChartElement): ChartColorSlot[] {
  const rawCount = chartRowCount(element);
  // Gauge rings render at most 3 arcs regardless of row count.
  const rowCount = element.chartType === 'gaugeRing' ? Math.min(rawCount, 3) : rawCount;
  const seriesIndex = rowColorSeriesIndex(element);
  const pointColors = element.data.series[seriesIndex]?.pointColors;

  return Array.from({ length: rowCount }, (_, rowIndex) => {
    const pointColor = pointColors?.[rowIndex];
    const hasPointColor = isUsableColor(pointColor);
    return {
      label: `Category color: ${element.data.xAxis[rowIndex]?.trim() || `Row ${rowIndex + 1}`}`,
      color: hasPointColor
        ? pointColor
        : (element.data.rowColors?.[rowIndex] ??
          paletteColorAt(element.palette, rowIndex) ??
          SLOT_COLOR_DEFAULT),
      target: { kind: 'row', rowIndex, pointSeriesIndex: hasPointColor ? seriesIndex : null },
    };
  });
}

/**
 * One swatch per independently paintable position: a series for series-cycled
 * kinds, a category for row-cycled kinds. Kinds with node-based or fixed-role
 * coloring keep the value-based swatches from `collectChartColors`.
 */
export function collectChartColorSlots(element: ChartElement): ChartColorSlot[] {
  if (usesVisualMapScaleColors(element.chartType)) {
    return valueSlots(collectChartColors(element));
  }

  if (element.chartType === 'divergingBar') {
    return divergingSlots(element);
  }

  if (element.chartType === 'candlestick') {
    return candlestickSlots(element);
  }

  if (element.chartType === 'mapLines') {
    return mapLinesSlots(element);
  }

  if (isHierarchyTreeChart(element.chartType)) {
    return treeSlots(element);
  }

  if (isSunburstChart(element.chartType)) {
    return sunburstSlots(element);
  }

  // Waterfall paints one series (plus optional per-bar overrides). Expose a
  // series slot so Patterns can sit under Colors the same way as grouped bars.
  if (
    element.chartType === 'waterfall' ||
    element.chartType === 'horizontalWaterfall'
  ) {
    return [...seriesSlots(element), ...valueSlots(seriesOverrideColors(element))];
  }

  const usage = resolvePaletteUsage(element.chartType);
  if (usage.mode === 'series') {
    return [...seriesSlots(element), ...valueSlots(seriesOverrideColors(element))];
  }
  if (usage.mode === 'row') {
    return rowSlots(element);
  }

  return valueSlots(collectChartColors(element));
}

/** Write one slot's color, leaving every other slot untouched. */
export function setChartColorSlot(
  element: ChartElement,
  slot: ChartColorSlot,
  next: string,
): CanvasElementPatch {
  const { target } = slot;

  if (target.kind === 'value') {
    return replaceChartColor(element, target.color, next);
  }

  if (target.kind === 'setting') {
    return {
      chartSettings: {
        ...resolveChartSettings(element),
        [target.key]: next,
      },
    };
  }

  if (target.kind === 'sunburstLevel') {
    const settings = resolveChartSettings(element);
    const levelColors = [...(settings.sunburstLevelColors ?? [])];
    while (levelColors.length <= target.depth) {
      levelColors.push(null);
    }
    levelColors[target.depth] = next;
    return { chartSettings: { ...settings, sunburstLevelColors: levelColors } };
  }

  if (target.kind === 'sunburstGroup') {
    const settings = resolveChartSettings(element);
    return {
      chartSettings: {
        ...settings,
        sunburstGroupColors: { ...(settings.sunburstGroupColors ?? {}), [target.name]: next },
      },
    };
  }

  if (target.kind === 'series') {
    return {
      data: {
        ...element.data,
        series: element.data.series.map((entry, index) =>
          index === target.seriesIndex ? { ...entry, color: next } : entry,
        ),
      },
    };
  }

  const length = Math.max(chartRowCount(element), element.data.rowColors?.length ?? 0);
  const rowColors = Array.from({ length }, (_, index) =>
    index === target.rowIndex ? next : (element.data.rowColors?.[index] ?? null),
  );
  // A cell color outranks the row color, so it has to move too or the swatch
  // would report a color the chart never paints.
  const series =
    target.pointSeriesIndex === null
      ? element.data.series
      : element.data.series.map((entry, index) => {
          if (index !== target.pointSeriesIndex) {
            return entry;
          }
          const pointLength = Math.max(entry.pointColors?.length ?? 0, target.rowIndex + 1);
          return {
            ...entry,
            pointColors: Array.from({ length: pointLength }, (_, pointIndex) =>
              pointIndex === target.rowIndex ? next : (entry.pointColors?.[pointIndex] ?? null),
            ),
          };
        });

  return { data: { ...element.data, series, rowColors } };
}
