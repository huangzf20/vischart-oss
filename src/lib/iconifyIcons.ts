/** Author: Mike */

const ICONIFY_API = 'https://api.iconify.design';
const ICONIFY_SETS = 'https://icon-sets.iconify.design';
export const CC_BY_40_LICENSE_URL = 'https://creativecommons.org/licenses/by/4.0/';
const ICON_SIZE = 256;

export const DEFAULT_ICONIFY_ICON_COLOR = '#4285f4';
export const COLLECTION_PAGE_SIZE = 120;

export type IconifyAuthor = {
  name: string;
  url?: string;
};

export type IconifyLicense = {
  title: string;
  spdx?: string;
  url?: string;
};

export type IconifyCollectionInfo = {
  prefix: string;
  name: string;
  total: number;
  samples: string[];
  category?: string;
  author?: IconifyAuthor;
  license?: IconifyLicense;
};

type IconifyCollectionsResponse = Record<
  string,
  {
    name: string;
    total?: number;
    samples?: string[];
    category?: string;
    author?: {
      name?: string;
      url?: string;
    };
    license?: {
      title?: string;
      spdx?: string;
      url?: string;
    };
  }
>;

type IconifySearchResponse = {
  icons?: string[];
};

type IconifyCollectionResponse = {
  prefix: string;
  uncategorized?: string[];
  categories?: Record<string, string[]>;
};

export function isIconifyIconSrc(src: string): boolean {
  return src.startsWith(`${ICONIFY_API}/`) && src.includes('.svg');
}

export function parseIconifyId(id: string): { id: string; prefix: string; name: string } | null {
  const colon = id.indexOf(':');
  if (colon <= 0 || colon >= id.length - 1) {
    return null;
  }

  return {
    id,
    prefix: id.slice(0, colon),
    name: id.slice(colon + 1),
  };
}

export function getIconifyIconSrc(prefix: string, name: string): string {
  return `${ICONIFY_API}/${prefix}/${name}.svg`;
}

export function getIconifyIconSrcFromId(id: string): string | null {
  const parsed = parseIconifyId(id);
  if (!parsed) {
    return null;
  }

  return getIconifyIconSrc(parsed.prefix, parsed.name);
}

export function formatIconifyIconLabel(id: string): string {
  const parsed = parseIconifyId(id);
  if (!parsed) {
    return id;
  }

  return parsed.name.replaceAll('-', ' ');
}

export function isIconifyCcBy40License(license?: IconifyLicense | null): boolean {
  if (!license) {
    return false;
  }

  const spdx = license.spdx?.trim().toUpperCase();
  if (spdx === 'CC-BY-4.0') {
    return true;
  }

  const title = license.title.replaceAll(/\s+/g, ' ').trim().toUpperCase();
  return title === 'CC BY 4.0' || title === 'CC-BY-4.0';
}

export function formatIconifyCcByAttribution(
  iconId: string,
  collection: Pick<IconifyCollectionInfo, 'name' | 'author' | 'license'>,
): string {
  const label = formatIconifyIconLabel(iconId);
  const author = collection.author?.name?.trim();
  const licenseTitle = collection.license?.title?.trim() || 'CC BY 4.0';
  const parts = [`"${label}"`];

  if (author) {
    parts.push(`by ${author}`);
  }

  parts.push(`from ${collection.name}`);
  parts.push(`· ${licenseTitle}`);
  return parts.join(' ');
}

export function formatIconifyIconHoverTitle(
  iconId: string,
  collection?: Pick<IconifyCollectionInfo, 'name' | 'author' | 'license'> | null,
): string {
  if (collection && isIconifyCcBy40License(collection.license)) {
    return formatIconifyCcByAttribution(iconId, collection);
  }

  return iconId;
}

export type IconifyCcByAttributionLinks = {
  authorName?: string;
  authorUrl?: string;
  collectionName: string;
  collectionUrl: string;
  iconLabel: string;
  licenseTitle: string;
  licenseUrl: string;
};

export function getIconifyCollectionPageUrl(prefix: string): string {
  return `${ICONIFY_SETS}/${encodeURIComponent(prefix)}/`;
}

export function getIconifyCcByAttributionLinks(
  iconId: string,
  collection: Pick<IconifyCollectionInfo, 'prefix' | 'name' | 'author' | 'license'>,
): IconifyCcByAttributionLinks | null {
  if (!isIconifyCcBy40License(collection.license)) {
    return null;
  }

  const authorName = collection.author?.name?.trim();
  const authorUrl = collection.author?.url?.trim();

  return {
    iconLabel: formatIconifyIconLabel(iconId),
    ...(authorName ? { authorName } : {}),
    ...(authorUrl ? { authorUrl } : {}),
    collectionName: collection.name,
    collectionUrl: getIconifyCollectionPageUrl(collection.prefix),
    licenseTitle: collection.license?.title?.trim() || 'CC BY 4.0',
    licenseUrl: collection.license?.url?.trim() || CC_BY_40_LICENSE_URL,
  };
}

export function collectIconNamesFromCollection(response: {
  uncategorized?: string[];
  categories?: Record<string, string[]>;
}): string[] {
  const names = new Set<string>();

  for (const name of response.uncategorized ?? []) {
    names.add(name);
  }

  for (const list of Object.values(response.categories ?? {})) {
    for (const name of list) {
      names.add(name);
    }
  }

  return [...names];
}

export async function searchIconifyIcons(query: string, limit = 64): Promise<string[]> {
  const normalizedQuery = query.trim();
  if (!normalizedQuery) {
    return [];
  }

  const clampedLimit = Math.min(Math.max(limit, 32), 999);
  const url = new URL('/search', ICONIFY_API);
  url.searchParams.set('query', normalizedQuery);
  url.searchParams.set('limit', String(clampedLimit));

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Iconify search failed (${response.status})`);
  }

  const data = (await response.json()) as IconifySearchResponse;
  return data.icons ?? [];
}

export async function listIconifyCollections(): Promise<IconifyCollectionInfo[]> {
  const response = await fetch(`${ICONIFY_API}/collections`);
  if (!response.ok) {
    throw new Error(`Iconify collections failed (${response.status})`);
  }

  const data = (await response.json()) as IconifyCollectionsResponse;

  return Object.entries(data)
    .map(([prefix, info]) => toCollectionInfo(prefix, info))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function toCollectionInfo(
  prefix: string,
  info: IconifyCollectionsResponse[string],
): IconifyCollectionInfo {
  const authorName = info.author?.name?.trim();
  const licenseTitle = info.license?.title?.trim();
  const licenseSpdx = info.license?.spdx?.trim();

  return {
    prefix,
    name: info.name,
    total: info.total ?? 0,
    samples: info.samples ?? [],
    category: info.category,
    ...(authorName
      ? {
          author: {
            name: authorName,
            url: info.author?.url,
          },
        }
      : {}),
    ...(licenseTitle || licenseSpdx
      ? {
          license: {
            title: licenseTitle || licenseSpdx || '',
            spdx: licenseSpdx,
            url: info.license?.url,
          },
        }
      : {}),
  };
}

export async function listIconifyCollectionIcons(prefix: string): Promise<string[]> {
  const url = new URL('/collection', ICONIFY_API);
  url.searchParams.set('prefix', prefix);

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Iconify collection failed (${response.status})`);
  }

  const data = (await response.json()) as IconifyCollectionResponse;
  return collectIconNamesFromCollection(data).map((name) => `${prefix}:${name}`);
}

export function getIconifyInsertPayload(iconId: string) {
  const src = getIconifyIconSrcFromId(iconId);
  if (!src) {
    throw new Error(`Invalid Iconify icon id: ${iconId}`);
  }

  return {
    alt: formatIconifyIconLabel(iconId),
    src,
    width: ICON_SIZE,
    height: ICON_SIZE,
    fit: 'contain' as const,
    color: DEFAULT_ICONIFY_ICON_COLOR,
    opacity: 1,
  };
}
