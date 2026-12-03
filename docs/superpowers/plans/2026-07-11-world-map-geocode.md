# World Map Scope + Google Geocode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace China-only map charts with a US-default world/country geo pipeline, Inspector map-scope control, place search via Google Geocoding (server proxy), and data-table place picking.

**Architecture:** `MapScope` on `ChartElement` drives lazy `ensureMapRegistered` over `public/maps/{world,admin1/CC}.json`. Place labels stay in `ChartData.xAxis`; coords resolve region → cache → `/api/geocode/search` → Google. Inspector sets scope; data modal uses a place combobox for map charts.

**Tech Stack:** React 19, TypeScript, ECharts 6, Vitest, Vercel Node API routes, Google Geocoding API, Natural Earth–derived GeoJSON.

**Spec:** `docs/superpowers/specs/2026-07-11-world-map-geocode-design.md`

---

## File Structure

| File | Responsibility |
| --- | --- |
| `src/lib/mapScope.ts` | `MapScope` type, defaults, resolve helpers, ECharts map name |
| `src/lib/mapScope.test.ts` | Default / invalid scope tests |
| `src/lib/geoMaps.ts` | Lazy register world/country maps; region name/center lookup |
| `src/lib/geoMaps.test.ts` | Map name helpers; resolveRegionName with fixture |
| `src/lib/geocodeClient.ts` | Client search + coord resolve + localStorage cache |
| `src/lib/geocodeClient.test.ts` | Cache key / normalize; real Google when key present |
| `api/_lib/googleGeocode.ts` | Server Google Geocoding call |
| `api/geocode/search.ts` | `GET /api/geocode/search` handler |
| `scripts/build-maps.mjs` | Build world + admin1 packs + index from Natural Earth |
| `public/maps/world.json` | World countries |
| `public/maps/admin1/*.json` | Per-country admin1 (at least US; all available) |
| `public/maps/index.json` | Country catalog |
| `src/lib/canvasModel.ts` | Add `mapScope?` on `ChartElement` |
| `src/lib/chartTypes.ts` | US English sample map data |
| `src/lib/chartOptions.ts` | Use scope map name + async-friendly coord resolve |
| `src/components/EChartPreview.tsx` | `ensureMapRegistered(scope)` |
| `src/lib/canvasExport.ts` | Same ensure |
| `src/components/canvas/ElementInspector.tsx` | Map region UI |
| `src/components/canvas/PlaceCombobox.tsx` | Searchable place/region picker |
| `src/components/canvas/ChartDataTableModal.tsx` | Wire combobox for map category cells |
| Delete / stop using | `src/lib/chinaMap.ts`, `public/maps/china.json` |

---

### Task 1: MapScope helpers

**Files:**
- Create: `src/lib/mapScope.ts`
- Create: `src/lib/mapScope.test.ts`
- Modify: `src/lib/canvasModel.ts` (add `mapScope?: MapScope` to `ChartElement`)

- [ ] **Step 1: Write failing tests**

```ts
import { describe, expect, it } from 'vitest';
import { DEFAULT_MAP_SCOPE, echartsMapName, resolveMapScope } from './mapScope';

describe('resolveMapScope', () => {
  it('defaults to US country', () => {
    expect(resolveMapScope(undefined)).toEqual(DEFAULT_MAP_SCOPE);
    expect(DEFAULT_MAP_SCOPE).toEqual({ level: 'country', countryCode: 'US' });
  });

  it('rejects invalid country scope', () => {
    expect(resolveMapScope({ level: 'country' })).toEqual(DEFAULT_MAP_SCOPE);
    expect(resolveMapScope({ level: 'country', countryCode: '' })).toEqual(DEFAULT_MAP_SCOPE);
  });

  it('passes through world and valid country', () => {
    expect(resolveMapScope({ level: 'world' })).toEqual({ level: 'world' });
    expect(resolveMapScope({ level: 'country', countryCode: 'de' })).toEqual({
      level: 'country',
      countryCode: 'DE',
    });
  });
});

describe('echartsMapName', () => {
  it('maps scope to registered name', () => {
    expect(echartsMapName({ level: 'world' })).toBe('world');
    expect(echartsMapName({ level: 'country', countryCode: 'US' })).toBe('country-US');
  });
});
```

- [ ] **Step 2: Run test — expect FAIL**

Run: `npm test -- src/lib/mapScope.test.ts`

- [ ] **Step 3: Implement `mapScope.ts` + add field on `ChartElement`**

```ts
export type MapScope = {
  level: 'world' | 'country';
  countryCode?: string;
};

export const DEFAULT_MAP_SCOPE: MapScope = { level: 'country', countryCode: 'US' };

export function resolveMapScope(scope?: MapScope | null): MapScope {
  if (!scope) return DEFAULT_MAP_SCOPE;
  if (scope.level === 'world') return { level: 'world' };
  const code = scope.countryCode?.trim().toUpperCase();
  if (!code || !/^[A-Z]{2}$/.test(code)) return DEFAULT_MAP_SCOPE;
  return { level: 'country', countryCode: code };
}

export function echartsMapName(scope: MapScope): string {
  const resolved = resolveMapScope(scope);
  if (resolved.level === 'world') return 'world';
  return `country-${resolved.countryCode}`;
}
```

Add to `ChartElement`: `mapScope?: MapScope` (import type from `mapScope.ts` or define/re-export).

- [ ] **Step 4: Run tests — expect PASS**

---

### Task 2: Map asset build script + US/world GeoJSON

**Files:**
- Create: `scripts/build-maps.mjs`
- Create: `public/maps/world.json`, `public/maps/admin1/*.json`, `public/maps/index.json`

- [ ] **Step 1: Add script that downloads Natural Earth admin0/admin1 (or uses vendored zip), writes:**
  - simplified `world.json` (countries, `properties.name`, `properties.iso_a2` / `ISO_A2`)
  - `admin1/{CC}.json` per country with ≥1 admin1 feature
  - `index.json`: `{ countries: [{ code, name, hasAdmin1 }] }` sorted by name
- [ ] **Step 2: Run `node scripts/build-maps.mjs` and verify `US` has admin1 and `index.json` lists it**
- [ ] **Step 3: Add npm script `"build:maps": "node scripts/build-maps.mjs"`**

Note: Keep files under a reasonable size (simplify geometries). Prefer English `name` properties matching Google-ish labels where possible.

---

### Task 3: `geoMaps.ts` registration

**Files:**
- Create: `src/lib/geoMaps.ts`
- Create: `src/lib/geoMaps.test.ts`
- Delete usage of: `src/lib/chinaMap.ts` (remove file after call sites updated)

- [ ] **Step 1: Implement**

```ts
// ensureMapRegistered(scope) → fetch world or admin1/CC.json
// if admin1 404 → extract country feature(s) from world → register as country-CC
// track regionCenters Map per registered map name
// resolveRegionName(mapName, label), getRegionCenter(mapName, label)
// loadMapCatalog() → index.json
// isMapRegistered(mapName)
```

- [ ] **Step 2: Unit-test `echartsMapName` integration + region fuzzy match against a tiny inline GeoJSON fixture registered in test (or pure helpers extracted)**

---

### Task 4: Google geocode API

**Files:**
- Create: `api/_lib/googleGeocode.ts`
- Create: `api/geocode/search.ts`
- Create: `src/lib/geocodeClient.ts`
- Create: `src/lib/geocodeClient.test.ts`

- [ ] **Step 1: Server** — `getEnv('GOOGLE_MAPS_API_KEY')`, call  
  `https://maps.googleapis.com/maps/api/geocode/json?address=&components=country:XX&key=`  
  Map results to `{ id, name, kind, countryCode, admin1?, lat, lng }`.

- [ ] **Step 2: Handler** — GET only; query `q` required; optional `country`, `type`.

- [ ] **Step 3: Client** — `searchPlaces`, `resolveGeoCoord`, cache in `localStorage` key `chart-geo-coord-v1`.

- [ ] **Step 4: Integration test** — if `process.env.GOOGLE_MAPS_API_KEY` (or load via localEnv pattern) missing → `describe.skip`; else assert `searchPlaces('Austin', { country: 'US' })` returns a Texas result with lat/lng. Prefer testing server helper directly with real key when available in vitest env.

---

### Task 5: Wire chartOptions + preview + export

**Files:**
- Modify: `src/lib/chartOptions.ts`
- Modify: `src/components/EChartPreview.tsx`
- Modify: `src/lib/canvasExport.ts`
- Modify: `src/lib/chartTypes.ts` (US sample data)

- [ ] **Step 1: Replace `map: 'china'` / `isChinaMapRegistered` / `getGeoCoord` with scope-aware APIs**
- [ ] **Step 2: Area map uses `resolveRegionName` on current map; scatter/lines/pie use `resolveGeoCoord` (sync cache/region first; document that Google async may need ensure-before-render path)**  
  Practical approach: `EChartPreview` / export await `ensureMapRegistered` then `prefetchGeoCoords(labels, scope)` before `setOption` / render.
- [ ] **Step 3: Default samples → US states / cities in English
- [ ] **Step 4: Remove `chinaMap.ts` and `public/maps/china.json`

---

### Task 6: Inspector Map region UI

**Files:**
- Modify: `src/components/canvas/ElementInspector.tsx`
- Modify: `src/components/canvas/Inspector.module.css` (if needed)

- [ ] **Step 1: When `isMapChart(chartType)`, show World / Country radio or select + country combobox from `loadMapCatalog()`**
- [ ] **Step 2: `onChange({ mapScope: resolveMapScope(...) })`**

---

### Task 7: PlaceCombobox in data table

**Files:**
- Create: `src/components/canvas/PlaceCombobox.tsx`
- Create: `src/components/canvas/PlaceCombobox.module.css`
- Modify: `src/components/canvas/ChartDataTableModal.tsx`

- [ ] **Step 1: Combobox with Regions (from current map) + Places (Google debounced search)**
- [ ] **Step 2: For map charts, category column (col 0) and mapLines name cells use PlaceCombobox; still allow free text
- [ ] **Step 3: Pass `mapScope` from element into modal

---

### Task 8: Smoke verification

- [ ] **Step 1: `npm test`**
- [ ] **Step 2: Manual / `vercel dev`: map chart defaults to US; switch World; search Austin via geocode; export still works
- [ ] **Step 3: Confirm no remaining imports of `chinaMap`

---

## Spec coverage check

| Spec item | Task |
| --- | --- |
| MapScope + US default | 1 |
| world + admin1 assets, no China special | 2, 3, 5 |
| Google proxy + real API | 4 |
| chartOptions / preview / export | 5 |
| Inspector scope | 6 |
| Data table place picker | 7 |
| Error fallbacks | 3, 4, 5 |
| Retire chinaMap | 5 |

## Open items resolved in plan

- Country outline fallback: runtime extract from `world.json` when admin1 missing (Task 3)
- Cache: `localStorage` key `chart-geo-coord-v1` (Task 4)
