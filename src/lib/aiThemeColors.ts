import type { ResolvedBrand } from './brandModel';

/** Max theme colors the AI Generation / SVG panels accept. Author: Mike */
export const AI_THEME_COLOR_MAX = 3;

const DEFAULT_SEED = '#3157f6';

export function defaultAiThemeColorSeed(): string {
  return DEFAULT_SEED;
}

/** Prefill up to three colors from the active brand (brand colors first). */
export function themeColorsFromBrand(brand: ResolvedBrand | null | undefined): string[] {
  if (!brand) {
    return [];
  }
  return [...brand.brandColors, ...brand.chartExtensionColors].slice(0, AI_THEME_COLOR_MAX);
}
