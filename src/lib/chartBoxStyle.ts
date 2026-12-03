import type { ChartSettings } from './chartSettings';

export type ChartBoxShadowPreset = 'none' | 'soft' | 'medium' | 'strong';

export type ChartBoxStyle = {
  backgroundColor?: string;
  borderColor?: string;
  borderRadius?: number;
  borderWidth?: number;
  /** Uniform inner inset around the chart content (px). Default 10. */
  padding?: number;
  shadow?: ChartBoxShadowPreset;
};

export const DEFAULT_CHART_BOX_PADDING = 10;

/** Minimal chart shape used by box-style helpers (avoids import cycle with canvasModel). */
export type ChartBoxStyleSource = {
  boxStyle?: ChartBoxStyle;
  chartSettings?: ChartSettings | null;
  chartStyle?: { backgroundColor?: string } | null;
};

export const CHART_BOX_SHADOW_PRESETS: {
  label: string;
  value: ChartBoxShadowPreset;
}[] = [
  { value: 'none', label: 'None' },
  { value: 'soft', label: 'Soft' },
  { value: 'medium', label: 'Medium' },
  { value: 'strong', label: 'Strong' },
];

const SHADOW_CSS: Record<Exclude<ChartBoxShadowPreset, 'none'>, string> = {
  soft: '0 2px 8px rgba(24, 34, 49, 0.12)',
  medium: '0 8px 24px rgba(24, 34, 49, 0.16)',
  strong: '0 16px 40px rgba(24, 34, 49, 0.22)',
};

export const CHART_BOX_SHADOW_CANVAS: Record<
  Exclude<ChartBoxShadowPreset, 'none'>,
  { blur: number; color: string; offsetX: number; offsetY: number }
> = {
  soft: { offsetX: 0, offsetY: 2, blur: 8, color: 'rgba(24, 34, 49, 0.12)' },
  medium: { offsetX: 0, offsetY: 8, blur: 24, color: 'rgba(24, 34, 49, 0.16)' },
  strong: { offsetX: 0, offsetY: 16, blur: 40, color: 'rgba(24, 34, 49, 0.22)' },
};

const DEFAULT_BORDER_COLOR = '#d0d7e2';

/** Short-lived per-side fields from an earlier revision; collapsed on resolve/migrate. */
type LegacyBoxPaddingSides = {
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
};

function isValidPadding(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function resolvePaddingValue(box: ChartBoxStyle & LegacyBoxPaddingSides): number {
  if (isValidPadding(box.padding)) {
    return box.padding;
  }
  const sides = [
    box.paddingTop,
    box.paddingRight,
    box.paddingBottom,
    box.paddingLeft,
  ].filter(isValidPadding);
  if (sides.length > 0) {
    return Math.max(...sides);
  }
  return DEFAULT_CHART_BOX_PADDING;
}

export function resolveChartBoxStyle(element: ChartBoxStyleSource): ChartBoxStyle {
  const box = (element.boxStyle ?? {}) as ChartBoxStyle & LegacyBoxPaddingSides;
  const legacyBackground =
    element.chartSettings?.backgroundColor ?? element.chartStyle?.backgroundColor;

  return {
    backgroundColor: box.backgroundColor ?? legacyBackground,
    borderColor: box.borderColor ?? DEFAULT_BORDER_COLOR,
    borderRadius: box.borderRadius ?? 0,
    borderWidth: box.borderWidth ?? 0,
    padding: resolvePaddingValue(box),
    shadow: box.shadow ?? 'none',
  };
}

export function getChartBoxInnerSize(
  outer: { width: number; height: number },
  box: ChartBoxStyle,
): { width: number; height: number } {
  const padding = resolvePaddingValue(box);
  return {
    width: Math.max(1, outer.width - padding * 2),
    height: Math.max(1, outer.height - padding * 2),
  };
}

/** Move chartSettings.backgroundColor into boxStyle and strip it from settings. */
export function migrateChartElementBoxStyle(element: ChartBoxStyleSource): {
  boxStyle?: ChartBoxStyle;
  chartSettings?: ChartSettings;
} {
  const settings = element.chartSettings ? { ...element.chartSettings } : undefined;
  const legacyBackground =
    settings?.backgroundColor ?? element.chartStyle?.backgroundColor;
  if (settings && 'backgroundColor' in settings) {
    delete settings.backgroundColor;
  }

  const existing = (element.boxStyle ?? {}) as ChartBoxStyle & LegacyBoxPaddingSides;
  const {
    paddingTop: _pt,
    paddingRight: _pr,
    paddingBottom: _pb,
    paddingLeft: _pl,
    ...rest
  } = existing;
  const collapsedPadding =
    isValidPadding(existing.padding) ||
    isValidPadding(_pt) ||
    isValidPadding(_pr) ||
    isValidPadding(_pb) ||
    isValidPadding(_pl)
      ? resolvePaddingValue(existing)
      : undefined;

  const boxStyle: ChartBoxStyle = {
    ...rest,
    backgroundColor: rest.backgroundColor ?? legacyBackground,
    ...(collapsedPadding !== undefined ? { padding: collapsedPadding } : null),
  };

  const hasBoxFields =
    boxStyle.backgroundColor !== undefined ||
    boxStyle.borderColor !== undefined ||
    boxStyle.borderRadius !== undefined ||
    boxStyle.borderWidth !== undefined ||
    boxStyle.padding !== undefined ||
    boxStyle.shadow !== undefined;

  return {
    boxStyle: hasBoxFields ? boxStyle : element.boxStyle,
    chartSettings: settings,
  };
}

export function chartBoxShadowCss(
  preset?: ChartBoxShadowPreset,
): string | undefined {
  if (!preset || preset === 'none') {
    return undefined;
  }
  return SHADOW_CSS[preset];
}

/** CSS `filter` form so shadows follow the painted alpha (shape paths, not the frame). */
export function chartBoxDropShadowCss(
  preset?: ChartBoxShadowPreset,
): string | undefined {
  const css = chartBoxShadowCss(preset);
  return css ? `drop-shadow(${css})` : undefined;
}

export function patchChartBoxStyle(
  current: ChartBoxStyle | undefined,
  patch: Partial<ChartBoxStyle>,
): ChartBoxStyle {
  return { ...current, ...patch };
}
