import { describe, expect, it } from 'vitest';
import { cacheKey } from './geocodeClient';
import { getEnv } from '../../api/_lib/localEnv';
import { searchGoogleGeocode } from '../../api/_lib/googleGeocode';

describe('cacheKey', () => {
  it('normalizes name and country', () => {
    expect(cacheKey('  Austin  ', 'us')).toBe('austin|US');
    expect(cacheKey('Austin', null)).toBe('austin|');
  });
});

const runGoogleIntegration =
  process.env.RUN_GOOGLE_GEOCODE_TESTS === 'true' && Boolean(getEnv('GOOGLE_MAPS_API_KEY'));

describe.skipIf(!runGoogleIntegration)('searchGoogleGeocode (real API)', () => {
  it('finds Austin in the US', async () => {
    const places = await searchGoogleGeocode({ query: 'Austin', country: 'US' });
    expect(places.length).toBeGreaterThan(0);
    const top = places[0];
    expect(top.lat).toBeTypeOf('number');
    expect(top.lng).toBeTypeOf('number');
    expect(top.name.toLowerCase()).toContain('austin');
  }, 20_000);
});
