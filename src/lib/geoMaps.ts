/**
 * Lazy registration of world / country GeoJSON maps for map chart kinds.
 * Author: Mike
 */
import * as echarts from 'echarts';
import { chinaRegionAliasCandidates } from './chinaRegionNames';
import { echartsMapName, resolveMapScope, type MapScope } from './mapScope';

type GeoFeature = {
  type?: string;
  properties?: {
    name?: string;
    iso_a2?: string;
    center?: [number, number];
  };
  geometry?: {
    type: string;
    coordinates: unknown;
  };
};

type GeoCollection = {
  type?: string;
  features?: GeoFeature[];
};

export type MapCountryInfo = {
  code: string;
  name: string;
  hasAdmin1: boolean;
};

/** Bump when public/maps packs change and in-memory ECharts maps must reload. */
const MAP_ASSETS_REVISION = '2026-07-15-cn-en';

const registeredMaps = new Set<string>();
const registeredRevision = new Map<string, string>();
const loadingMaps = new Map<string, Promise<boolean>>();
/** mapName → region name → center */
const regionCentersByMap = new Map<string, Map<string, [number, number]>>();

let catalog: MapCountryInfo[] | null = null;
let catalogLoading: Promise<MapCountryInfo[]> | null = null;
let worldCache: GeoCollection | null = null;
let worldLoading: Promise<GeoCollection | null> | null = null;
let worldCacheRevision: string | null = null;

function ingestCenters(mapName: string, geoJson: GeoCollection) {
  const centers = new Map<string, [number, number]>();
  for (const feature of geoJson.features ?? []) {
    const name = feature.properties?.name?.trim();
    if (!name) {
      continue;
    }
    const center = feature.properties?.center;
    if (Array.isArray(center) && center.length === 2) {
      centers.set(name, [center[0], center[1]]);
    }
  }
  regionCentersByMap.set(mapName, centers);
}

async function fetchGeoJson(url: string): Promise<GeoCollection | null> {
  const separator = url.includes('?') ? '&' : '?';
  const response = await fetch(`${url}${separator}v=${MAP_ASSETS_REVISION}`, {
    cache: 'no-store',
  });
  if (!response.ok) {
    return null;
  }
  return (await response.json()) as GeoCollection;
}

async function loadWorld(): Promise<GeoCollection | null> {
  if (worldCache && worldCacheRevision === MAP_ASSETS_REVISION) {
    return worldCache;
  }
  if (!worldLoading) {
    worldLoading = fetchGeoJson('/maps/world.json')
      .then((geo) => {
        worldCache = geo;
        worldCacheRevision = MAP_ASSETS_REVISION;
        return geo;
      })
      .catch(() => {
        worldLoading = null;
        return null;
      });
  }
  return worldLoading;
}

function extractCountryFromWorld(world: GeoCollection, countryCode: string): GeoCollection | null {
  const code = countryCode.toUpperCase();
  const features = (world.features ?? []).filter(
    (feature) => feature.properties?.iso_a2?.toUpperCase() === code,
  );
  if (features.length === 0) {
    return null;
  }
  return { type: 'FeatureCollection', features };
}

/**
 * Official ECharts USA example insets — moves Alaska / Hawaii / Puerto Rico
 * under the contiguous states for a compact layout.
 * @see https://echarts.apache.org/examples/en/editor.html?c=map-usa
 */
const USA_SPECIAL_AREAS: Record<string, { left: number; top: number; width: number }> = {
  Alaska: { left: -131, top: 25, width: 15 },
  Hawaii: { left: -110, top: 28, width: 5 },
  'Puerto Rico': { left: -76, top: 26, width: 2 },
};

function specialAreasForMap(mapName: string): typeof USA_SPECIAL_AREAS | undefined {
  return mapName === 'country-US' ? USA_SPECIAL_AREAS : undefined;
}

function registerGeo(mapName: string, geoJson: GeoCollection): boolean {
  ingestCenters(mapName, geoJson);
  const specialAreas = specialAreasForMap(mapName);
  if (specialAreas) {
    echarts.registerMap(
      mapName,
      geoJson as Parameters<typeof echarts.registerMap>[1],
      specialAreas,
    );
    // Region centers used by scatter/lines should match the inset layout.
    const centers = regionCentersByMap.get(mapName);
    if (centers) {
      for (const [name, area] of Object.entries(specialAreas)) {
        centers.set(name, [area.left + area.width / 2, area.top - area.width / 3]);
      }
    }
  } else {
    echarts.registerMap(mapName, geoJson as Parameters<typeof echarts.registerMap>[1]);
  }
  registeredMaps.add(mapName);
  registeredRevision.set(mapName, MAP_ASSETS_REVISION);
  return true;
}

export function isMapRegistered(mapName: string): boolean {
  return registeredMaps.has(mapName);
}

export function isMapScopeRegistered(scope: MapScope): boolean {
  return isMapRegistered(echartsMapName(resolveMapScope(scope)));
}

export async function loadMapCatalog(): Promise<MapCountryInfo[]> {
  if (catalog) {
    return catalog;
  }
  if (!catalogLoading) {
    catalogLoading = fetch('/maps/index.json')
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Failed to load map catalog: ${response.status}`);
        }
        const body = (await response.json()) as { countries?: MapCountryInfo[] };
        catalog = (body.countries ?? []).filter(
          (country) =>
            typeof country.code === 'string' &&
            /^[A-Za-z]{2}$/.test(country.code) &&
            country.code.toUpperCase() !== 'TW',
        );
        return catalog;
      })
      .catch(() => {
        catalogLoading = null;
        return [] as MapCountryInfo[];
      });
  }
  return catalogLoading;
}

/** Ensure the ECharts map for this scope is registered. */
export async function ensureMapRegistered(scope?: MapScope | null): Promise<boolean> {
  const resolved = resolveMapScope(scope);
  const mapName = echartsMapName(resolved);
  if (
    registeredMaps.has(mapName) &&
    registeredRevision.get(mapName) === MAP_ASSETS_REVISION
  ) {
    return true;
  }

  const existing = loadingMaps.get(mapName);
  if (existing) {
    return existing;
  }

  const promise = (async () => {
    try {
      if (resolved.level === 'world') {
        const world = await loadWorld();
        if (!world) {
          return false;
        }
        return registerGeo(mapName, world);
      }

      const code = resolved.countryCode!;
      const admin1 = await fetchGeoJson(`/maps/admin1/${code}.json`);
      if (admin1?.features && admin1.features.length > 0) {
        return registerGeo(mapName, admin1);
      }

      const world = await loadWorld();
      if (!world) {
        return false;
      }
      const outline = extractCountryFromWorld(world, code);
      if (!outline) {
        return false;
      }
      return registerGeo(mapName, outline);
    } catch {
      return false;
    } finally {
      loadingMaps.delete(mapName);
    }
  })();

  loadingMaps.set(mapName, promise);
  return promise;
}

/** Resolve a region name against the currently registered map's features. */
export function resolveRegionName(mapName: string, name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) {
    return null;
  }
  const centers = regionCentersByMap.get(mapName);
  if (!centers) {
    return null;
  }
  if (centers.has(trimmed)) {
    return trimmed;
  }
  const lower = trimmed.toLowerCase();
  for (const region of centers.keys()) {
    if (region.toLowerCase() === lower) {
      return region;
    }
    if (region.toLowerCase().startsWith(lower) || lower.startsWith(region.toLowerCase())) {
      return region;
    }
  }
  for (const candidate of chinaRegionAliasCandidates(trimmed)) {
    if (centers.has(candidate)) {
      return candidate;
    }
    const candidateLower = candidate.toLowerCase();
    for (const region of centers.keys()) {
      if (region.toLowerCase() === candidateLower) {
        return region;
      }
    }
  }
  return null;
}

/** @internal test helper — seed region centers without registering GeoJSON. */
export function __setRegionCentersForTests(
  mapName: string,
  centers: Map<string, [number, number]>,
): void {
  regionCentersByMap.set(mapName, centers);
}

export function getRegionCenter(mapName: string, name: string): [number, number] | null {
  const region = resolveRegionName(mapName, name);
  if (!region) {
    return null;
  }
  return regionCentersByMap.get(mapName)?.get(region) ?? null;
}

/** Region names for the place picker (current map). */
export function listRegionNames(mapName: string): string[] {
  const centers = regionCentersByMap.get(mapName);
  if (!centers) {
    return [];
  }
  return [...centers.keys()].sort((a, b) => a.localeCompare(b));
}
