/**
 * Map chart geographic scope (world vs country).
 * Author: Mike
 */

export type MapScope = {
  /** World country outlines, or a single country (admin1 or outline). */
  level: 'world' | 'country';
  /** ISO 3166-1 alpha-2; required when level === 'country'. */
  countryCode?: string;
};

export const DEFAULT_MAP_SCOPE: MapScope = { level: 'country', countryCode: 'US' };

/** Normalize persisted / partial scope; invalid → US country default. */
export function resolveMapScope(scope?: MapScope | null): MapScope {
  if (!scope) {
    return { ...DEFAULT_MAP_SCOPE };
  }
  if (scope.level === 'world') {
    return { level: 'world' };
  }
  // Treat legacy/unknown levels (e.g. old "city") as country when code is valid.
  // Taiwan is published as part of China maps — coerce TW → CN.
  let code = scope.countryCode?.trim().toUpperCase();
  if (code === 'TW') {
    code = 'CN';
  }
  if (!code || !/^[A-Z]{2}$/.test(code)) {
    return { ...DEFAULT_MAP_SCOPE };
  }
  return { level: 'country', countryCode: code };
}

/** ECharts registerMap / series.map name for a scope. */
export function echartsMapName(scope: MapScope): string {
  const resolved = resolveMapScope(scope);
  if (resolved.level === 'world') {
    return 'world';
  }
  return `country-${resolved.countryCode}`;
}

/** Case-insensitive fuzzy match for country pickers. */
export function fuzzyMatch(query: string, ...parts: Array<string | null | undefined>): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return true;
  }
  return parts.some((part) => (part ?? '').toLowerCase().includes(needle));
}
