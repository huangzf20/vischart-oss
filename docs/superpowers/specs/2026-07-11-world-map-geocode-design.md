# World Map Scope + Place Geocoding Design

**Date:** 2026-07-11  
**Author:** Mike  
**Status:** Approved for planning

## Problem

Map charts currently hardcode a China GeoJSON (`china` map) and a small hand-written Chinese city coordinate table. The product targets US/EU users and needs:

1. World and per-country map bases (admin1 / states-provinces when available)
2. User-selectable map scope (world vs country)
3. Searchable country/city picking when editing map data
4. Real Google Geocoding for place coordinates (server-proxied API key)

## Goals

1. Unified geo pipeline for all countries — **no China-special path**
2. Default map scope: United States (`US`)
3. World country outlines + per-country admin1 when data exists; otherwise fall back to country outline
4. Inspector control to switch World / Country
5. Data-table place combobox (regions on current map + Google places)
6. Server proxy `/api/geocode/*` using `GOOGLE_MAPS_API_KEY`
7. English-first UI and English place names aligned with GeoJSON / Google

## Non-Goals

- City/county-level base maps (admin2+)
- Client-side Google API key / direct browser calls to Google
- Replacing ECharts map with Mapbox/Google Maps SDK basemap
- Multilingual place UI
- Mock/stub geocoding at runtime or in tests (use real Google; skip tests if key missing)

## Decisions (locked)

| Topic | Choice |
| --- | --- |
| Approach | Local GeoJSON packs + Google place search via server proxy |
| Default scope | `{ level: 'country', countryCode: 'US' }` |
| China handling | Same as any other country; retire `china.json` / `chinaMap.ts` special logic |
| Country drill-down | Switch registered map to that country’s admin1 (or outline fallback) |
| Admin1 coverage | Ship all countries available from the chosen open dataset; missing → country outline |
| City data | Google Geocoding (real API), not a static world city list |
| API key | Server-only `GOOGLE_MAPS_API_KEY` (same pattern as Unsplash) |
| UI language | English |
| Place names in data | Stored as display strings in `data.xAxis` (and link endpoints); coords resolved at render |

## Data Model

### MapScope on ChartElement

```ts
type MapScope = {
  /** World country outlines, or a single country (admin1 or outline). */
  level: 'world' | 'country';
  /** ISO 3166-1 alpha-2; required when level === 'country'. */
  countryCode?: string;
};
```

- Add optional `mapScope?: MapScope` on `ChartElement`
- Resolver: missing / invalid → `{ level: 'country', countryCode: 'US' }`
- Non-map chart kinds ignore `mapScope`
- All four map kinds (`map`, `mapLines`, `mapScatter`, `mapPie`) share one `mapScope`

### Chart data (unchanged shape)

- Categories / place labels remain in `ChartData.xAxis` (and series names for mapLines targets as today)
- Do **not** persist lat/lng into canvas document JSON
- Coordinates resolved at render via local region match → cache → Google

### Sample / default map data

- Replace Chinese province/city samples with US-oriented English defaults (e.g. states / major US cities)

## Geo Resources & Registration

### Files

| Asset | Role | Load |
| --- | --- | --- |
| `public/maps/world.json` | World admin0 (countries) | Lazy on first world scope |
| `public/maps/admin1/{CC}.json` | Per-country states/provinces | Lazy when that country is selected |
| `public/maps/index.json` | Catalog: country code, English name, `hasAdmin1` | Lazy on first map UI / ensure |

### ECharts map names

- `world`
- `country-US`, `country-DE`, … (one registered map per country scope)

### API

- `ensureMapRegistered(scope: MapScope): Promise<boolean>`
- On missing admin1: register country outline derived from world feature(s) (or prebuilt outline file) under the same `country-{CC}` name
- Preview (`EChartPreview`) and export (`canvasExport`) both call ensure before render

### Build pipeline

- Script generates maps + index from a commercially usable open dataset (e.g. Natural Earth admin0/admin1)
- Runtime does not scrape third-party map CDNs

### Retirement

- Remove or replace `src/lib/chinaMap.ts` with generic `geoMaps.ts` (or equivalent)
- Remove `public/maps/china.json` once US/world assets are in place
- Delete hardcoded Chinese `CITY_COORDS` table; region centers come from GeoJSON properties; cities from Google + cache

## Google Geocoding

### Server

- `GET /api/geocode/search?q=&country=&type=country|admin1|locality`
- Implementation under `api/geocode/` + `api/_lib/googleGeocode.ts`, mirroring Unsplash handlers
- Env: `GOOGLE_MAPS_API_KEY`
- Response items: `{ id, name, kind, countryCode, admin1?, lat, lng }`
- Basic validation, method checks, and rate-limit friendly errors

### Client

- `searchPlaces(query, opts)` → `/api/geocode/search`
- `resolveGeoCoord(name, scope)` order:
  1. Exact/fuzzy match against current registered map region names
  2. In-memory / `localStorage` coord cache
  3. Google search (write-through cache)
- Map series builders batch-resolve labels before building scatter/lines/pie positions
- Unresolved points are skipped (chart still renders)

### Cache

- Key: `normalize(name) + '|' + (countryCode ?? '')`
- Value: `{ lat, lng, kind, name }`
- Long TTL acceptable (coordinates rarely change)
- Cache is client-side only; not part of saved document

### Tests

- Use **real** Google Geocoding when `GOOGLE_MAPS_API_KEY` is present
- If key is absent, skip geocode integration tests (do not mock Google responses)

## UI

### Inspector (map charts only)

- **Map region**
  - `World`
  - `Country` + searchable country combobox (English labels, store ISO code)
- Changing scope triggers `ensureMapRegistered` for the new scope
- Optional: when scope changes and data is still the previous default sample, swap to scope-appropriate English sample labels

### Data table modal (map charts)

- Category column cells (and mapLines endpoint name fields as applicable) use a **searchable combobox** instead of plain text only
- Result groups:
  1. **Regions** — names from the currently registered map
  2. **Places** — Google Geocoding results (filtered by current country when scope is country)
- Selecting a place writes the display `name` into the cell; coordinates go to cache only
- Free-typed text remains allowed; unresolved names skip at render

### Copy

- English: “World”, “Country”, “Search places…”, “Map unavailable”, etc.

## Error Handling

| Case | Behavior |
| --- | --- |
| Admin1 file missing | Fall back to country outline; no hard failure |
| GeoJSON load failure | Show “Loading map…” / “Map unavailable” graphic |
| Missing Google API key | Search API returns clear error; local region matching still works |
| Google quota / network error | Surface retryable error; cached coords still work |
| Unresolvable place name | Skip that point; do not fail entire chart |

## Compatibility

- Documents without `mapScope` → default US country scope
- Legacy Chinese labels: no dedicated compatibility layer; render if they happen to match, otherwise skip
- Export offscreen path shares the same ensure + resolve pipeline as preview

## Architecture Sketch

```
ChartElement.mapScope
        │
        ▼
ensureMapRegistered(scope) ──► /maps/world.json | /maps/admin1/CC.json
        │
        ▼
buildMapOption / geo series ──► resolveGeoCoord(label)
                                    │
                         region match → cache → /api/geocode/search → Google
```

## Implementation Notes (for planning)

1. Introduce `MapScope` + defaults before swapping render hardcodes off `china`
2. Land map assets + `ensureMapRegistered` with US default working end-to-end
3. Add geocode API + client cache + wire scatter/lines/pie
4. Inspector map region control
5. Data-table place combobox
6. Remove China-specific modules and samples
7. Export path verification

## Open Items for Implementation Plan (not blockers)

- Exact Natural Earth (or alternate) packaging script and simplification tolerance
- Whether country outlines are sliced at build time into `admin1`-missing fallbacks or extracted at runtime from `world.json`
- localStorage cache size / eviction policy details
