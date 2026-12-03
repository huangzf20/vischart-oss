import { tmpdir } from 'node:os';
import { describe, expect, it, vi } from 'vitest';
import { createGoogleFontResolver, getGoogleFontResolver } from './googleFontsCatalog';

describe('googleFontsCatalog', () => {
  it('resolves families case-insensitively from metadata', () => {
    const resolve = createGoogleFontResolver({
      familyMetadataList: [
        {
          family: 'Pacifico',
          category: 'Handwriting',
          fonts: { '400': {} },
        },
      ],
    });

    expect(resolve('pacifico')).toEqual({
      family: 'Pacifico',
      category: 'Handwriting',
      weights: [400],
      wghtAxis: undefined,
    });
    expect(resolve('Missing')).toBeNull();
  });

  it('resolves Google fonts when the function working directory lacks public assets', () => {
    const cwd = vi.spyOn(process, 'cwd').mockReturnValue(tmpdir());
    try {
      const resolve = getGoogleFontResolver();
      expect(resolve('Inter')?.family).toBe('Inter');
      expect(resolve('Pacifico')?.category).toBe('Handwriting');
    } finally {
      cwd.mockRestore();
    }
  });
});
