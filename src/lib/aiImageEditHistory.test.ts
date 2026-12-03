import { describe, expect, it } from 'vitest';
import {
  appendEditVersion,
  createOriginalEditVersion,
  resolveActiveEditVersionId,
} from './aiImageEditHistory';

describe('aiImageEditHistory', () => {
  it('seeds the original as the first version', () => {
    expect(
      createOriginalEditVersion({
        src: 'asset:user-assets/u1/a.png',
        preview: 'https://cdn.example/a.png',
      }),
    ).toMatchObject({
      src: 'asset:user-assets/u1/a.png',
      preview: 'https://cdn.example/a.png',
      label: 'Original',
    });
  });

  it('appends each edit to the right of the original', () => {
    const original = createOriginalEditVersion({
      src: 'asset:user-assets/u1/a.png',
      preview: 'https://cdn.example/a.png',
    });
    const next = appendEditVersion([original], {
      src: 'asset:user-assets/u1/b.png',
      preview: 'https://cdn.example/b.png',
    });

    expect(next.map((version) => version.src)).toEqual([
      'asset:user-assets/u1/a.png',
      'asset:user-assets/u1/b.png',
    ]);
    expect(next[1]?.label).toBe('Edit 1');
  });

  it('uses a custom label for Recraft utility results', () => {
    const original = createOriginalEditVersion({
      src: 'asset:user-assets/u1/a.png',
      preview: 'https://cdn.example/a.png',
    });
    const next = appendEditVersion([original], {
      src: 'asset:user-assets/u1/b.svg',
      preview: 'https://cdn.example/b.svg',
      label: 'To SVG',
    });

    expect(next[1]?.label).toBe('To SVG');
    expect(next[1]?.id).toBe('edit:asset:user-assets/u1/b.svg:1');
  });

  it('resolves the active version from the canvas src', () => {
    const versions = appendEditVersion(
      [
        createOriginalEditVersion({
          src: 'asset:user-assets/u1/a.png',
          preview: 'https://cdn.example/a.png',
        }),
      ],
      {
        src: 'asset:user-assets/u1/b.png',
        preview: 'https://cdn.example/b.png',
      },
    );

    expect(resolveActiveEditVersionId(versions, 'asset:user-assets/u1/b.png')).toBe(
      versions[1]?.id,
    );
    expect(resolveActiveEditVersionId(versions, 'asset:user-assets/u1/missing.png')).toBe(
      versions[0]?.id,
    );
  });
});
