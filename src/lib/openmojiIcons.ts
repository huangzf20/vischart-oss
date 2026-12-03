const ICON_SIZE = 256;

export type OpenMojiIcon = {
  hexcode: string;
  annotation: string;
  tags: string[];
  emoji: string;
};

type OpenMojiManifest = {
  library: string;
  style: string;
  version: string;
  basePath: string;
  icons: OpenMojiIcon[];
};

/**
 * The manifest is ~600 KB of JSON for 4.5k emoji. Importing it statically put
 * that in the main bundle for every visitor, including the ones who never open
 * the emoji picker — so it is fetched the first time the picker mounts.
 *
 * Author: Mike
 */
let manifestPromise: Promise<OpenMojiManifest> | null = null;
let loadedManifest: OpenMojiManifest | null = null;

export function loadOpenMojiManifest(): Promise<OpenMojiManifest> {
  manifestPromise ??= import('../data/openmojiIcons.json').then((module) => {
    loadedManifest = module.default as OpenMojiManifest;
    return loadedManifest;
  });
  return manifestPromise;
}

function matchesQuery(icon: OpenMojiIcon, query: string): boolean {
  if (icon.hexcode.toLowerCase().includes(query)) return true;
  if (icon.annotation.toLowerCase().includes(query)) return true;
  if (icon.emoji.includes(query)) return true;
  return icon.tags.some((tag) => tag.toLowerCase().includes(query));
}

/** Only called with icons that came from the manifest, so it is always loaded. */
export function getOpenMojiSrc(hexcode: string): string {
  return `${loadedManifest?.basePath ?? '/icons/openmoji/color'}/${hexcode}.svg`;
}

export async function searchOpenMoji(query: string, limit = 80): Promise<OpenMojiIcon[]> {
  const manifest = await loadOpenMojiManifest();
  const normalizedQuery = query.trim().toLowerCase();

  if (!normalizedQuery) {
    return manifest.icons.slice(0, limit);
  }

  return manifest.icons.filter((icon) => matchesQuery(icon, normalizedQuery)).slice(0, limit);
}

export function getOpenMojiInsertPayload(icon: OpenMojiIcon) {
  return {
    alt: icon.annotation,
    src: getOpenMojiSrc(icon.hexcode),
    width: ICON_SIZE,
    height: ICON_SIZE,
    fit: 'contain' as const,
    opacity: 1,
  };
}
