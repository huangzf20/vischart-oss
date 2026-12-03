/**
 * Google Geocoding API helpers (server-side).
 * Author: Mike
 */
import { getEnv } from './localEnv';

const GEOCODE_API = 'https://maps.googleapis.com/maps/api/geocode/json';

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

type GoogleAddressComponent = {
  long_name: string;
  short_name: string;
  types: string[];
};

type GoogleGeocodeResult = {
  place_id: string;
  formatted_address: string;
  types: string[];
  address_components: GoogleAddressComponent[];
  geometry: {
    location: { lat: number; lng: number };
  };
};

type GoogleGeocodeResponse = {
  status: string;
  error_message?: string;
  results: GoogleGeocodeResult[];
};

export function getGoogleMapsApiKey(): string {
  const key = getEnv('GOOGLE_MAPS_API_KEY');
  if (!key) {
    throw new Error('GOOGLE_MAPS_API_KEY is not configured.');
  }
  return key;
}

function component(
  components: GoogleAddressComponent[],
  type: string,
): GoogleAddressComponent | undefined {
  return components.find((entry) => entry.types.includes(type));
}

function classifyKind(types: string[]): GeocodePlaceKind {
  if (types.includes('country')) {
    return 'country';
  }
  if (types.includes('administrative_area_level_1')) {
    return 'admin1';
  }
  if (
    types.includes('locality')
    || types.includes('postal_town')
    || types.includes('administrative_area_level_2')
  ) {
    return 'locality';
  }
  return 'other';
}

function displayName(result: GoogleGeocodeResult, kind: GeocodePlaceKind): string {
  const comps = result.address_components;
  if (kind === 'country') {
    return component(comps, 'country')?.long_name ?? result.formatted_address;
  }
  if (kind === 'admin1') {
    return (
      component(comps, 'administrative_area_level_1')?.long_name ?? result.formatted_address
    );
  }
  return (
    component(comps, 'locality')?.long_name
    ?? component(comps, 'postal_town')?.long_name
    ?? component(comps, 'administrative_area_level_2')?.long_name
    ?? result.formatted_address.split(',')[0]?.trim()
    ?? result.formatted_address
  );
}

function mapResult(result: GoogleGeocodeResult): GeocodePlace {
  const kind = classifyKind(result.types);
  const comps = result.address_components;
  return {
    id: result.place_id,
    name: displayName(result, kind),
    kind,
    countryCode: component(comps, 'country')?.short_name?.toUpperCase() ?? null,
    admin1: component(comps, 'administrative_area_level_1')?.long_name ?? null,
    lat: result.geometry.location.lat,
    lng: result.geometry.location.lng,
  };
}

export async function searchGoogleGeocode(input: {
  query: string;
  country?: string;
  type?: GeocodePlaceKind | 'any';
}): Promise<GeocodePlace[]> {
  const key = getGoogleMapsApiKey();
  const trimmed = input.query.trim();
  if (!trimmed) {
    return [];
  }

  const params = new URLSearchParams({
    address: trimmed,
    key,
    language: 'en',
  });

  const country = input.country?.trim().toUpperCase();
  if (country && /^[A-Z]{2}$/.test(country)) {
    params.set('components', `country:${country}`);
  }

  const response = await fetch(`${GEOCODE_API}?${params.toString()}`);
  if (!response.ok) {
    throw new Error(`Google Geocoding HTTP ${response.status}`);
  }

  const body = (await response.json()) as GoogleGeocodeResponse;
  if (body.status === 'ZERO_RESULTS') {
    return [];
  }
  if (body.status === 'REQUEST_DENIED' || body.status === 'INVALID_REQUEST') {
    throw new Error(body.error_message ?? `Google Geocoding ${body.status}`);
  }
  if (body.status !== 'OK' && body.status !== 'ZERO_RESULTS') {
    throw new Error(body.error_message ?? `Google Geocoding ${body.status}`);
  }

  let places = (body.results ?? []).map(mapResult);
  const type = input.type;
  if (type && type !== 'any') {
    places = places.filter((place) => place.kind === type);
  }
  return places;
}
