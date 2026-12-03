/**
 * Client-side place search and coordinate resolution for map charts.
 * Author: Mike
 */
import { authHeaders } from './apiAuth';
import { echartsMapName, resolveMapScope, type MapScope } from './mapScope';
import { getRegionCenter, resolveRegionName } from './geoMaps';

export type GeocodePlaceKind = 'country' | 'admin1' | 'locality' | 'other';

export type GeocodePlace = {
  id: string;
  name: string;
  kind: GeocodePlaceKind;
  countryCode: string | null;
  admin1: string | null;
  lat: number;
  lng: number;
};

const CACHE_KEY = 'chart-geo-coord-v1';

type CacheEntry = {
  lat: number;
  lng: number;
  kind: GeocodePlaceKind;
  name: string;
};

type CacheStore = Record<string, CacheEntry>;

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function cacheKey(name: string, countryCode?: string | null): string {
  return `${normalizeName(name)}|${(countryCode ?? '').toUpperCase()}`;
}

function readCache(): CacheStore {
  if (typeof localStorage === 'undefined') {
    return {};
  }
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) {
      return {};
    }
    return JSON.parse(raw) as CacheStore;
  } catch {
    return {};
  }
}

function writeCache(store: CacheStore) {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(store));
  } catch {
    // quota — ignore
  }
}

export function getCachedCoord(name: string, countryCode?: string | null): [number, number] | null {
  const entry = readCache()[cacheKey(name, countryCode)];
  if (!entry) {
    return null;
  }
  return [entry.lng, entry.lat];
}

export function setCachedCoord(
  name: string,
  countryCode: string | null | undefined,
  entry: CacheEntry,
) {
  const store = readCache();
  store[cacheKey(name, countryCode)] = entry;
  writeCache(store);
}

export async function searchPlaces(
  query: string,
  opts: { country?: string; type?: GeocodePlaceKind | 'any' } = {},
): Promise<GeocodePlace[]> {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }
  const params = new URLSearchParams({ q: trimmed });
  if (opts.country) {
    params.set('country', opts.country);
  }
  if (opts.type) {
    params.set('type', opts.type);
  }
  const response = await fetch(`/api/geocode/search?${params.toString()}`, {
    headers: await authHeaders(),
  });
  const body = (await response.json()) as { places?: GeocodePlace[]; message?: string };
  if (!response.ok) {
    throw new Error(body.message ?? `Geocode search failed (${response.status})`);
  }
  return body.places ?? [];
}

/** Sync lookup: region centers + localStorage cache only. */
export function resolveGeoCoordSync(name: string, scope?: MapScope | null): [number, number] | null {
  const resolved = resolveMapScope(scope);
  const mapName = echartsMapName(resolved);
  const region = getRegionCenter(mapName, name);
  if (region) {
    return region;
  }
  return getCachedCoord(name, resolved.level === 'world' ? null : resolved.countryCode ?? null);
}

/**
 * Names that returned no coordinate this session (empty result or backend error).
 * Prevents re-hammering the geocode API — and the `vercel dev` server behind it —
 * every time a map chart re-renders. Cleared on page reload.
 */
const unresolvedThisSession = new Set<string>();
/** In-flight lookups, so concurrent prefetch of the same name fires one request. */
const inFlight = new Map<string, Promise<[number, number] | null>>();

/** Forget session-level negative results (e.g. after configuring an API key). */
export function clearUnresolvedGeoCache(): void {
  unresolvedThisSession.clear();
}

/** Resolve lng/lat: region → cache → Google (cached, deduped, negative-cached). */
export async function resolveGeoCoord(
  name: string,
  scope?: MapScope | null,
): Promise<[number, number] | null> {
  const trimmed = name.trim();
  if (!trimmed) {
    return null;
  }
  const sync = resolveGeoCoordSync(trimmed, scope);
  if (sync) {
    return sync;
  }

  const resolved = resolveMapScope(scope);
  const country = resolved.level === 'world' ? undefined : resolved.countryCode;
  const key = cacheKey(trimmed, country);

  if (unresolvedThisSession.has(key)) {
    return null;
  }
  const pending = inFlight.get(key);
  if (pending) {
    return pending;
  }

  const request = (async (): Promise<[number, number] | null> => {
    try {
      const places = await searchPlaces(trimmed, { country, type: 'any' });
      const best = places[0];
      if (!best) {
        unresolvedThisSession.add(key);
        return null;
      }
      setCachedCoord(trimmed, country ?? best.countryCode, {
        lat: best.lat,
        lng: best.lng,
        kind: best.kind,
        name: best.name,
      });
      // Also cache under the canonical display name
      if (best.name !== trimmed) {
        setCachedCoord(best.name, country ?? best.countryCode, {
          lat: best.lat,
          lng: best.lng,
          kind: best.kind,
          name: best.name,
        });
      }
      return [best.lng, best.lat];
    } catch {
      // Backend error (missing key / network): stop retrying until reload.
      unresolvedThisSession.add(key);
      return null;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, request);
  return request;
}

/** Prefetch coordinates for many labels before building chart options. */
export async function prefetchGeoCoords(
  names: string[],
  scope?: MapScope | null,
): Promise<void> {
  const unique = [...new Set(names.map((name) => name.trim()).filter(Boolean))];
  await Promise.all(unique.map((name) => resolveGeoCoord(name, scope)));
}

export function matchRegionOrPass(mapName: string, name: string): string | null {
  return resolveRegionName(mapName, name);
}
