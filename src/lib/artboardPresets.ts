import type { DisplayDpi, DisplayUnit } from './displayUnits';
import { physicalToPx } from './displayUnits';

export type ArtboardPreset =
  | {
      group: string;
      height: number;
      id: string;
      kind: 'px';
      label: string;
      width: number;
    }
  | {
      group: string;
      height: number;
      id: string;
      kind: 'physical';
      label: string;
      unit: 'mm' | 'cm';
      width: number;
    };

export type ArtboardPresetGroup = {
  id: string;
  label: string;
  presets: ArtboardPreset[];
};

function pxPreset(
  group: string,
  id: string,
  label: string,
  width: number,
  height: number,
): ArtboardPreset {
  return { group, height, id, kind: 'px', label, width };
}

function physicalPreset(
  group: string,
  id: string,
  label: string,
  width: number,
  height: number,
  unit: 'mm' | 'cm',
): ArtboardPreset {
  return { group, height, id, kind: 'physical', label, unit, width };
}

/** Default selected preset in Create / blank canvas flows. */
export const DEFAULT_ARTBOARD_PRESET_ID = 'poster-normal';

const POSTER_NORMAL = pxPreset('poster', 'poster-normal', 'Poster/Normal', 794, 1123);
const POSTER_PROMO = pxPreset('poster', 'poster-promo', 'Poster/Promo', 794, 1588);
const PPT_16_9 = pxPreset('presentation', 'ppt-16-9', 'PPT/Widescreen (16:9)', 1920, 1080);
const PPT_4_3 = pxPreset('presentation', 'ppt-4-3', 'PPT/Standard (4:3)', 1024, 768);
const IG_POST_4_5 = pxPreset('instagram', 'ig-post-4-5', 'Instagram Post (4:5)', 1080, 1350);
const IG_STORY = pxPreset('instagram', 'ig-story', 'Instagram Stories', 1080, 1920);
const X_LANDSCAPE = pxPreset('x', 'x-landscape', 'X Landscape', 1600, 900);
const X_PORTRAIT = pxPreset('x', 'x-portrait', 'X Portrait', 1200, 1500);
const FB_POST = pxPreset('facebook', 'fb-post', 'Facebook Post', 940, 788);
const FB_STORY = pxPreset('facebook', 'fb-story', 'Facebook Stories', 1080, 1920);

export const ARTBOARD_PRESET_GROUPS: ArtboardPresetGroup[] = [
  {
    id: 'poster',
    label: 'Poster',
    presets: [POSTER_NORMAL, POSTER_PROMO],
  },
  {
    id: 'presentation',
    label: 'PPT',
    presets: [PPT_16_9, PPT_4_3],
  },
  {
    id: 'print',
    label: 'Print',
    presets: [
      physicalPreset('print', 'print-a2-poster', 'Poster (Portrait A2)', 42, 59.4, 'cm'),
      physicalPreset('print', 'print-a4-flyer', 'Flyer (Portrait A4)', 210, 297, 'mm'),
      physicalPreset('print', 'print-postcard', 'Postcard (Landscape)', 148, 105, 'mm'),
      physicalPreset('print', 'print-banner', 'Banner (Landscape)', 1000, 500, 'mm'),
      physicalPreset('print', 'print-a4-bound', 'Bound Document (A4)', 21, 29.7, 'cm'),
      physicalPreset('print', 'print-promo-card', 'Promo Card (Portrait)', 9.9, 21, 'cm'),
    ],
  },
  {
    id: 'instagram',
    label: 'Instagram',
    presets: [
      pxPreset('instagram', 'ig-reel', 'Instagram Reel', 1080, 1920),
      IG_POST_4_5,
      IG_STORY,
      pxPreset('instagram', 'ig-ad-4-5', 'Instagram Ad (4:5)', 1080, 1350),
      pxPreset('instagram', 'ig-carousel', 'Instagram Carousel Post', 1080, 1350),
      pxPreset('instagram', 'ig-story-ad', 'Instagram Stories Ad', 1080, 1920),
      pxPreset('instagram', 'ig-post-3-4', 'Instagram Post (3:4)', 1080, 1440),
    ],
  },
  {
    id: 'x',
    label: 'X',
    presets: [X_LANDSCAPE, X_PORTRAIT],
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    presets: [pxPreset('tiktok', 'tiktok-video', 'TikTok Video', 1080, 1920)],
  },
  {
    id: 'facebook',
    label: 'Facebook',
    presets: [
      pxPreset('facebook', 'fb-video', 'Facebook Video', 1080, 1080),
      FB_POST,
      pxPreset('facebook', 'fb-cover', 'Facebook Cover (Landscape)', 851, 315),
      FB_STORY,
      pxPreset('facebook', 'fb-ad', 'Facebook Ad', 1200, 628),
      pxPreset('facebook', 'fb-event', 'Facebook Event Cover', 1920, 1080),
      pxPreset('facebook', 'fb-shop-logo', 'Facebook Shop Logo', 2000, 2000),
      pxPreset('facebook', 'fb-cover-anim', 'Animated Facebook Cover', 851, 315),
      pxPreset('facebook', 'fb-shop-ad', 'Facebook Shop Ad', 1200, 628),
    ],
  },
  {
    id: 'youtube',
    label: 'YouTube',
    presets: [
      pxPreset('youtube', 'yt-thumb', 'YouTube Thumbnail', 1280, 720),
      pxPreset('youtube', 'yt-intro', 'YouTube Intro', 1920, 1080),
      pxPreset('youtube', 'yt-banner', 'YouTube Banner', 2560, 1440),
    ],
  },
];

export function flattenArtboardPresets(): ArtboardPreset[] {
  return ARTBOARD_PRESET_GROUPS.flatMap((group) => group.presets);
}

export function getDefaultArtboardPreset(): ArtboardPreset {
  const preset = flattenArtboardPresets().find(
    (item) => item.id === DEFAULT_ARTBOARD_PRESET_ID,
  );
  if (!preset) {
    throw new Error(`Missing default artboard preset: ${DEFAULT_ARTBOARD_PRESET_ID}`);
  }
  return preset;
}

/** Pixel size for the default preset (Poster Normal). */
export function getDefaultArtboardSize(dpi: DisplayDpi = 96): {
  height: number;
  width: number;
} {
  const resolved = resolvePresetSize(getDefaultArtboardPreset(), dpi);
  return { width: resolved.width, height: resolved.height };
}

export function resolvePresetSize(
  preset: ArtboardPreset,
  dpi: DisplayDpi,
): { displayUnit: DisplayUnit; height: number; width: number } {
  if (preset.kind === 'px') {
    return {
      displayUnit: 'px',
      height: preset.height,
      width: preset.width,
    };
  }

  return {
    displayUnit: preset.unit,
    height: physicalToPx(preset.height, preset.unit, dpi),
    width: physicalToPx(preset.width, preset.unit, dpi),
  };
}

/**
 * Match current artboard size to a preset.
 * Pixel presets match by exact px. Physical presets match by resolved px at current dpi.
 * When multiple presets share the same px size, prefer the first in catalog order.
 */
export function findMatchingPreset(
  size: { height: number; width: number },
  dpi: DisplayDpi,
): ArtboardPreset | null {
  return findMatchingPresetInGroups(size, dpi, ARTBOARD_PRESET_GROUPS);
}

/** Match size against an explicit group list. */
export function findMatchingPresetInGroups(
  size: { height: number; width: number },
  dpi: DisplayDpi,
  groups: ArtboardPresetGroup[],
): ArtboardPreset | null {
  for (const group of groups) {
    for (const preset of group.presets) {
      const resolved = resolvePresetSize(preset, dpi);
      if (resolved.width === size.width && resolved.height === size.height) {
        return preset;
      }
    }
  }
  return null;
}
