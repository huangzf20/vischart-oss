/** Author: Mike */

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  collectIconNamesFromCollection,
  formatIconifyCcByAttribution,
  formatIconifyIconHoverTitle,
  formatIconifyIconLabel,
  getIconifyCcByAttributionLinks,
  getIconifyCollectionPageUrl,
  getIconifyIconSrc,
  getIconifyIconSrcFromId,
  getIconifyInsertPayload,
  isIconifyCcBy40License,
  isIconifyIconSrc,
  listIconifyCollectionIcons,
  listIconifyCollections,
  parseIconifyId,
  searchIconifyIcons,
} from './iconifyIcons';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('iconifyIcons', () => {
  it('parses and formats icon ids', () => {
    expect(parseIconifyId('mdi:home')).toEqual({
      id: 'mdi:home',
      prefix: 'mdi',
      name: 'home',
    });
    expect(parseIconifyId('bad')).toBeNull();
    expect(formatIconifyIconLabel('ph:arrow-up')).toBe('arrow up');
    expect(getIconifyIconSrc('ph', 'house')).toBe('https://api.iconify.design/ph/house.svg');
    expect(getIconifyIconSrcFromId('ph:house')).toBe('https://api.iconify.design/ph/house.svg');
    expect(isIconifyIconSrc('https://api.iconify.design/ph/house.svg')).toBe(true);
    expect(isIconifyIconSrc('/icons/phosphor/regular/house.svg')).toBe(false);
  });

  it('builds insert payload', () => {
    expect(getIconifyInsertPayload('mdi:home')).toMatchObject({
      alt: 'home',
      src: 'https://api.iconify.design/mdi/home.svg',
      width: 256,
      height: 256,
      fit: 'contain',
      opacity: 1,
    });
  });

  it('collects unique icon names from collection payload', () => {
    expect(
      collectIconNamesFromCollection({
        uncategorized: ['home', 'account'],
        categories: {
          Alerts: ['alert', 'home'],
          Food: ['coffee'],
        },
      }),
    ).toEqual(['home', 'account', 'alert', 'coffee']);
  });

  it('searches icons via Iconify API', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ icons: ['mdi:home', 'ph:house'] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(searchIconifyIcons('home')).resolves.toEqual(['mdi:home', 'ph:house']);
    expect(fetchMock).toHaveBeenCalledOnce();
    const calledUrl = String(fetchMock.mock.calls[0]?.[0]);
    expect(calledUrl).toContain('https://api.iconify.design/search');
    expect(calledUrl).toContain('query=home');
  });

  it('lists collections via Iconify API', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        mdi: { name: 'Material Design Icons', total: 10, samples: ['home'] },
        ph: { name: 'Phosphor', total: 20, samples: ['house'] },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(listIconifyCollections()).resolves.toEqual([
      {
        prefix: 'mdi',
        name: 'Material Design Icons',
        total: 10,
        samples: ['home'],
        category: undefined,
      },
      {
        prefix: 'ph',
        name: 'Phosphor',
        total: 20,
        samples: ['house'],
        category: undefined,
      },
    ]);
  });

  it('parses collection author and license', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        'fa6-solid': {
          name: 'Font Awesome Solid',
          total: 1388,
          samples: ['house'],
          author: { name: 'Dave Gandy', url: 'https://github.com/FortAwesome/Font-Awesome' },
          license: {
            title: 'CC BY 4.0',
            spdx: 'CC-BY-4.0',
            url: 'https://creativecommons.org/licenses/by/4.0/',
          },
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(listIconifyCollections()).resolves.toEqual([
      {
        prefix: 'fa6-solid',
        name: 'Font Awesome Solid',
        total: 1388,
        samples: ['house'],
        category: undefined,
        author: { name: 'Dave Gandy', url: 'https://github.com/FortAwesome/Font-Awesome' },
        license: {
          title: 'CC BY 4.0',
          spdx: 'CC-BY-4.0',
          url: 'https://creativecommons.org/licenses/by/4.0/',
        },
      },
    ]);
  });

  it('detects CC BY 4.0 and builds hover attribution', () => {
    expect(isIconifyCcBy40License({ title: 'CC BY 4.0', spdx: 'CC-BY-4.0' })).toBe(true);
    expect(isIconifyCcBy40License({ title: 'Apache 2.0', spdx: 'Apache-2.0' })).toBe(false);
    expect(isIconifyCcBy40License({ title: 'CC BY-SA 4.0', spdx: 'CC-BY-SA-4.0' })).toBe(false);

    const collection = {
      name: 'Font Awesome Solid',
      author: { name: 'Dave Gandy' },
      license: { title: 'CC BY 4.0', spdx: 'CC-BY-4.0' },
    };

    expect(formatIconifyCcByAttribution('fa6-solid:house-chimney', collection)).toBe(
      '"house chimney" by Dave Gandy from Font Awesome Solid · CC BY 4.0',
    );
    expect(formatIconifyIconHoverTitle('fa6-solid:house-chimney', collection)).toBe(
      '"house chimney" by Dave Gandy from Font Awesome Solid · CC BY 4.0',
    );
    expect(
      formatIconifyIconHoverTitle('mdi:home', {
        name: 'Material Design Icons',
        license: { title: 'Apache 2.0', spdx: 'Apache-2.0' },
      }),
    ).toBe('mdi:home');
    expect(getIconifyCollectionPageUrl('fa6-solid')).toBe(
      'https://icon-sets.iconify.design/fa6-solid/',
    );
    expect(
      getIconifyCcByAttributionLinks('fa6-solid:house-chimney', {
        prefix: 'fa6-solid',
        name: 'Font Awesome Solid',
        author: { name: 'Dave Gandy', url: 'https://github.com/FortAwesome/Font-Awesome' },
        license: {
          title: 'CC BY 4.0',
          spdx: 'CC-BY-4.0',
          url: 'https://creativecommons.org/licenses/by/4.0/',
        },
      }),
    ).toEqual({
      iconLabel: 'house chimney',
      authorName: 'Dave Gandy',
      authorUrl: 'https://github.com/FortAwesome/Font-Awesome',
      collectionName: 'Font Awesome Solid',
      collectionUrl: 'https://icon-sets.iconify.design/fa6-solid/',
      licenseTitle: 'CC BY 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    });
    expect(
      getIconifyCcByAttributionLinks('mdi:home', {
        prefix: 'mdi',
        name: 'Material Design Icons',
        license: { title: 'Apache 2.0', spdx: 'Apache-2.0' },
      }),
    ).toBeNull();
  });

  it('lists icons in a collection via Iconify API', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        prefix: 'mdi-light',
        uncategorized: ['home', 'account'],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(listIconifyCollectionIcons('mdi-light')).resolves.toEqual([
      'mdi-light:home',
      'mdi-light:account',
    ]);
  });
});
