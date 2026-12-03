export type DisplayUnit = 'px' | 'mm' | 'cm' | 'in';
export type DisplayDpi = 96 | 150 | 300;

export type CanvasDisplaySettings = {
  displayUnit: DisplayUnit;
  dpi: DisplayDpi;
};

export const DEFAULT_DISPLAY_SETTINGS: CanvasDisplaySettings = {
  displayUnit: 'px',
  dpi: 96,
};

const UNITS_PER_INCH: Record<Exclude<DisplayUnit, 'px'>, number> = {
  in: 1,
  cm: 2.54,
  mm: 25.4,
};

export const DISPLAY_UNITS: DisplayUnit[] = ['px', 'mm', 'cm', 'in'];
export const DISPLAY_DPIS: DisplayDpi[] = [96, 150, 300];

export function isDisplayUnit(value: unknown): value is DisplayUnit {
  return value === 'px' || value === 'mm' || value === 'cm' || value === 'in';
}

export function isDisplayDpi(value: unknown): value is DisplayDpi {
  return value === 96 || value === 150 || value === 300;
}

export function normalizeDisplaySettings(
  settings?: Partial<CanvasDisplaySettings> | null,
): CanvasDisplaySettings {
  return {
    displayUnit: isDisplayUnit(settings?.displayUnit)
      ? settings.displayUnit
      : DEFAULT_DISPLAY_SETTINGS.displayUnit,
    dpi: isDisplayDpi(settings?.dpi) ? settings.dpi : DEFAULT_DISPLAY_SETTINGS.dpi,
  };
}

/** Convert a value in the given unit to integer pixels. */
export function physicalToPx(value: number, unit: DisplayUnit, dpi: DisplayDpi): number {
  if (unit === 'px') {
    return Math.round(value);
  }
  return Math.round(value * (dpi / UNITS_PER_INCH[unit]));
}

/** Convert pixels to the given unit (raw float). */
export function pxToPhysical(px: number, unit: DisplayUnit, dpi: DisplayDpi): number {
  if (unit === 'px') {
    return px;
  }
  return px * (UNITS_PER_INCH[unit] / dpi);
}

/** Rounded value suitable for number inputs. */
export function formatPhysicalValue(
  px: number,
  unit: DisplayUnit,
  dpi: DisplayDpi = 96,
): number {
  const raw = pxToPhysical(px, unit, dpi);
  if (unit === 'px') {
    return Math.round(raw);
  }
  return Math.round(raw * 100) / 100;
}

export function isPhysicalUnit(unit: DisplayUnit): boolean {
  return unit !== 'px';
}
