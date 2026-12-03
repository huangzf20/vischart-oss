import { defineEventHandler } from 'nitro/h3';
import {
  searchGoogleGeocode,
  type GeocodePlaceKind,
} from '../../../api/_lib/googleGeocode';
import { authenticateRequest, internalErrorResponse, json } from '../../lib/http';

function parseType(value: string | null): GeocodePlaceKind | 'any' {
  return value === 'country' ||
    value === 'admin1' ||
    value === 'locality' ||
    value === 'other'
    ? value
    : 'any';
}

export default defineEventHandler(async (event) => {
  const auth = await authenticateRequest(event.req);
  if (auth.response) {
    return auth.response;
  }

  try {
    const url = new URL(event.req.url);
    const query = url.searchParams.get('q') ?? '';
    if (!query.trim()) {
      return json({ code: 'BAD_REQUEST', message: 'Query q is required.' }, 400);
    }

    const places = await searchGoogleGeocode({
      country: url.searchParams.get('country') ?? undefined,
      query,
      type: parseType(url.searchParams.get('type')),
    });
    return json({ places });
  } catch (error) {
    const missingKey =
      error instanceof Error && error.message.includes('GOOGLE_MAPS_API_KEY');
    return internalErrorResponse(
      'api/geocode/search',
      error,
      missingKey
        ? {
            code: 'GEOCODE_NOT_CONFIGURED',
            message: 'Place search is not configured.',
            status: 503,
          }
        : { code: 'GEOCODE_SEARCH_FAILED', message: 'Geocode search failed.' },
      { userId: auth.user.id },
    );
  }
});
