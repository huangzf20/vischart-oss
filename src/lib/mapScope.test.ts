import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAP_SCOPE,
  echartsMapName,
  fuzzyMatch,
  resolveMapScope,
} from './mapScope';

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

  it('coerces legacy city-like scopes back to country', () => {
    expect(
      resolveMapScope({
        level: 'city',
        countryCode: 'CN',
        cityName: 'Shanghai',
      } as never),
    ).toEqual({ level: 'country', countryCode: 'CN' });
  });
  it('coerces Taiwan country scope to China', () => {
    expect(resolveMapScope({ level: 'country', countryCode: 'TW' })).toEqual({
      level: 'country',
      countryCode: 'CN',
    });
  });
});

describe('echartsMapName', () => {
  it('maps scope to registered name', () => {
    expect(echartsMapName({ level: 'world' })).toBe('world');
    expect(echartsMapName({ level: 'country', countryCode: 'US' })).toBe('country-US');
  });
});

describe('fuzzyMatch', () => {
  it('matches any part case-insensitively', () => {
    expect(fuzzyMatch('uni', 'United States', 'US')).toBe(true);
    expect(fuzzyMatch('us', 'United States', 'US')).toBe(true);
    expect(fuzzyMatch('xyz', 'United States', 'US')).toBe(false);
    expect(fuzzyMatch('', 'United States')).toBe(true);
  });
});
