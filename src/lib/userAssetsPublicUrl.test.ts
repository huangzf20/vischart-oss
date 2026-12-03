import { describe, expect, it, vi } from 'vitest';
import {
  USER_ASSETS_BUCKET,
  buildPublicUserAssetUrlMap,
} from './userAssetSrc';

describe('buildPublicUserAssetUrlMap', () => {
  it('maps user-assets refs to stable public URLs', () => {
    const resolve = vi.fn(
      (path: string) =>
        `https://project.supabase.co/storage/v1/object/public/user-assets/${path}`,
    );

    expect(
      buildPublicUserAssetUrlMap(
        [
          { bucket: USER_ASSETS_BUCKET, storagePath: 'u1/a.png' },
          { bucket: USER_ASSETS_BUCKET, storagePath: 'u1/b.webp' },
        ],
        resolve,
      ),
    ).toEqual({
      'user-assets/u1/a.png':
        'https://project.supabase.co/storage/v1/object/public/user-assets/u1/a.png',
      'user-assets/u1/b.webp':
        'https://project.supabase.co/storage/v1/object/public/user-assets/u1/b.webp',
    });
    expect(resolve).toHaveBeenCalledTimes(2);
  });

  it('never converts refs from another bucket', () => {
    const resolve = vi.fn(() => 'https://example.test/should-not-be-used');

    expect(
      buildPublicUserAssetUrlMap(
        [{ bucket: 'canvas-documents', storagePath: 'u1/project.json' }],
        resolve,
      ),
    ).toEqual({});
    expect(resolve).not.toHaveBeenCalled();
  });

  it('skips empty paths and empty resolver results', () => {
    expect(
      buildPublicUserAssetUrlMap(
        [
          { bucket: USER_ASSETS_BUCKET, storagePath: '' },
          { bucket: USER_ASSETS_BUCKET, storagePath: 'u1/missing.png' },
        ],
        () => undefined,
      ),
    ).toEqual({});
  });
});
