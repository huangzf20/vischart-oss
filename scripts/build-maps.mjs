/**
 * Build world + per-country admin1 GeoJSON packs for ECharts map charts.
 * Sources:
 * - Natural Earth admin0/admin1 (public domain) for world + most countries, including China
 * - Apache ECharts example USA.json for the United States (smaller, date-line ready)
 * - Vendored Pulau Ubin / Pulau Tekong rings (from geoBoundaries SGP ADM1, ODbL) merged into SG North East
 * Author: Mike
 *
 * Usage: node scripts/build-maps.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../public/maps');
const ADMIN1_DIR = path.join(OUT_DIR, 'admin1');
/** Offshore islands missing from Natural Earth SG CDC polygons. */
const SG_NE_ISLANDS_PATH = path.join(__dirname, 'assets/sg-ne-islands.geojson');

const WORLD_URL =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson';
// 10m includes admin1 for far more countries than 50m (which only tags ~9).
const ADMIN1_URL =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/117488dc884bad03366ff727eca013e434615127/geojson/ne_10m_admin_1_states_provinces.geojson';
const REGION_OUTLINES_URL =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/9380cca83db5f9aef52d5e762765100745f84b27/geojson/ne_10m_admin_0_countries.geojson';
/** Official ECharts US states GeoJSON — preferred over Natural Earth for US. */
const ECHARTS_USA_URL = 'https://echarts.apache.org/examples/data/asset/geo/USA.json';

/** ISO codes omitted from the world base map (keeps the view focused on inhabited land). */
const WORLD_EXCLUDED_CODES = new Set(['AQ']);
/**
 * Taiwan is merged into China on the world map and omitted as a separate catalog entry.
 * Build the CN pack separately to preserve its named regions and inset layout.
 */
const MERGED_INTO_CHINA = new Set(['TW']);
const SPECIAL_ADMIN1_CODES = new Set(['US', 'CN', 'TW']);
/**
 * @param {string} url
 */
async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status}`);
  }
  return response.json();
}

/**
 * @param {Record<string, unknown>} props
 */
function isValidIsoA2(code) {
  return typeof code === 'string' && /^[A-Z]{2}$/.test(code);
}

function countryCodeFromAdmin0(props) {
  const raw =
    props.ISO_A2_EH ??
    props.ISO_A2 ??
    props.iso_a2 ??
    props.WB_A2 ??
    props.wb_a2 ??
    '';
  const code = String(raw).trim().toUpperCase();
  if (!isValidIsoA2(code) || code === 'NULL') {
    return null;
  }
  return code;
}

/**
 * @param {Record<string, unknown>} props
 */
function countryNameFromAdmin0(props) {
  return String(props.NAME_EN ?? props.NAME ?? props.name ?? props.ADMIN ?? 'Unknown');
}

/**
 * @param {Record<string, unknown>} props
 */
function countryCodeFromAdmin1(props) {
  const raw = props.iso_a2 ?? props.ISO_A2 ?? props.adm0_a3 ?? '';
  const code = String(raw).trim().toUpperCase();
  if (isValidIsoA2(code)) {
    return code;
  }
  // adm0_a3 is often 3-letter; skip non-ISO2
  return null;
}

/**
 * Flatten Polygon / MultiPolygon features into one MultiPolygon geometry.
 * @param {object[]} features
 */
function mergeToMultiPolygon(features) {
  /** @type {number[][][][]} */
  const coordinates = [];
  for (const feature of features) {
    const geometry = feature.geometry;
    if (!geometry) {
      continue;
    }
    if (geometry.type === 'Polygon') {
      coordinates.push(geometry.coordinates);
    } else if (geometry.type === 'MultiPolygon') {
      coordinates.push(...geometry.coordinates);
    }
  }
  return { type: 'MultiPolygon', coordinates };
}

/**
 * Map Natural Earth boundaries to the region labels used by existing projects.
 * @param {object[]} features
 * @param {object[]} regionOutlines
 */
function chinaAdmin1Source(features, regionOutlines) {
  const provinces = features
    .filter(({ properties }) => countryCodeFromAdmin1(properties ?? {}) === 'CN')
    .map((feature) => {
      const sourceName = feature.properties.name_en || admin1Name(feature.properties);
      const name = sourceName === 'Paracel Islands' ? 'South China Sea Islands' : sourceName;
      return { feature, name };
    });

  const regions = { TW: 'Taiwan', HK: 'Hong Kong', MO: 'Macao' };
  for (const [code, name] of Object.entries(regions)) {
    const outline = regionOutlines.find(
      ({ properties }) => countryCodeFromAdmin0(properties ?? {}) === code,
    );
    if (!outline) {
      throw new Error(`Natural Earth is missing the region outline for ${code}`);
    }
    provinces.push({ feature: outline, name });
  }

  return provinces;
}

/**
 * @param {GeoJSON.Geometry} geometry
 * @returns {{ minX: number, minY: number, maxX: number, maxY: number }}
 */
function geometryBBox(geometry) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  visitCoordinates(geometry.coordinates, (point) => {
    minX = Math.min(minX, point[0]);
    minY = Math.min(minY, point[1]);
    maxX = Math.max(maxX, point[0]);
    maxY = Math.max(maxY, point[1]);
  });
  return { minX, minY, maxX, maxY };
}

/**
 * Keep Hainan Island only — drop Sansha / southern islets that stretch the map south.
 * @param {object} feature
 */
function clipHainanToMainIsland(feature) {
  const geometry = feature.geometry;
  if (!geometry || geometry.type !== 'MultiPolygon') {
    return feature;
  }
  const kept = geometry.coordinates.filter((polygon) => {
    let maxLat = -Infinity;
    visitCoordinates(polygon, (point) => {
      maxLat = Math.max(maxLat, point[1]);
    });
    // Main island sits ~18–20°N; southern islets are well below.
    return maxLat >= 17.5;
  });
  if (kept.length === 0) {
    return feature;
  }
  return {
    ...feature,
    geometry: { type: 'MultiPolygon', coordinates: kept },
  };
}

/**
 * Relocate 南海诸岛 to a left-side inset (Alaska-style), so the China map
 * is not stretched by true South China Sea latitudes (~3°N).
 * @param {object} feature
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} mainlandBBox
 */
function relocateNanhaiToLeftInset(feature, mainlandBBox) {
  const src = geometryBBox(feature.geometry);
  const srcW = Math.max(src.maxX - src.minX, 1e-6);
  const srcH = Math.max(src.maxY - src.minY, 1e-6);

  // Sit just left of Xinjiang (tight gap), within mainland vertical span.
  const targetMaxX = mainlandBBox.minX - 0.4;
  const targetMinX = targetMaxX - 11;
  const targetMinY = mainlandBBox.minY;
  const targetMaxY = mainlandBBox.minY + 11;
  const targetW = targetMaxX - targetMinX;
  const targetH = targetMaxY - targetMinY;
  const scale = Math.min(targetW / srcW, targetH / srcH);
  const usedW = srcW * scale;
  const usedH = srcH * scale;
  // Align to bottom-right of the target slot (tight against mainland).
  const offsetX = targetMinX - src.minX * scale + (targetW - usedW);
  const offsetY = targetMinY - src.minY * scale;

  const geometry = structuredClone(feature.geometry);
  visitCoordinates(geometry.coordinates, (point) => {
    point[0] = point[0] * scale + offsetX;
    point[1] = point[1] * scale + offsetY;
  });
  return { ...feature, geometry };
}

/**
 * Prepare China pack: clip Hainan, move Nanhai inset left, recompute centers.
 * @param {object[]} features
 */
function layoutChinaMapFeatures(features) {
  const clipped = features.map((feature) =>
    feature.properties?.name === 'Hainan' ? clipHainanToMainIsland(feature) : feature,
  );

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const feature of clipped) {
    if (feature.properties?.name === 'South China Sea Islands') {
      continue;
    }
    const box = geometryBBox(feature.geometry);
    minX = Math.min(minX, box.minX);
    minY = Math.min(minY, box.minY);
    maxX = Math.max(maxX, box.maxX);
    maxY = Math.max(maxY, box.maxY);
  }
  const mainlandBBox = { minX, minY, maxX, maxY };

  const laidOut = clipped.map((feature) => {
    if (feature.properties?.name !== 'South China Sea Islands') {
      return feature;
    }
    return relocateNanhaiToLeftInset(feature, mainlandBBox);
  });

  // Refresh centroids after clipping / inset transform.
  return laidOut.map((feature) => {
    const center = roughCenter(feature.geometry);
    return {
      ...feature,
      properties: {
        ...feature.properties,
        ...(center ? { center } : {}),
      },
    };
  });
}

/**
 * @param {Record<string, unknown>} props
 */
function admin1Name(props) {
  return String(props.name ?? props.NAME ?? props.name_en ?? 'Unknown');
}

/**
 * Rough centroid from polygon rings (average of exterior ring vertices).
 * @param {GeoJSON.Geometry} geometry
 * @returns {[number, number] | null}
 */
function roughCenter(geometry) {
  /** @type {number[][]} */
  let coords = [];
  if (geometry.type === 'Polygon') {
    coords = geometry.coordinates[0] ?? [];
  } else if (geometry.type === 'MultiPolygon') {
    coords = geometry.coordinates[0]?.[0] ?? [];
  } else {
    return null;
  }
  if (coords.length === 0) {
    return null;
  }
  let lng = 0;
  let lat = 0;
  for (const point of coords) {
    lng += point[0];
    lat += point[1];
  }
  return [lng / coords.length, lat / coords.length];
}

/**
 * Visit every [longitude, latitude] point in a GeoJSON coordinate tree.
 * @param {unknown} coordinates
 * @param {(point: number[]) => void} visit
 */
function visitCoordinates(coordinates, visit) {
  if (!Array.isArray(coordinates)) {
    return;
  }
  if (typeof coordinates[0] === 'number') {
    visit(coordinates);
    return;
  }
  for (const child of coordinates) {
    visitCoordinates(child, visit);
  }
}

/**
 * Circular longitude average. Unlike an arithmetic average, this correctly
 * treats 179° and -179° as neighbours on opposite sides of the date line.
 * @param {object[]} features
 */
function longitudeReference(features) {
  let sin = 0;
  let cos = 0;
  for (const feature of features) {
    visitCoordinates(feature.geometry?.coordinates, (point) => {
      const radians = (point[0] * Math.PI) / 180;
      sin += Math.sin(radians);
      cos += Math.cos(radians);
    });
  }
  if (sin === 0 && cos === 0) {
    return 0;
  }
  return (Math.atan2(sin, cos) * 180) / Math.PI;
}

/**
 * Move each longitude to the representation nearest the country's center.
 * This prevents date-line features (notably Alaska) from making ECharts fit
 * a 359°-wide map and shrinking the intended country to a thin strip.
 * @param {GeoJSON.Geometry} geometry
 * @param {number} reference
 */
function unwrapDateLine(geometry, reference) {
  const normalized = structuredClone(geometry);
  visitCoordinates(normalized.coordinates, (point) => {
    while (point[0] - reference > 180) {
      point[0] -= 360;
    }
    while (point[0] - reference < -180) {
      point[0] += 360;
    }
  });
  return normalized;
}

/**
 * @param {object} feature
 * @param {string} name
 * @param {string | null} iso
 * @param {number} reference
 */
function normalizeFeature(feature, name, iso, reference) {
  const geometry = unwrapDateLine(feature.geometry, reference);
  const center = roughCenter(geometry);
  return {
    type: 'Feature',
    properties: {
      name,
      ...(iso ? { iso_a2: iso } : {}),
      ...(center ? { center } : {}),
    },
    geometry,
  };
}

/**
 * Natural Earth SG admin1 is mainland-only CDC outlines. Merge Pulau Ubin and
 * Pulau Tekong into North East so the country map shows the two main NE islands.
 * @param {object[]} features
 */
function enrichSingaporeAdmin1(features) {
  if (!fs.existsSync(SG_NE_ISLANDS_PATH)) {
    throw new Error(`Missing ${SG_NE_ISLANDS_PATH}`);
  }
  const islands = JSON.parse(fs.readFileSync(SG_NE_ISLANDS_PATH, 'utf8'));
  const islandPolys = (islands.features ?? [])
    .map((feature) => {
      const geometry = feature.geometry;
      if (!geometry) {
        return null;
      }
      if (geometry.type === 'Polygon') {
        return geometry.coordinates;
      }
      if (geometry.type === 'MultiPolygon') {
        return geometry.coordinates[0] ?? null;
      }
      return null;
    })
    .filter(Boolean);
  if (islandPolys.length < 2) {
    throw new Error(`Expected ≥2 SG NE island polygons, got ${islandPolys.length}`);
  }

  const northEast = features.find((feature) => feature.properties?.name === 'North East');
  if (!northEast?.geometry) {
    throw new Error('SG admin1 missing North East feature');
  }
  const base =
    northEast.geometry.type === 'MultiPolygon'
      ? [...northEast.geometry.coordinates]
      : [northEast.geometry.coordinates];
  northEast.geometry = {
    type: 'MultiPolygon',
    coordinates: [...base, ...islandPolys],
  };
  const center = roughCenter(northEast.geometry);
  if (center) {
    northEast.properties.center = center;
  }
  return features;
}

async function main() {
  console.log('Fetching Natural Earth admin0…');
  const worldRaw = await fetchJson(WORLD_URL);
  console.log('Fetching Natural Earth admin1…');
  const admin1Raw = await fetchJson(ADMIN1_URL);

  fs.mkdirSync(ADMIN1_DIR, { recursive: true });

  /** @type {Map<string, { code: string, name: string }>} */
  const countryMeta = new Map();
  /** @type {{ feature: object, name: string, code: string }[]} */
  const worldSourceFeatures = [];
  /** @type {object[]} */
  const taiwanWorldFeatures = [];

  for (const feature of worldRaw.features ?? []) {
    const props = feature.properties ?? {};
    const code = countryCodeFromAdmin0(props);
    const name = countryNameFromAdmin0(props);
    if (!code || WORLD_EXCLUDED_CODES.has(code)) {
      continue;
    }
    if (MERGED_INTO_CHINA.has(code)) {
      taiwanWorldFeatures.push(feature);
      continue;
    }
    if (!countryMeta.has(code)) {
      countryMeta.set(code, { code, name });
    }
    worldSourceFeatures.push({ feature, name, code });
  }

  // Merge Taiwan outline into China on the world map.
  const chinaIndex = worldSourceFeatures.findIndex((entry) => entry.code === 'CN');
  if (chinaIndex >= 0 && taiwanWorldFeatures.length > 0) {
    const chinaEntry = worldSourceFeatures[chinaIndex];
    const mergedGeometry = mergeToMultiPolygon([
      chinaEntry.feature,
      ...taiwanWorldFeatures,
    ]);
    chinaEntry.feature = {
      ...chinaEntry.feature,
      geometry: mergedGeometry,
    };
    console.log(
      `Merged ${taiwanWorldFeatures.length} Taiwan feature(s) into China world outline`,
    );
  }

  const worldFeatures = worldSourceFeatures.map(({ feature, name, code }) =>
    normalizeFeature(feature, name, code, longitudeReference([feature])),
  );
  const worldGeo = { type: 'FeatureCollection', features: worldFeatures };
  fs.writeFileSync(path.join(OUT_DIR, 'world.json'), JSON.stringify(worldGeo));
  console.log(`Wrote world.json (${worldFeatures.length} countries)`);

  /** @type {Map<string, { feature: object, name: string }[]>} */
  const admin1SourceByCountry = new Map();
  for (const feature of admin1Raw.features ?? []) {
    const props = feature.properties ?? {};
    const code = countryCodeFromAdmin1(props);
    // US has a separate pack. CN and TW are handled together below.
    if (!code || SPECIAL_ADMIN1_CODES.has(code)) {
      continue;
    }
    const name = admin1Name(props);
    const list = admin1SourceByCountry.get(code) ?? [];
    list.push({ feature, name });
    admin1SourceByCountry.set(code, list);
  }

  // Clear old admin1 files
  for (const file of fs.readdirSync(ADMIN1_DIR)) {
    if (file.endsWith('.json')) {
      fs.unlinkSync(path.join(ADMIN1_DIR, file));
    }
  }

  let admin1Countries = 0;
  const byCountry = new Map();
  for (const [code, sourceFeatures] of admin1SourceByCountry) {
    if (sourceFeatures.length === 0) {
      continue;
    }
    const reference = longitudeReference(sourceFeatures.map((entry) => entry.feature));
    let features = sourceFeatures.map(({ feature, name }) =>
      normalizeFeature(feature, name, code, reference),
    );
    if (code === 'SG') {
      features = enrichSingaporeAdmin1(features);
    }
    byCountry.set(code, features);
    if (!countryMeta.has(code)) {
      countryMeta.set(code, { code, name: code });
    }
    fs.writeFileSync(
      path.join(ADMIN1_DIR, `${code}.json`),
      JSON.stringify({ type: 'FeatureCollection', features }),
    );
    admin1Countries += 1;
  }

  console.log('Fetching ECharts USA.json…');
  const usaRaw = await fetchJson(ECHARTS_USA_URL);
  const usaFeatures = (usaRaw.features ?? []).map((feature) => {
    const name = String(feature.properties?.name ?? 'Unknown');
    return normalizeFeature(feature, name, 'US', longitudeReference([feature]));
  });
  if (usaFeatures.length === 0) {
    throw new Error('ECharts USA.json produced no features');
  }
  byCountry.set('US', usaFeatures);
  if (!countryMeta.has('US')) {
    countryMeta.set('US', { code: 'US', name: 'United States of America' });
  }
  fs.writeFileSync(
    path.join(ADMIN1_DIR, 'US.json'),
    JSON.stringify({ type: 'FeatureCollection', features: usaFeatures }),
  );
  admin1Countries += 1;
  console.log('Wrote admin1/US.json from ECharts USA.json');

  console.log('Fetching Natural Earth region outlines…');
  const regionOutlines = await fetchJson(REGION_OUTLINES_URL);
  const chinaSource = chinaAdmin1Source(admin1Raw.features ?? [], regionOutlines.features ?? []);
  const chinaReference = longitudeReference(chinaSource.map((entry) => entry.feature));
  const chinaFeatures = layoutChinaMapFeatures(
    chinaSource.map(({ feature, name }) =>
      normalizeFeature(feature, name, 'CN', chinaReference),
    ),
  );
  const hasTaiwan = chinaFeatures.some((feature) => feature.properties.name === 'Taiwan');
  const hasNanhai = chinaFeatures.some(
    (feature) => feature.properties.name === 'South China Sea Islands',
  );
  if (!hasTaiwan || !hasNanhai) {
    throw new Error(
      `China map incomplete (taiwan=${hasTaiwan}, nanhai=${hasNanhai})`,
    );
  }
  const nanhaiBox = geometryBBox(
    chinaFeatures.find((feature) => feature.properties.name === 'South China Sea Islands')
      .geometry,
  );
  if (nanhaiBox.minY < 15) {
    throw new Error(`Nanhai inset still too far south: lat ${nanhaiBox.minY}`);
  }
  byCountry.set('CN', chinaFeatures);
  countryMeta.set('CN', {
    code: 'CN',
    name: "People's Republic of China",
  });
  // Do not publish a separate Taiwan catalog entry / admin1 pack.
  countryMeta.delete('TW');
  byCountry.delete('TW');
  fs.writeFileSync(
    path.join(ADMIN1_DIR, 'CN.json'),
    JSON.stringify({ type: 'FeatureCollection', features: chinaFeatures }),
  );
  admin1Countries += 1;
  console.log(
    `Wrote admin1/CN.json from Natural Earth (${chinaFeatures.length} features)`,
  );

  console.log(`Wrote admin1 for ${admin1Countries} countries`);
  const countries = [...countryMeta.values()]
    .filter((entry) => isValidIsoA2(entry.code) && !MERGED_INTO_CHINA.has(entry.code))
    .map((entry) => ({
      code: entry.code,
      name: entry.name,
      hasAdmin1: byCountry.has(entry.code) && (byCountry.get(entry.code)?.length ?? 0) > 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  fs.writeFileSync(path.join(OUT_DIR, 'index.json'), JSON.stringify({ countries }, null, 2));
  console.log(`Wrote index.json (${countries.length} countries)`);

  const us = countries.find((c) => c.code === 'US');
  if (!us?.hasAdmin1) {
    throw new Error('US admin1 missing — build failed');
  }
  const cn = countries.find((c) => c.code === 'CN');
  if (!cn?.hasAdmin1) {
    throw new Error('CN admin1 missing — build failed');
  }
  if (countries.some((c) => c.code === 'TW')) {
    throw new Error('TW must not appear in country catalog');
  }
  console.log('OK: US + CN admin1 present; TW merged into China');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
