import { describe, expect, it } from 'vitest';
import {
  getOpenMojiInsertPayload,
  getOpenMojiSrc,
  searchOpenMoji,
} from './openmojiIcons';

describe('openmojiIcons', () => {
  it('returns default icons when query is empty', async () => {
    const icons = await searchOpenMoji('');
    expect(icons.length).toBeGreaterThan(0);
    expect(icons.length).toBeLessThanOrEqual(80);
  });

  it('finds grinning face by annotation', async () => {
    const icons = await searchOpenMoji('grinning face');
    expect(icons.some((icon) => icon.hexcode === '1F600')).toBe(true);
  });

  it('builds insert payload from icon', async () => {
    const [icon] = await searchOpenMoji('grinning face');
    expect(icon).toBeDefined();
    expect(getOpenMojiSrc(icon.hexcode)).toBe(`/icons/openmoji/color/${icon.hexcode}.svg`);
    expect(getOpenMojiInsertPayload(icon)).toMatchObject({
      alt: icon.annotation,
      src: getOpenMojiSrc(icon.hexcode),
      width: 256,
      height: 256,
      fit: 'contain',
      opacity: 1,
    });
  });
});
