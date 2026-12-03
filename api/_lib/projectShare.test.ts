import { beforeEach, describe, expect, it, vi } from 'vitest';

const createAdminPublicUserAssetUrlMap = vi.fn();

vi.mock('./userAssets', () => ({
  createAdminPublicUserAssetUrlMap: (...args: unknown[]) =>
    createAdminPublicUserAssetUrlMap(...args),
}));

import {
  collectDocumentAssetRefs,
  createShareAssetUrlMap,
  createShareToken,
  expiresAtFromPreset,
  isShareExpired,
  isSharePubliclyAvailable,
  matchExpiresInPreset,
  parseExpiresIn,
} from './projectShare';

describe('projectShare helpers', () => {
  beforeEach(() => {
    createAdminPublicUserAssetUrlMap.mockReset();
  });

  it('createShareToken returns a URL-safe token of at least 21 chars', () => {
    const token = createShareToken();
    expect(token.length).toBeGreaterThanOrEqual(21);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(createShareToken()).not.toBe(token);
  });

  it('parseExpiresIn accepts presets and rejects junk', () => {
    expect(parseExpiresIn('7d')).toBe('7d');
    expect(parseExpiresIn('forever')).toBe('forever');
    expect(parseExpiresIn('2d')).toBeNull();
    expect(parseExpiresIn(null)).toBeNull();
  });

  it('expiresAtFromPreset maps forever to null and days to ISO', () => {
    const now = new Date('2026-08-03T12:00:00.000Z');
    expect(expiresAtFromPreset('forever', now)).toBeNull();
    expect(expiresAtFromPreset('1d', now)).toBe('2026-08-04T12:00:00.000Z');
    expect(expiresAtFromPreset('7d', now)).toBe('2026-08-10T12:00:00.000Z');
    expect(expiresAtFromPreset('30d', now)).toBe('2026-09-02T12:00:00.000Z');
  });

  it('matchExpiresInPreset recovers nearest preset', () => {
    const now = new Date('2026-08-03T12:00:00.000Z');
    expect(matchExpiresInPreset(null, now)).toBe('forever');
    expect(matchExpiresInPreset(expiresAtFromPreset('7d', now), now)).toBe('7d');
    expect(matchExpiresInPreset('2020-01-01T00:00:00.000Z', now)).toBeNull();
  });

  it('isShareExpired treats null expiry as never expired', () => {
    expect(isShareExpired(null, new Date())).toBe(false);
    expect(
      isShareExpired('2026-08-01T00:00:00.000Z', new Date('2026-08-03T00:00:00.000Z')),
    ).toBe(true);
  });

  it('isSharePubliclyAvailable rejects trashed / missing token / expired', () => {
    expect(
      isSharePubliclyAvailable({
        share_token: 'abc',
        share_expires_at: null,
        status: 'draft',
      }),
    ).toBe(true);
    expect(
      isSharePubliclyAvailable({
        share_token: 'abc',
        share_expires_at: null,
        status: 'trashed',
      }),
    ).toBe(false);
    expect(
      isSharePubliclyAvailable({
        share_token: null,
        share_expires_at: null,
        status: 'draft',
      }),
    ).toBe(false);
    expect(
      isSharePubliclyAvailable({
        share_token: 'abc',
        share_expires_at: '2000-01-01T00:00:00.000Z',
        status: 'draft',
      }),
    ).toBe(false);
  });

  it('collectDocumentAssetRefs gathers backgrounds and images without duplicates', () => {
    const refs = collectDocumentAssetRefs({
      activeSlideId: 's1',
      selectedElementIds: [],
      slides: [
        {
          id: 's1',
          name: 'One',
          background: { image: { src: 'asset:user-assets/u1/bg.png', fit: 'cover' } },
          elements: [
            { id: 'e1', type: 'image', src: 'asset:user-assets/u1/bg.png' },
            { id: 'e2', type: 'image', src: 'asset:user-assets/u1/photo.png' },
            { id: 'e3', type: 'image', src: 'https://cdn.example.com/remote.png' },
          ],
        },
      ],
    } as never);

    expect(refs).toEqual([
      { bucket: 'user-assets', storagePath: 'u1/bg.png' },
      { bucket: 'user-assets', storagePath: 'u1/photo.png' },
    ]);
  });

  it('creates the share asset map through the bucket-scoped public resolver', () => {
    const expected = {
      'user-assets/u1/photo.png': 'https://public.example/u1/photo.png',
    };
    createAdminPublicUserAssetUrlMap.mockReturnValue(expected);

    expect(
      createShareAssetUrlMap({
        activeSlideId: 's1',
        selectedElementIds: [],
        slides: [
          {
            id: 's1',
            name: 'One',
            elements: [
              { id: 'e1', type: 'image', src: 'asset:user-assets/u1/photo.png' },
            ],
          },
        ],
      } as never),
    ).toEqual(expected);
    expect(createAdminPublicUserAssetUrlMap).toHaveBeenCalledWith([
      { bucket: 'user-assets', storagePath: 'u1/photo.png' },
    ]);
  });
});
