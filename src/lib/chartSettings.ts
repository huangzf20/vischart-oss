/**
 * Per-chart-kind settings: defaults, field schemas, migrate/resolve.
 * @author Mike
 */
import type { ChartElement, ChartKind, ChartPatternPresetId } from './canvasModel';
import {
  getChartGroup,
  isBarLikeChart,
  isCartesianChart,
  isHierarchyTreeChart,
  isLineLikeChart,
  isMapChart,
  isSingleValueChart,
} from './chartTypes';
import { CANVAS_BODY_FONT_FAMILY } from './fonts';

export type ChartTextStyle = {
  color?: string;
  fontFamily?: string;
  fontSize?: number;
};

export type ChartTitleAlign = 'left' | 'center' | 'right';

export type ChartLegendAlign = ChartTitleAlign;

export type ChartLegendVerticalAlign = 'top' | 'bottom';

export type ChartTitleStyle = ChartTextStyle & {
  fontWeight?: 400 | 600 | 700 | 800;
};

export type ChartSettingsFieldPlacement = 'inspector' | 'modal';

export type ChartSettingsFieldDef = {
  control:
    | 'color'
    | 'mapScope'
    | 'number'
    | 'select'
    | 'seriesMultiSelect'
    | 'sunburstColors'
    | 'text'
    | 'textStyle'
    | 'title'
    | 'titleAlign'
    | 'titleStyle'
    | 'titleWeight'
    | 'toggle';
  /** When set, field reads/writes ChartElement instead of chartSettings */
  elementKey?: 'labelSeriesIndex' | 'mapScope' | 'title' | 'valueSeriesIndex';
  key: string;
  label: string;
  placement: ChartSettingsFieldPlacement;
  /** Same row id → adjacent inspector fields render side by side */
  row?: string;
  visibleWhen?: { equals: unknown; key: string };
};

/** Flat settings bag used at runtime for every kind (kind-specific keys optional). */
export type ChartSettings = {
  /** @deprecated Prefer ChartElement.boxStyle.backgroundColor; migrated on document load. */
  backgroundColor?: string;
  barBorderRadius?: number;
  /** Non-stacked bars only: radius on the base (axis) end. Stacked ignores this. */
  barBottomRadius?: number;
  barWidth?: number;
  /** Pie / donut / rose slice corner radius */
  borderRadius?: number;
  /** Pie / donut / rose angular gap between slices (degrees). Default 0. */
  padAngle?: number;
  /** Gauge: arc start angle in degrees. Default 180. endAngle is fixed at 0. */
  startAngle?: number;
  /** Gauge / Score Ring: arc / ring stroke width in px. */
  gaugeLineWidth?: number;
  /** Gauge: show axis ticks / split lines / scale labels. Default true. */
  showGaugeTicks?: boolean;
  /** Gauge: show category name under the needle. Default true. */
  showCategoryName?: boolean;
  /** Map charts: base region fill color */
  mapAreaColor?: string;
  /** Map charts: region border/edge color */
  mapBorderColor?: string;
  /** mapLines: stroke color for relation lines */
  mapLineColor?: string;
  /** Area map color scale: low end of the gradient */
  visualMapMinColor?: string;
  /** Area map color scale: high end of the gradient */
  visualMapMaxColor?: string;
  /** Diverging bar: negative (left) bar color */
  divergingLeftColor?: string;
  /** Diverging bar: positive (right) bar color */
  divergingRightColor?: string;
  /** Diverging bar: fill texture for negative (left) bars */
  divergingLeftPattern?: ChartPatternPresetId | null;
  /** Diverging bar: fill texture for positive (right) bars */
  divergingRightPattern?: ChartPatternPresetId | null;
  /** Candlestick: rising (close >= open) body / border color */
  candlestickRisingColor?: string;
  /** Candlestick: falling (close < open) body / border color */
  candlestickFallingColor?: string;
  /**
   * Waterfall: where the Total category is placed on the category axis.
   * Vertical: left/right. Horizontal: start/end (top/bottom).
   */
  waterfallTotalPosition?: 'left' | 'right';
  /** Line / multiLine: dashed stroke. Default false. */
  lineDashed?: boolean;
  /** Grouped bar: series indexes rendered as lines instead of bars */
  lineSeriesIndexes?: number[];
  lineWidth?: number;
  /** Basic scatter: marker diameter in px. Default 12. */
  symbolSize?: number;
  /** Bar / pie fill pattern tile scale. Default 1; range ~0.5–5. */
  patternScale?: number;
  showAxisLine?: boolean;
  showGridLines?: boolean;
  /** Cartesian grid line stroke color. Default `#edf1f7`. */
  gridLineColor?: string;
  /** Cartesian grid line stroke width in px. Default `1`. */
  gridLineWidth?: number;
  showLegend?: boolean;
  /** Legend horizontal align along the top/bottom edge. Default `center`. */
  legendAlign?: ChartLegendAlign;
  /** Legend vertical edge. Default `bottom`. */
  legendVerticalAlign?: ChartLegendVerticalAlign;
  /** Legend label font: family / size / color. */
  legendStyle?: ChartTextStyle;
  /** Line charts: show markers on data points. Default true. */
  showLinePoints?: boolean;
  /** Line / multiLine: arrow marker on the last point. Default false. */
  showLineEndArrow?: boolean;
  showTitle?: boolean;
  /** Chart title horizontal position. Defaults vary by kind (cartesian left, pie/map center). */
  titleAlign?: ChartTitleAlign;
  /** Chart title font: family / size / color / weight. */
  titleStyle?: ChartTitleStyle;
  showValueLabels?: boolean;
  /** Value label text before the number (bar/line/scatter). */
  valueLabelPrefix?: string;
  /** Value label text after the number (bar/line/scatter). */
  valueLabelUnit?: string;
  showVisualMap?: boolean;
  showXAxis?: boolean;
  showYAxis?: boolean;
  smooth?: boolean;
  stacked?: boolean;
  /** Hierarchy tree node disk diameter (px) */
  treeNodeSize?: number;
  /** Hierarchy tree node fill / stroke color */
  treeNodeColor?: string;
  /** Hierarchy tree edge / link color */
  treeLineColor?: string;
  /**
   * Sunburst label rotation.
   * `none` maps to ECharts rotate `0` (upright).
   */
  sunburstLabelRotate?: 'radial' | 'tangential' | 'none';
  /** Sunburst: solid disk (true) vs ring with inner hole (false). Default true. */
  sunburstSolid?: boolean;
  /** Sunburst segment corner radius in px. Default 4. */
  sunburstBorderRadius?: number;
  /** Sunburst segment border width in px. Default 2. */
  sunburstBorderWidth?: number;
  /** Sunburst segment border / gap color. Default #fff. */
  sunburstBorderColor?: string;
  /**
   * Sunburst coloring strategy in the data modal.
   * Defaults to `group` for Groups charts and `level` for Levels charts.
   */
  sunburstColorMode?: 'level' | 'group';
  /** Level coloring: color per depth level; index 0 = innermost (level 1). */
  sunburstLevelColors?: (string | null)[];
  /** Group coloring: base color keyed by level-2 group name. */
  sunburstGroupColors?: Record<string, string>;
  valueLabelStyle?: ChartTextStyle;
  visualMapOrient?: 'horizontal' | 'vertical';
  xAxisLabelStyle?: ChartTextStyle;
  yAxisLabelStyle?: ChartTextStyle;
};

/** Legacy flat style from older documents */
export type LegacyChartStyle = {
  backgroundColor?: string;
  barWidth?: number;
  lineWidth?: number;
  showAxis?: boolean;
  showGridLines?: boolean;
  showLegend?: boolean;
  showTitle?: boolean;
  showValueLabels?: boolean;
  showVisualMap?: boolean;
  showXAxis?: boolean;
  showYAxis?: boolean;
  smooth?: boolean;
  stacked?: boolean;
  visualMapOrient?: 'horizontal' | 'vertical';
};

export const DEFAULT_AXIS_LABEL_STYLE: ChartTextStyle = {
  color: '#748094',
  fontFamily: CANVAS_BODY_FONT_FAMILY,
};

export const DEFAULT_VALUE_LABEL_STYLE: ChartTextStyle = {
  color: '#425166',
  fontFamily: CANVAS_BODY_FONT_FAMILY,
};

/** Matches previous hardcoded titleOption look (size still scales via chartOptions). */
export const DEFAULT_TITLE_STYLE: ChartTitleStyle = {
  color: '#182231',
  fontFamily: CANVAS_BODY_FONT_FAMILY,
  fontWeight: 800,
};

/**
 * Align defaults mirror historical `baseOption(ctx, centered)` usage:
 * cartesian / scatter / heatmap / candlestick / progress / pictorial → left;
 * pie / map / graph / tree / sunburst / calendar / radar / funnel / pyramid / gauge → center.
 */
export function defaultTitleAlignForKind(kind: ChartKind): ChartTitleAlign {
  const group = getChartGroup(kind);
  if (
    group === 'pie' ||
    group === 'graph' ||
    group === 'tree' ||
    group === 'sunburst' ||
    group === 'map' ||
    kind === 'calendarHeatmap' ||
    kind === 'verticalCalendarHeatmap' ||
    kind === 'radar' ||
    kind === 'funnel' ||
    kind === 'pyramid' ||
    kind === 'gauge' ||
    kind === 'gaugeRing'
  ) {
    return 'center';
  }
  return 'left';
}

function cloneTitleStyle(style: ChartTitleStyle): ChartTitleStyle {
  return { ...style };
}

function titleDefaults(kind: ChartKind): Pick<ChartSettings, 'titleAlign' | 'titleStyle'> {
  return {
    titleAlign: defaultTitleAlignForKind(kind),
    titleStyle: cloneTitleStyle(DEFAULT_TITLE_STYLE),
  };
}

type KindRegistryEntry = {
  defaults: ChartSettings;
  fields: ChartSettingsFieldDef[];
};

function cloneStyle(style: ChartTextStyle): ChartTextStyle {
  return { ...style };
}

function barLikeTextDefaults(): Pick<
  ChartSettings,
  | 'barBorderRadius'
  | 'barBottomRadius'
  | 'barWidth'
  | 'valueLabelStyle'
  | 'xAxisLabelStyle'
  | 'yAxisLabelStyle'
> {
  return {
    barBorderRadius: 6,
    barBottomRadius: 2,
    barWidth: 18,
    valueLabelStyle: cloneStyle(DEFAULT_VALUE_LABEL_STYLE),
    xAxisLabelStyle: cloneStyle(DEFAULT_AXIS_LABEL_STYLE),
    yAxisLabelStyle: cloneStyle(DEFAULT_AXIS_LABEL_STYLE),
  };
}

function lineLikeTextDefaults(): Pick<
  ChartSettings,
  'valueLabelStyle' | 'xAxisLabelStyle' | 'yAxisLabelStyle'
> {
  return {
    valueLabelStyle: cloneStyle(DEFAULT_VALUE_LABEL_STYLE),
    xAxisLabelStyle: cloneStyle(DEFAULT_AXIS_LABEL_STYLE),
    yAxisLabelStyle: cloneStyle(DEFAULT_AXIS_LABEL_STYLE),
  };
}

function inspectorAppearance(): ChartSettingsFieldDef[] {
  return [
    { key: 'showTitle', label: 'Show title', control: 'toggle', placement: 'inspector' },
    {
      key: 'title',
      label: 'Title',
      control: 'title',
      placement: 'inspector',
      elementKey: 'title',
      visibleWhen: { key: 'showTitle', equals: true },
    },
    {
      key: 'titleStyle',
      label: 'Title font',
      control: 'titleStyle',
      placement: 'inspector',
      visibleWhen: { key: 'showTitle', equals: true },
    },
    {
      key: 'titleWeight',
      label: 'Title weight',
      control: 'titleWeight',
      placement: 'inspector',
      row: 'titleWeightAlign',
      visibleWhen: { key: 'showTitle', equals: true },
    },
    {
      key: 'titleAlign',
      label: 'Title align',
      control: 'titleAlign',
      placement: 'inspector',
      row: 'titleWeightAlign',
      visibleWhen: { key: 'showTitle', equals: true },
    },
  ];
}

function inspectorShowLegend(): ChartSettingsFieldDef[] {
  return [
    { key: 'showLegend', label: 'Show legend', control: 'toggle', placement: 'inspector' },
    {
      key: 'legendAlign',
      label: 'Legend align',
      control: 'select',
      placement: 'inspector',
      row: 'legendPlacement',
      visibleWhen: { key: 'showLegend', equals: true },
    },
    {
      key: 'legendVerticalAlign',
      label: 'Legend position',
      control: 'select',
      placement: 'inspector',
      row: 'legendPlacement',
      visibleWhen: { key: 'showLegend', equals: true },
    },
    {
      key: 'legendStyle',
      label: 'Legend labels',
      control: 'textStyle',
      placement: 'inspector',
      visibleWhen: { key: 'showLegend', equals: true },
    },
  ];
}

function inspectorLegendValueLabels(): ChartSettingsFieldDef[] {
  return [
    ...inspectorShowLegend(),
    { key: 'showValueLabels', label: 'Value labels', control: 'toggle', placement: 'inspector' },
  ];
}

function inspectorCartesian(opts?: { includeTextStyles?: boolean }): ChartSettingsFieldDef[] {
  const includeText = opts?.includeTextStyles ?? false;
  const fields: ChartSettingsFieldDef[] = [
    { key: 'showXAxis', label: 'Show X axis', control: 'toggle', placement: 'inspector' },
  ];
  if (includeText) {
    fields.push({
      key: 'xAxisLabelStyle',
      label: 'X axis labels',
      control: 'textStyle',
      placement: 'inspector',
      visibleWhen: { key: 'showXAxis', equals: true },
    });
  }
  fields.push({ key: 'showYAxis', label: 'Show Y axis', control: 'toggle', placement: 'inspector' });
  if (includeText) {
    fields.push({
      key: 'yAxisLabelStyle',
      label: 'Y axis labels',
      control: 'textStyle',
      placement: 'inspector',
      visibleWhen: { key: 'showYAxis', equals: true },
    });
  }
  fields.push({
    key: 'showGridLines',
    label: 'Show grid lines',
    control: 'toggle',
    placement: 'inspector',
  });
  fields.push(
    {
      key: 'gridLineColor',
      label: 'Grid color',
      control: 'color',
      placement: 'inspector',
      row: 'gridLineStyle',
      visibleWhen: { key: 'showGridLines', equals: true },
    },
    {
      key: 'gridLineWidth',
      label: 'Width',
      control: 'number',
      placement: 'inspector',
      row: 'gridLineStyle',
      visibleWhen: { key: 'showGridLines', equals: true },
    },
  );
  fields.push({
    key: 'showAxisLine',
    label: 'Show axis line',
    control: 'toggle',
    placement: 'inspector',
  });
  return fields;
}

function inspectorValueLabelStyle(): ChartSettingsFieldDef[] {
  return [
    {
      key: 'valueLabelStyle',
      label: 'Value labels',
      control: 'textStyle',
      placement: 'inspector',
      visibleWhen: { key: 'showValueLabels', equals: true },
    },
  ];
}

/** Prefix / unit for cartesian value labels (bar / line / scatter groups). */
function inspectorValueLabelAffix(): ChartSettingsFieldDef[] {
  return [
    {
      key: 'valueLabelPrefix',
      label: 'Value Prefix',
      control: 'text',
      placement: 'inspector',
      row: 'valueLabelAffix',
      visibleWhen: { key: 'showValueLabels', equals: true },
    },
    {
      key: 'valueLabelUnit',
      label: 'Unit',
      control: 'text',
      placement: 'inspector',
      row: 'valueLabelAffix',
      visibleWhen: { key: 'showValueLabels', equals: true },
    },
  ];
}

function inspectorBarWidth(): ChartSettingsFieldDef[] {
  return [{ key: 'barWidth', label: 'Bar Width', control: 'number', placement: 'inspector' }];
}

function inspectorBarChrome(opts?: { includeBottomRadius?: boolean }): ChartSettingsFieldDef[] {
  const includeBottom = opts?.includeBottomRadius ?? true;
  const fields: ChartSettingsFieldDef[] = [
    ...inspectorBarWidth(),
    {
      key: 'barBorderRadius',
      label: 'Bar head radius',
      control: 'number',
      placement: 'inspector',
      ...(includeBottom ? { row: 'barRadius' } : {}),
    },
  ];
  if (includeBottom) {
    fields.push({
      key: 'barBottomRadius',
      label: 'Bottom radius',
      control: 'number',
      placement: 'inspector',
      row: 'barRadius',
    });
  }
  return fields;
}

function modalMapScope(): ChartSettingsFieldDef[] {
  return [
    {
      key: 'mapScope',
      label: 'Map region',
      control: 'mapScope',
      placement: 'modal',
      elementKey: 'mapScope',
    },
  ];
}

function modalLabelSeries(): ChartSettingsFieldDef[] {
  return [
    {
      key: 'labelSeriesIndex',
      label: 'Labels — axis names',
      control: 'select',
      placement: 'modal',
      elementKey: 'labelSeriesIndex',
    },
  ];
}

function modalValueSeries(): ChartSettingsFieldDef[] {
  return [
    {
      key: 'valueSeriesIndex',
      label: 'Values — axis values',
      control: 'select',
      placement: 'modal',
      elementKey: 'valueSeriesIndex',
    },
  ];
}

function basicBarFields(): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    ...inspectorBarChrome(),
    { key: 'showValueLabels', label: 'Value labels', control: 'toggle', placement: 'inspector' },
    ...inspectorValueLabelStyle(),
    ...inspectorValueLabelAffix(),
    ...inspectorCartesian({ includeTextStyles: true }),
    ...modalLabelSeries(),
  ];
}

function otherBarFields(): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    ...inspectorBarChrome(),
    ...inspectorLegendValueLabels(),
    ...inspectorValueLabelStyle(),
    ...inspectorValueLabelAffix(),
    ...inspectorCartesian({ includeTextStyles: true }),
    ...modalLabelSeries(),
  ];
}

function groupedBarFields(): ChartSettingsFieldDef[] {
  return [
    ...otherBarFields(),
    {
      key: 'lineSeriesIndexes',
      label: 'Line Series',
      control: 'seriesMultiSelect',
      placement: 'modal',
    },
  ];
}

function stackedBarFields(): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    ...inspectorBarChrome({ includeBottomRadius: false }),
    ...inspectorLegendValueLabels(),
    ...inspectorValueLabelStyle(),
    ...inspectorValueLabelAffix(),
    ...inspectorCartesian({ includeTextStyles: true }),
    ...modalLabelSeries(),
  ];
}

/** Waterfall: stacked look (no head radius); Total position select; no legend. */
function waterfallFields(): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    ...inspectorBarWidth(),
    { key: 'showValueLabels', label: 'Value labels', control: 'toggle', placement: 'inspector' },
    ...inspectorValueLabelStyle(),
    ...inspectorValueLabelAffix(),
    ...inspectorCartesian({ includeTextStyles: true }),
    {
      key: 'waterfallTotalPosition',
      label: 'Total position',
      control: 'select',
      placement: 'inspector',
    },
    ...modalLabelSeries(),
  ];
}

/** Diverging bar: no Y-axis / grid / legend toggles (layout is fixed). */
function divergingBarFields(): ChartSettingsFieldDef[] {
  return [
    ...otherBarFields().filter(
      (field) =>
        field.key !== 'showYAxis' &&
        field.key !== 'showGridLines' &&
        field.key !== 'gridLineColor' &&
        field.key !== 'gridLineWidth' &&
        field.key !== 'yAxisLabelStyle' &&
        field.key !== 'showLegend' &&
        field.key !== 'legendAlign' &&
        field.key !== 'legendVerticalAlign' &&
        field.key !== 'legendStyle',
    ),
    {
      key: 'divergingLeftColor',
      label: 'Left bars',
      control: 'color',
      placement: 'modal',
    },
    {
      key: 'divergingRightColor',
      label: 'Right bars',
      control: 'color',
      placement: 'modal',
    },
  ];
}

/** Pictorial bar: symbol layout is fixed — no legend / grid / axis-line / bar chrome. */
function pictorialBarFields(): ChartSettingsFieldDef[] {
  return otherBarFields().filter(
    (field) =>
      field.key !== 'showLegend' &&
      field.key !== 'legendAlign' &&
      field.key !== 'legendVerticalAlign' &&
      field.key !== 'legendStyle' &&
      field.key !== 'showGridLines' &&
      field.key !== 'gridLineColor' &&
      field.key !== 'gridLineWidth' &&
      field.key !== 'showAxisLine' &&
      field.key !== 'showXAxis' &&
      field.key !== 'xAxisLabelStyle' &&
      field.key !== 'barWidth' &&
      field.key !== 'barBorderRadius' &&
      field.key !== 'barBottomRadius',
  );
}

function lineFields(options?: { includeEndArrow?: boolean; includeDashed?: boolean }): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    ...inspectorShowLegend(),
    ...(options?.includeEndArrow
      ? [
          {
            key: 'showLineEndArrow' as const,
            label: 'Show end arrow',
            control: 'toggle' as const,
            placement: 'inspector' as const,
          },
        ]
      : []),
    ...(options?.includeDashed
      ? [
          {
            key: 'lineDashed' as const,
            label: 'Dashed line',
            control: 'toggle' as const,
            placement: 'inspector' as const,
          },
        ]
      : []),
    { key: 'showValueLabels', label: 'Value labels', control: 'toggle', placement: 'inspector' },
    ...inspectorValueLabelStyle(),
    ...inspectorValueLabelAffix(),
    ...inspectorCartesian({ includeTextStyles: true }),
    { key: 'lineWidth', label: 'Line Width', control: 'number', placement: 'inspector' },
    { key: 'smooth', label: 'Smooth lines', control: 'toggle', placement: 'inspector' },
    { key: 'showLinePoints', label: 'Show points', control: 'toggle', placement: 'inspector' },
    ...modalLabelSeries(),
  ];
}

function pieFields(): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    ...inspectorLegendValueLabels(),
    ...inspectorValueLabelStyle(),
    { key: 'borderRadius', label: 'Border radius', control: 'number', placement: 'inspector' },
    { key: 'padAngle', label: 'Pad angle', control: 'number', placement: 'inspector' },
    ...modalLabelSeries(),
    ...modalValueSeries(),
  ];
}

function pieLikeFields(includeValueSeries: boolean): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    ...inspectorLegendValueLabels(),
    ...modalLabelSeries(),
    ...(includeValueSeries ? modalValueSeries() : []),
  ];
}

function gaugeFields(opts?: { includeStartAngle?: boolean }): ChartSettingsFieldDef[] {
  const fields: ChartSettingsFieldDef[] = [...inspectorAppearance()];
  if (opts?.includeStartAngle) {
    fields.push({
      key: 'startAngle',
      label: 'Start angle',
      control: 'number',
      placement: 'inspector',
    });
  }
  fields.push(
    { key: 'gaugeLineWidth', label: 'Ring width', control: 'number', placement: 'inspector' },
    { key: 'showGaugeTicks', label: 'Show ticks', control: 'toggle', placement: 'inspector' },
    { key: 'showCategoryName', label: 'Category name', control: 'toggle', placement: 'inspector' },
    { key: 'showValueLabels', label: 'Value label', control: 'toggle', placement: 'inspector' },
    ...inspectorValueLabelStyle(),
    ...modalLabelSeries(),
    ...modalValueSeries(),
  );
  return fields;
}

function progressBarFields(): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    { key: 'barWidth', label: 'Bar height', control: 'number', placement: 'inspector' },
    { key: 'showValueLabels', label: 'Value label', control: 'toggle', placement: 'inspector' },
    ...inspectorValueLabelStyle(),
    ...modalLabelSeries(),
    ...modalValueSeries(),
  ];
}

function scatterFields(kind: ChartKind): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    { key: 'showValueLabels', label: 'Value labels', control: 'toggle', placement: 'inspector' },
    ...inspectorValueLabelStyle(),
    ...inspectorValueLabelAffix(),
    ...inspectorCartesian({ includeTextStyles: true }),
    kind === 'scatter'
      ? { key: 'symbolSize', label: 'Symbol Size', control: 'number', placement: 'inspector' }
      : { key: 'lineWidth', label: 'Line Width', control: 'number', placement: 'inspector' },
    ...modalLabelSeries(),
  ];
}

function bubbleFields(): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    ...inspectorShowLegend(),
    { key: 'showValueLabels', label: 'Value labels', control: 'toggle', placement: 'inspector' },
    ...inspectorValueLabelStyle(),
    ...inspectorValueLabelAffix(),
    ...inspectorCartesian({ includeTextStyles: true }),
    ...modalLabelSeries(),
  ];
}

function inspectorHeatmapAxes(): ChartSettingsFieldDef[] {
  return [
    { key: 'showXAxis', label: 'Show X axis', control: 'toggle', placement: 'inspector' },
    {
      key: 'xAxisLabelStyle',
      label: 'X axis labels',
      control: 'textStyle',
      placement: 'inspector',
      visibleWhen: { key: 'showXAxis', equals: true },
    },
    { key: 'showYAxis', label: 'Show Y axis', control: 'toggle', placement: 'inspector' },
    {
      key: 'yAxisLabelStyle',
      label: 'Y axis labels',
      control: 'textStyle',
      placement: 'inspector',
      visibleWhen: { key: 'showYAxis', equals: true },
    },
  ];
}

function inspectorVisualMapToggle(): ChartSettingsFieldDef[] {
  return [
    { key: 'showVisualMap', label: 'Color scale', control: 'toggle', placement: 'inspector' },
    {
      key: 'visualMapOrient',
      label: 'Color scale layout',
      control: 'select',
      placement: 'inspector',
      visibleWhen: { key: 'showVisualMap', equals: true },
    },
  ];
}

function heatmapCartesianFields(): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    ...inspectorHeatmapAxes(),
    ...inspectorVisualMapToggle(),
    ...modalLabelSeries(),
  ];
}

function calendarHeatmapFields(): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    ...inspectorVisualMapToggle(),
    ...modalLabelSeries(),
  ];
}

function mapFields(areaMap: boolean): ChartSettingsFieldDef[] {
  const fields: ChartSettingsFieldDef[] = [
    ...inspectorAppearance(),
    { key: 'mapScope', label: 'Map region', control: 'mapScope', placement: 'inspector', elementKey: 'mapScope' },
    { key: 'mapAreaColor', label: 'Fill color', control: 'color', placement: 'inspector', row: 'mapColors' },
    { key: 'mapBorderColor', label: 'Border color', control: 'color', placement: 'inspector', row: 'mapColors' },
  ];
  if (areaMap) {
    fields.push(...inspectorVisualMapToggle());
  }
  fields.push(...modalMapScope(), ...modalLabelSeries(), ...modalValueSeries());
  return fields;
}

function mapLinesFields(): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    { key: 'mapScope', label: 'Map region', control: 'mapScope', placement: 'inspector', elementKey: 'mapScope' },
    { key: 'mapAreaColor', label: 'Fill color', control: 'color', placement: 'inspector', row: 'mapColors' },
    { key: 'mapBorderColor', label: 'Border color', control: 'color', placement: 'inspector', row: 'mapColors' },
    { key: 'mapLineColor', label: 'Line color', control: 'color', placement: 'inspector' },
    { key: 'lineWidth', label: 'Line Width', control: 'number', placement: 'inspector' },
    { key: 'showValueLabels', label: 'City labels', control: 'toggle', placement: 'inspector' },
    ...modalMapScope(),
  ];
}

function mapPieFields(): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    { key: 'mapScope', label: 'Map region', control: 'mapScope', placement: 'inspector', elementKey: 'mapScope' },
    { key: 'mapAreaColor', label: 'Fill color', control: 'color', placement: 'inspector', row: 'mapColors' },
    { key: 'mapBorderColor', label: 'Border color', control: 'color', placement: 'inspector', row: 'mapColors' },
    ...inspectorShowLegend(),
    ...modalMapScope(),
    ...modalLabelSeries(),
  ];
}

function simpleLegendValueFields(): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    ...inspectorLegendValueLabels(),
    ...inspectorValueLabelStyle(),
    ...modalLabelSeries(),
  ];
}

function graphFields(): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    { key: 'showValueLabels', label: 'Value labels', control: 'toggle', placement: 'inspector' },
    ...inspectorValueLabelStyle(),
    ...modalLabelSeries(),
  ];
}

function treeFields(): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    { key: 'showValueLabels', label: 'Value labels', control: 'toggle', placement: 'inspector' },
    ...inspectorValueLabelStyle(),
    ...modalLabelSeries(),
  ];
}

function sunburstFields(): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    { key: 'sunburstSolid', label: 'Solid', control: 'toggle', placement: 'inspector' },
    {
      key: 'sunburstBorderRadius',
      label: 'Corner radius',
      control: 'number',
      placement: 'inspector',
      row: 'sunburstBorder',
    },
    {
      key: 'sunburstBorderWidth',
      label: 'Border width',
      control: 'number',
      placement: 'inspector',
      row: 'sunburstBorder',
    },
    {
      key: 'sunburstBorderColor',
      label: 'Border color',
      control: 'color',
      placement: 'inspector',
    },
    { key: 'showValueLabels', label: 'Value labels', control: 'toggle', placement: 'inspector' },
    ...inspectorValueLabelStyle(),
    {
      key: 'sunburstLabelRotate',
      label: 'Label rotate',
      control: 'select',
      placement: 'inspector',
      visibleWhen: { key: 'showValueLabels', equals: true },
    },
    {
      key: 'sunburstColorMode',
      label: 'Color mode',
      control: 'select',
      placement: 'modal',
    },
    {
      key: 'sunburstColors',
      label: 'Colors',
      control: 'sunburstColors',
      placement: 'modal',
    },
    ...modalLabelSeries(),
  ];
}

function hierarchyTreeFields(): ChartSettingsFieldDef[] {
  return [
    ...inspectorAppearance(),
    { key: 'showValueLabels', label: 'Value labels', control: 'toggle', placement: 'inspector' },
    ...inspectorValueLabelStyle(),
    {
      key: 'treeNodeSize',
      label: 'Node size',
      control: 'number',
      placement: 'inspector',
      row: 'treeNode',
    },
    {
      key: 'treeNodeColor',
      label: 'Node color',
      control: 'color',
      placement: 'inspector',
      row: 'treeNode',
    },
    {
      key: 'treeLineColor',
      label: 'Line color',
      control: 'color',
      placement: 'inspector',
    },
    ...modalLabelSeries(),
  ];
}

function buildDefaultsForKind(kind: ChartKind): ChartSettings {
  if (kind === 'bar') {
    return {
      showTitle: true,
      ...titleDefaults(kind),
      showLegend: false,
      stacked: false,
      showValueLabels: true,
      showXAxis: true,
      showYAxis: false,
      showGridLines: false,
      gridLineColor: '#edf1f7',
      gridLineWidth: 1,
      showAxisLine: false,
      ...barLikeTextDefaults(),
    };
  }
  if (kind === 'horizontalBar') {
    return {
      showTitle: true,
      ...titleDefaults(kind),
      showLegend: false,
      stacked: false,
      showValueLabels: true,
      showXAxis: false,
      showYAxis: true,
      showGridLines: false,
      gridLineColor: '#edf1f7',
      gridLineWidth: 1,
      showAxisLine: false,
      ...barLikeTextDefaults(),
    };
  }

  const group = getChartGroup(kind);
  const horizontal =
    kind === 'categoryHorizontalBar' ||
    kind === 'groupedHorizontalBar' ||
    kind === 'stackedHorizontalBar' ||
    kind === 'percentStackedHorizontalBar' ||
    kind === 'divergingBar' ||
    kind === 'horizontalWaterfall';

  const base: ChartSettings = {
    showTitle: true,
    ...titleDefaults(kind),
    showValueLabels: isSingleValueChart(kind) || horizontal,
    showXAxis: horizontal ? false : true,
    showYAxis: true,
    showGridLines: true,
    showAxisLine: false,
  };

  if (
    kind === 'categoryBar' ||
    kind === 'groupedBar' ||
    kind === 'stackedBar' ||
    kind === 'percentStackedBar'
  ) {
    base.showYAxis = false;
    base.showValueLabels = true;
  }

  if (group === 'bar' || group === 'line' || group === 'scatter') {
    base.gridLineColor = '#edf1f7';
    base.gridLineWidth = 1;
  }
  if (group === 'bar') {
    base.showGridLines = false;
  }
  if (isBarLikeChart(kind)) {
    Object.assign(base, barLikeTextDefaults());
  }
  if (kind === 'groupedBar' || kind === 'groupedHorizontalBar') {
    base.showLegend = true;
  }
  if (kind === 'groupedBar') {
    base.lineSeriesIndexes = [];
    base.smooth = true;
    base.lineWidth = 3;
  }
  if (kind === 'divergingBar') {
    base.divergingLeftColor = '#ea4335';
    base.divergingRightColor = '#4285f4';
    base.showLegend = false;
  }
  if (kind === 'waterfall' || kind === 'horizontalWaterfall') {
    base.waterfallTotalPosition = 'left';
    base.showLegend = false;
    base.showValueLabels = true;
    if (kind === 'waterfall') {
      base.showYAxis = false;
    }
  }
  if (isLineLikeChart(kind)) {
    base.smooth = true;
    base.lineWidth = 3;
  }
  if (group === 'line') {
    base.showYAxis = false;
    base.showGridLines = false;
    base.showLinePoints = true;
    Object.assign(base, lineLikeTextDefaults());
  }
  if (kind === 'line' || kind === 'multiLine') {
    base.showLineEndArrow = false;
    base.lineDashed = false;
    base.showValueLabels = true;
  }
  if (kind === 'map') {
    base.showVisualMap = true;
    base.visualMapOrient = 'horizontal';
    base.visualMapMinColor = '#eef3fd';
    base.visualMapMaxColor = '#4285f4';
  }
  if (isMapChart(kind)) {
    base.mapAreaColor = '#e8eef8';
    base.mapBorderColor = '#9aadc8';
  }
  if (kind === 'mapLines') {
    base.lineWidth = 2;
    base.mapLineColor = '#4338ca';
    base.showValueLabels = true;
  }
  if (kind === 'mapPie') {
    base.showLegend = true;
  }
  if (group === 'pie' || kind === 'funnel' || kind === 'pyramid' || kind === 'gauge' || kind === 'gaugeRing') {
    base.showValueLabels = true;
  }
  if (kind === 'gauge') {
    base.startAngle = 180;
    base.gaugeLineWidth = 16;
    base.showGaugeTicks = true;
    base.showCategoryName = true;
    base.valueLabelStyle = cloneStyle(DEFAULT_VALUE_LABEL_STYLE);
  }
  if (kind === 'gaugeRing') {
    base.gaugeLineWidth = 18;
    base.showGaugeTicks = false;
    base.showCategoryName = true;
    base.valueLabelStyle = cloneStyle(DEFAULT_VALUE_LABEL_STYLE);
  }
  if (kind === 'progressBar') {
    base.barWidth = 16;
    base.showValueLabels = true;
    base.valueLabelStyle = cloneStyle(DEFAULT_VALUE_LABEL_STYLE);
  }
  if (group === 'pie') {
    // Match previous hardcoded look: basic pie slightly sharper than donut/rose.
    base.borderRadius = kind === 'pie' ? 4 : 8;
    base.padAngle = 0;
    base.valueLabelStyle = cloneStyle(DEFAULT_VALUE_LABEL_STYLE);
  }
  if (kind === 'funnel' || kind === 'pyramid') {
    // Inside-funnel labels stay white by default for contrast on colored stages.
    base.valueLabelStyle = { ...cloneStyle(DEFAULT_VALUE_LABEL_STYLE), color: '#fff' };
  }
  if (kind === 'radar') {
    base.valueLabelStyle = cloneStyle(DEFAULT_VALUE_LABEL_STYLE);
  }
  if (group === 'scatter') {
    base.showLegend = false;
    base.showValueLabels = false;
    base.showXAxis = true;
    base.showYAxis = true;
    base.showGridLines = false;
    if (kind === 'scatter') {
      base.symbolSize = 12;
    } else if (kind !== 'bubble') {
      base.lineWidth = 3;
    }
    Object.assign(base, lineLikeTextDefaults());
  }
  if (kind === 'bubble') {
    base.showLegend = true;
  }
  if (kind === 'heatmap' || kind === 'calendarHeatmap' || kind === 'verticalCalendarHeatmap') {
    base.showLegend = false;
    base.showVisualMap = true;
    base.visualMapOrient = 'horizontal';
    base.visualMapMinColor = '#eef3fd';
    base.visualMapMaxColor = '#4285f4';
  }
  if (kind === 'heatmap') {
    base.showXAxis = true;
    base.showYAxis = true;
    base.xAxisLabelStyle = cloneStyle(DEFAULT_AXIS_LABEL_STYLE);
    base.yAxisLabelStyle = cloneStyle(DEFAULT_AXIS_LABEL_STYLE);
  }
  if (kind === 'candlestick') {
    base.xAxisLabelStyle = cloneStyle(DEFAULT_AXIS_LABEL_STYLE);
    base.yAxisLabelStyle = cloneStyle(DEFAULT_AXIS_LABEL_STYLE);
    base.gridLineColor = '#edf1f7';
    base.gridLineWidth = 1;
    base.candlestickRisingColor = '#34a853';
    base.candlestickFallingColor = '#ea4335';
  }
  if (group === 'graph') {
    base.showLegend = false;
    base.showValueLabels = true;
    base.valueLabelStyle = cloneStyle(DEFAULT_VALUE_LABEL_STYLE);
  }
  if (group === 'tree' || group === 'sunburst') {
    base.showLegend = false;
    base.showValueLabels = true;
    base.valueLabelStyle = cloneStyle(DEFAULT_VALUE_LABEL_STYLE);
  }
  if (kind === 'sunburst' || kind === 'sunburstLevel') {
    base.sunburstLabelRotate = 'radial';
    base.sunburstSolid = true;
    base.sunburstBorderRadius = 4;
    base.sunburstBorderWidth = 2;
    base.sunburstBorderColor = '#ffffff';
    base.sunburstColorMode = kind === 'sunburstLevel' ? 'level' : 'group';
    base.sunburstLevelColors = [];
    base.sunburstGroupColors = {};
  }
  if (isHierarchyTreeChart(kind)) {
    base.treeNodeSize = kind === 'radialTree' ? 7 : 10;
    base.treeNodeColor = '#10b981';
    base.treeLineColor = '#c6d2e8';
  }
  return base;
}

function buildFieldsForKind(kind: ChartKind): ChartSettingsFieldDef[] {
  if (kind === 'bar' || kind === 'horizontalBar') {
    return basicBarFields();
  }
  if (kind === 'groupedBar') {
    return groupedBarFields();
  }
  if (
    kind === 'stackedBar' ||
    kind === 'stackedHorizontalBar' ||
    kind === 'percentStackedBar' ||
    kind === 'percentStackedHorizontalBar'
  ) {
    return stackedBarFields();
  }
  if (kind === 'divergingBar') {
    return divergingBarFields();
  }
  if (kind === 'waterfall' || kind === 'horizontalWaterfall') {
    return waterfallFields();
  }
  if (kind === 'mapLines') {
    return mapLinesFields();
  }
  if (kind === 'mapPie') {
    return mapPieFields();
  }
  if (isMapChart(kind)) {
    return mapFields(kind === 'map');
  }
  if (kind === 'pictorialBar') {
    return pictorialBarFields();
  }
  if (getChartGroup(kind) === 'bar') {
    return otherBarFields();
  }
  if (kind === 'line' || kind === 'multiLine') {
    return lineFields({ includeEndArrow: true, includeDashed: true });
  }
  if (getChartGroup(kind) === 'line') {
    return lineFields();
  }
  if (getChartGroup(kind) === 'pie') {
    return pieFields();
  }
  if (kind === 'funnel' || kind === 'pyramid') {
    return [
      ...inspectorAppearance(),
      ...inspectorLegendValueLabels(),
      ...inspectorValueLabelStyle(),
      ...modalLabelSeries(),
      ...modalValueSeries(),
    ];
  }
  if (kind === 'gauge') {
    return gaugeFields({ includeStartAngle: true });
  }
  if (kind === 'gaugeRing') {
    return gaugeFields();
  }
  if (kind === 'progressBar') {
    return progressBarFields();
  }
  if (kind === 'bubble') {
    return bubbleFields();
  }
  if (getChartGroup(kind) === 'scatter') {
    return scatterFields(kind);
  }
  if (kind === 'heatmap') {
    return heatmapCartesianFields();
  }
  if (kind === 'calendarHeatmap' || kind === 'verticalCalendarHeatmap') {
    return calendarHeatmapFields();
  }
  if (kind === 'candlestick') {
    return [
      ...inspectorAppearance(),
      {
        key: 'candlestickRisingColor',
        label: 'Rising',
        control: 'color',
        placement: 'inspector',
        row: 'candlestickColors',
      },
      {
        key: 'candlestickFallingColor',
        label: 'Falling',
        control: 'color',
        placement: 'inspector',
        row: 'candlestickColors',
      },
      ...inspectorCartesian({ includeTextStyles: true }),
      ...modalLabelSeries(),
    ];
  }
  if (getChartGroup(kind) === 'graph') {
    return graphFields();
  }
  if (getChartGroup(kind) === 'tree') {
    return isHierarchyTreeChart(kind) ? hierarchyTreeFields() : treeFields();
  }
  if (getChartGroup(kind) === 'sunburst') {
    return sunburstFields();
  }
  if (isLineLikeChart(kind) && getChartGroup(kind) === 'scatter') {
    return scatterFields(kind);
  }
  if (isCartesianChart(kind)) {
    return [
      ...inspectorAppearance(),
      ...inspectorLegendValueLabels(),
      ...inspectorCartesian(),
      ...modalLabelSeries(),
    ];
  }
  if (isSingleValueChart(kind)) {
    return pieLikeFields(true);
  }
  return simpleLegendValueFields();
}

const kindList: ChartKind[] = [
  'bar',
  'horizontalBar',
  'categoryBar',
  'categoryHorizontalBar',
  'groupedBar',
  'groupedHorizontalBar',
  'stackedBar',
  'stackedHorizontalBar',
  'percentStackedBar',
  'percentStackedHorizontalBar',
  'divergingBar',
  'waterfall',
  'horizontalWaterfall',
  'line',
  'multiLine',
  'area',
  'stackedArea',
  'pie',
  'donut',
  'halfDonut',
  'rose',
  'scatter',
  'bubble',
  'scatterExponential',
  'scatterLinear',
  'scatterPolynomial',
  'heatmap',
  'calendarHeatmap',
  'verticalCalendarHeatmap',
  'graph',
  'circularGraph',
  'sankey',
  'verticalSankey',
  'treeLR',
  'treeRL',
  'treeTB',
  'treeBT',
  'radialTree',
  'treemap',
  'sunburst',
  'sunburstLevel',
  'map',
  'mapLines',
  'mapScatter',
  'mapPie',
  'candlestick',
  'radar',
  'funnel',
  'pyramid',
  'gauge',
  'gaugeRing',
  'progressBar',
  'pictorialBar',
];

const registry: Record<ChartKind, KindRegistryEntry> = Object.fromEntries(
  kindList.map((kind) => {
    const fields = buildFieldsForKind(kind);
    const defaults = buildDefaultsForKind(kind);
    if (fields.some((field) => field.key === 'legendStyle')) {
      defaults.legendStyle = cloneStyle(DEFAULT_AXIS_LABEL_STYLE);
      defaults.legendAlign = defaults.legendAlign ?? 'center';
      defaults.legendVerticalAlign = defaults.legendVerticalAlign ?? 'bottom';
    }
    return [kind, { defaults, fields }];
  }),
) as Record<ChartKind, KindRegistryEntry>;

export function getDefaultChartSettings(kind: ChartKind): ChartSettings {
  const entry = registry[kind];
  return structuredClone(entry?.defaults ?? { showTitle: true });
}

const TITLE_FIELD_KEYS = new Set([
  'showTitle',
  'title',
  'titleStyle',
  'titleWeight',
  'titleAlign',
]);

export function settingsFieldsFor(kind: ChartKind): ChartSettingsFieldDef[] {
  const fields = registry[kind]?.fields ?? inspectorAppearance();
  const titleFields = fields.filter((field) => TITLE_FIELD_KEYS.has(field.key));
  const rest = fields.filter((field) => !TITLE_FIELD_KEYS.has(field.key));
  const inspector = rest.filter((field) => field.placement === 'inspector');
  const modal = rest.filter((field) => field.placement !== 'inspector');
  // Inspector trailing order: … → Show title → Title → Title font → Weight | Title align
  return [...inspector, ...titleFields, ...modal];
}

export function migrateChartSettings(
  kind: ChartKind,
  legacy?: LegacyChartStyle | null,
  existing?: ChartSettings | null,
): ChartSettings {
  const defaults = getDefaultChartSettings(kind);
  const fromLegacy: ChartSettings = legacy
    ? {
        backgroundColor: legacy.backgroundColor,
        showTitle: legacy.showTitle,
        showLegend: legacy.showLegend,
        showXAxis: legacy.showXAxis ?? legacy.showAxis,
        showYAxis: legacy.showYAxis ?? legacy.showAxis,
        showGridLines: legacy.showGridLines,
        showValueLabels: legacy.showValueLabels,
        smooth: legacy.smooth,
        stacked: legacy.stacked,
        barWidth: legacy.barWidth,
        lineWidth: legacy.lineWidth,
        showVisualMap: legacy.showVisualMap,
        visualMapOrient: legacy.visualMapOrient,
      }
    : {};
  const cleanedLegacy = Object.fromEntries(
    Object.entries(fromLegacy).filter(([, value]) => value !== undefined),
  ) as ChartSettings;
  const cleanedExisting = existing
    ? (Object.fromEntries(
        Object.entries(existing).filter(([, value]) => value !== undefined),
      ) as ChartSettings)
    : {};
  const merged: ChartSettings = { ...defaults, ...cleanedLegacy, ...cleanedExisting };
  if (
    kind === 'bar' ||
    kind === 'horizontalBar' ||
    kind === 'divergingBar' ||
    kind === 'waterfall' ||
    kind === 'horizontalWaterfall'
  ) {
    merged.showLegend = false;
  }
  if (getChartGroup(kind) === 'scatter' && kind !== 'bubble') {
    merged.showLegend = false;
  }
  if (kind === 'heatmap' || kind === 'calendarHeatmap' || kind === 'verticalCalendarHeatmap') {
    merged.showLegend = false;
  }
  if (getChartGroup(kind) === 'graph') {
    merged.showLegend = false;
  }
  if (getChartGroup(kind) === 'tree') {
    merged.showLegend = false;
  }
  if (kind === 'bar' || kind === 'horizontalBar') {
    merged.stacked = false;
  }
  return merged;
}

export function resolveChartSettings(chart: ChartElement): ChartSettings {
  const legacy = (chart as ChartElement & { chartStyle?: LegacyChartStyle }).chartStyle;
  return migrateChartSettings(chart.chartType, legacy, chart.chartSettings);
}

function isWaterfallKind(kind: ChartKind): boolean {
  return kind === 'waterfall' || kind === 'horizontalWaterfall';
}

export function switchChartSettings(
  previousKind: ChartKind,
  nextKind: ChartKind,
  previous: ChartSettings,
): ChartSettings {
  const next = getDefaultChartSettings(nextKind);
  const switched: ChartSettings = {
    ...next,
    showTitle: previous.showTitle,
    titleAlign: previous.titleAlign ?? next.titleAlign,
    titleStyle: previous.titleStyle
      ? cloneTitleStyle(previous.titleStyle)
      : next.titleStyle,
  };
  if (next.legendAlign !== undefined && previous.legendAlign) {
    switched.legendAlign = previous.legendAlign;
  }
  if (next.legendVerticalAlign !== undefined && previous.legendVerticalAlign) {
    switched.legendVerticalAlign = previous.legendVerticalAlign;
  }
  if (isWaterfallKind(previousKind) && isWaterfallKind(nextKind) && previous.waterfallTotalPosition) {
    switched.waterfallTotalPosition = previous.waterfallTotalPosition;
  }
  return switched;
}
