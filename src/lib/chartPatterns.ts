/** Author: Mike */

import type {
  CanvasElementPatch,
  ChartElement,
  ChartPatternIconId,
  ChartPatternPresetId,
  ChartPatternTextureId,
} from './canvasModel';
import type { ChartColorSlot, ChartRoleColorKey } from './chartColors';
import { resolveChartSettings } from './chartSettings';

export type ChartPatternPreset = {
  id: ChartPatternPresetId;
  label: string;
};

export type ChartPatternIcon = {
  id: ChartPatternIconId;
  label: string;
  /** Closed fill outline drawn on a 24x24 grid; shared by the decal and the picker preview. */
  path: string;
  /** Coin / ring glyphs that carve holes with overlapping subpaths need evenodd. */
  fillRule?: 'evenodd';
  /**
   * Stroke-based Iconify outlines. When set, the picker / decal / export stroke
   * these instead of filling `path` (path stays for geometry checks).
   */
  strokes?: readonly {
    d: string;
    width: number;
    linecap?: 'square' | 'round' | 'butt';
  }[];
};

export type ChartDecal = {
  symbol: string | string[];
  symbolSize?: number;
  symbolKeepAspect?: boolean;
  color: string;
  backgroundColor?: string;
  dashArrayX?: number | number[] | (number | number[])[];
  dashArrayY?: number | number[];
  rotation?: number;
};

export const CHART_PATTERN_TEXTURES: readonly ChartPatternPreset[] = [
  { id: 'dots', label: 'Dots' },
  { id: 'diagonal', label: 'Diagonal' },
  { id: 'crosshatch', label: 'Crosshatch' },
  { id: 'waves', label: 'Waves' },
  { id: 'stars', label: 'Stars' },
  { id: 'diamonds', label: 'Diamonds' },
  { id: 'horizontal', label: 'Horizontal' },
];

/**
 * Bold silhouettes only: a decal tile is roughly 10px on screen, so outline or
 * detailed glyphs turn to mush. Every path is a closed fill outline per
 * .cursor/rules/echarts-decal-symbols.mdc.
 */
export const CHART_PATTERN_ICONS: readonly ChartPatternIcon[] = [
  {
    id: 'heart',
    label: 'Heart',
    path: 'M12 21.3C12 21.3 3 14.8 3 9.1C3 5.9 5.4 3.3 8.4 3.3C10.2 3.3 11.4 4.3 12 5.3C12.6 4.3 13.8 3.3 15.6 3.3C18.6 3.3 21 5.9 21 9.1C21 14.8 12 21.3 12 21.3Z',
  },
  {
    id: 'droplet',
    label: 'Droplet',
    path: 'M12 2.5C12 2.5 5 10.4 5 14.8C5 18.8 8.1 22 12 22C15.9 22 19 18.8 19 14.8C19 10.4 12 2.5 12 2.5Z',
  },
  {
    id: 'leaf',
    label: 'Leaf',
    path: 'M3.5 20.5C3.5 10.8 10.8 3.5 20.5 3.5C20.5 13.2 13.2 20.5 3.5 20.5Z',
  },
  {
    id: 'bolt',
    label: 'Bolt',
    path: 'M13.5 2L5 13.5H11L10.5 22L19 10.5H13L13.5 2Z',
  },
  { id: 'triangle', label: 'Triangle', path: 'M12 3L22 20H2L12 3Z' },
  {
    id: 'hexagon',
    label: 'Hexagon',
    path: 'M12 2.5L20.2 7.2V16.8L12 21.5L3.8 16.8V7.2L12 2.5Z',
  },
  { id: 'square', label: 'Square', path: 'M3.5 3.5H20.5V20.5H3.5V3.5Z' },
  { id: 'plus', label: 'Plus', path: 'M10 3H14V10H21V14H14V21H10V14H3V10H10V3Z' },
  {
    id: 'cross',
    label: 'Cross',
    path: 'M6.45 3L12 8.55L17.55 3L21 6.45L15.45 12L21 17.55L17.55 21L12 15.45L6.45 21L3 17.55L8.55 12L3 6.45L6.45 3Z',
  },
  {
    id: 'check',
    label: 'Check',
    path: 'M9.6 19.5L2.5 12.4L5.3 9.6L9.6 13.9L18.7 4.8L21.5 7.6L9.6 19.5Z',
  },
  {
    id: 'arrow',
    label: 'Arrow',
    path: 'M12 2L22 12.5H15V22H9V12.5H2L12 2Z',
  },
  {
    id: 'smile',
    label: 'Smile',
    // boxicons/smile — ring face + eyes + mouth as one closed fill outline.
    path: 'M12 2C6.486 2 2 6.486 2 12s4.486 10 10 10 10-4.486 10-10S17.514 2 12 2zm0 18c-4.411 0-8-3.589-8-8s3.589-8 8-8 8 3.589 8 8-3.589 8-8 8zM14.829 14.828a4.055 4.055 0 0 1-1.272.858 4.002 4.002 0 0 1-4.875-1.45l-1.658 1.119a6.063 6.063 0 0 0 1.621 1.62 5.963 5.963 0 0 0 2.148.903 6.042 6.042 0 0 0 2.415 0 5.972 5.972 0 0 0 2.148-.903c.313-.212.612-.458.886-.731.272-.271.52-.571.734-.889l-1.658-1.119a4.017 4.017 0 0 1-.489.592zM8.5 9A1.5 1.5 0 1 0 8.5 12A1.5 1.5 0 1 0 8.5 9ZM15.493 9A1.493 1.493 0 1 0 15.493 11.986A1.493 1.493 0 1 0 15.493 9Z',
  },
  {
    id: 'unhappy',
    label: 'unhappy',
    // tdesign/unhappy — stroke icon; `strokes` is the source of truth for rendering.
    path: 'M12 1C5.925 1 1 5.925 1 12s4.925 11 11 11 11-4.925 11-11S18.075 1 12 1Z',
    strokes: [
      {
        d: 'M22 12c0 5.523-4.477 10-10 10S2 17.523 2 12S6.477 2 12 2s10 4.477 10 10Z',
        width: 2,
        linecap: 'square',
      },
      {
        d: 'M16 9v2m-7.465 5A4 4 0 0 1 12 14c1.48 0 2.773.804 3.465 2M8 9v2',
        width: 2,
        linecap: 'square',
      },
    ],
  },
  {
    id: 'flower',
    label: 'Flower',
    // tabler/flower-filled
    path: 'M12 1a4 4 0 0 1 4 4l-.002.055l.03-.018a3.97 3.97 0 0 1 2.79-.455l.237.056a3.97 3.97 0 0 1 2.412 1.865a4.01 4.01 0 0 1-1.455 5.461l-.068.036l.071.039a4.01 4.01 0 0 1 1.555 5.27l-.101.186a3.97 3.97 0 0 1-5.441 1.468l-.03-.02L16 19a4 4 0 0 1-3.8 3.995L12 23a4 4 0 0 1-4-4l.001-.056l-.029.019a3.97 3.97 0 0 1-2.79.456l-.236-.056a3.97 3.97 0 0 1-2.413-1.865a4.01 4.01 0 0 1 1.453-5.46l.07-.038l-.071-.038a4.01 4.01 0 0 1-1.555-5.27l.1-.187a3.97 3.97 0 0 1 5.444-1.468L8 5.055V5a4 4 0 0 1 3.8-3.995zm0 8a3 3 0 1 0 0 6a3 3 0 0 0 0-6Z',
  },
  {
    id: 'bird',
    label: 'Bird',
    // at-icons/bird (16x16) scaled onto the 24x24 grid.
    path: 'M16.114 1.5a4.89 4.89 0 0 1 4.833 4.167L24 7.5l-3 1.8V10.5a9 9 0 0 1-7.5 8.873V21.75a.75.75 0 0 1-1.5 0V19.5H9v2.25a.75.75 0 0 1-1.5 0V19.5H4.302a1.5 1.5 0 0 1-1.248-2.333l2.28-3.42A8.175 8.175 0 0 1 1.5 6.817c0-.45.367-.818.819-.818H10.5l1.549-2.325A4.89 4.89 0 0 1 16.114 1.5M16.5 4.5a1.5 1.5 0 1 0 0 3a1.5 1.5 0 0 0 0-3Z',
  },
  {
    id: 'dollar',
    label: 'Dollar',
    // solar/dollar-bold — circle with a carved $; needs evenodd for the hole.
    fillRule: 'evenodd',
    path: 'M22 12c0 5.523-4.477 10-10 10S2 17.523 2 12S6.477 2 12 2s10 4.477 10 10M12 5.25a.75.75 0 0 1 .75.75v.317c1.63.292 3 1.517 3 3.183a.75.75 0 0 1-1.5 0c0-.678-.564-1.397-1.5-1.653v3.47c1.63.292 3 1.517 3 3.183s-1.37 2.891-3 3.183V18a.75.75 0 0 1-1.5 0v-.317c-1.63-.292-3-1.517-3-3.183a.75.75 0 0 1 1.5 0c0 .678.564 1.397 1.5 1.652v-3.469c-1.63-.292-3-1.517-3-3.183s1.37-2.891 3-3.183V6a.75.75 0 0 1 .75-.75ZM11.25 7.847c-.936.256-1.5.975-1.5 1.653s.564 1.397 1.5 1.652zm1.5 5.001v3.304c.936-.255 1.5-.974 1.5-1.652s-.564-1.397-1.5-1.652Z',
  },
  {
    id: 'tree',
    label: 'Tree',
    // boxicons/tree-filled
    path: 'M18 14c.38 0 .72-.21.89-.55s.13-.74-.09-1.05L17 10a1 1 0 0 0 .91-.58c.17-.35.11-.77-.14-1.06l-5-6c-.38-.46-1.16-.46-1.54 0l-5 6A1 1 0 0 0 7 10l-1.8 2.4c-.23.3-.26.71-.09 1.05A1 1 0 0 0 6 14l-1.8 2.4c-.23.3-.26.71-.09 1.05A1 1 0 0 0 5 18h6v4h2v-4h6c.38 0 .72-.21.89-.55s.13-.74-.09-1.05Z',
  },
  {
    id: 'candy',
    label: 'Candy',
    // streamline/candy-cane (14x14) scaled onto the 24 grid; stroke icon.
    path: 'M5 2H19V22H5V2Z',
    strokes: [
      {
        d: 'M9.75 9a2.25 2.25 0 0 1 4.5 0v10.5a2.25 2.25 0 0 0 4.5 0V9a6.75 6.75 0 1 0-13.5 0v1.5a2.25 2.25 0 0 0 4.5 0Zm4.5 7.5l4.5-4.5M14.13 8.265L16.425 3.9M10.29 7.53L6.045 5.82',
        width: 1.5,
        linecap: 'round',
      },
    ],
  },
  {
    id: 'play',
    label: 'Play',
    // mdi/play — scaled to fill the 24 grid.
    path: 'M4.143 2v20l15.714-10Z',
  },
  {
    id: 'car',
    label: 'Car',
    // mdi/car
    path: 'm5 11l1.5-4.5h11L19 11m-1.5 5a1.5 1.5 0 0 1-1.5-1.5a1.5 1.5 0 0 1 1.5-1.5a1.5 1.5 0 0 1 1.5 1.5a1.5 1.5 0 0 1-1.5 1.5m-11 0A1.5 1.5 0 0 1 5 14.5A1.5 1.5 0 0 1 6.5 13A1.5 1.5 0 0 1 8 14.5A1.5 1.5 0 0 1 6.5 16M18.92 6c-.2-.58-.76-1-1.42-1h-11c-.66 0-1.22.42-1.42 1L3 12v8a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1h12v1a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-8Z',
  },
  {
    id: 'cat',
    label: 'Cat',
    // solar/cat-broken — fill body from the SVG (face strokes are too fine at tile size).
    path: 'm19.98 9.063l.75.002v-.002zm-15.96 0h-.75v.002zM19.1 10.66l-.573.485l.084.1l.114.065zm-.272-1.265a.75.75 0 0 0-.888 1.21zM4.02 15h-.75zm2.04-4.395a.75.75 0 1 0-.888-1.21zM12 5.656c-.772 0-1.21.041-1.556.084c-.34.042-.512.072-.838.072v1.5c.44 0 .725-.047 1.02-.083c.29-.036.666-.073 1.374-.073zm0 1.5c.708 0 1.085.037 1.373.073c.296.036.58.083 1.021.083v-1.5c-.326 0-.498-.03-.838-.072A12 12 0 0 0 12 5.656zm2.394.157c.213 0 .412-.061.555-.114c.156-.058.317-.134.472-.214c.305-.157.659-.367.983-.554c.34-.195.66-.373.947-.503c.308-.14.484-.178.554-.178v-1.5c-.408 0-.83.157-1.171.31a13 13 0 0 0-1.078.571c-.354.204-.658.385-.922.52q-.194.1-.306.141c-.087.032-.087.02-.034.02zm3.511-1.563c.345 0 .675.103.907.303c.212.182.418.51.418 1.135h1.5c0-1-.352-1.766-.939-2.272c-.566-.487-1.272-.666-1.886-.666zm1.325 1.438v1.875h1.5V7.188zM9.606 5.813c.053 0 .053.011-.034-.02a3 3 0 0 1-.306-.141c-.264-.136-.568-.317-.922-.52c-.34-.196-.716-.408-1.078-.571c-.34-.154-.763-.311-1.171-.311v1.5c.07 0 .246.039.554.178c.287.13.608.308.947.503c.324.187.678.397.983.554c.155.08.316.156.472.214c.143.053.342.114.555.114zM6.095 4.25c-.614 0-1.32.179-1.886.666c-.587.505-.939 1.272-.939 2.271h1.5c0-.625.206-.952.418-1.134c.232-.2.563-.303.907-.303zM3.27 7.188v1.875h1.5V7.187zM12 20.75c1.431 0 3.54-.285 5.32-1.104c1.784-.82 3.41-2.273 3.41-4.646h-1.5c0 1.533-1.007 2.58-2.536 3.284s-3.412.966-4.694.966zm7.672-10.574a5 5 0 0 0-.844-.78l-.888 1.208q.358.267.587.54zM19.23 9.06c0 .198-.041.61-.138.895c-.055.159-.086.155-.03.11a.42.42 0 0 1 .412-.055l-.749 1.3c.18.104.402.18.65.167c.255-.013.466-.114.626-.242c.287-.23.432-.566.51-.796c.168-.491.218-1.08.22-1.374zM12 19.25c-1.282 0-3.163-.262-4.694-.966C5.776 17.58 4.77 16.533 4.77 15h-1.5c0 2.373 1.626 3.826 3.41 4.646c1.78.82 3.889 1.104 5.32 1.104zM4.77 15c0-.788-.057-1.437.019-2.128c.07-.645.253-1.218.684-1.727l-1.145-.97c-.68.805-.938 1.693-1.03 2.534c-.087.797-.028 1.66-.028 2.291zm.703-3.855a3.4 3.4 0 0 1 .587-.54l-.888-1.21q-.493.364-.844.78zM3.27 9.065c.001.294.051.883.219 1.374c.078.23.223.566.51.796c.16.128.371.229.625.242c.249.012.47-.063.651-.167l-.749-1.3a.42.42 0 0 1 .411.055c.057.045.026.049-.029-.11a3.3 3.3 0 0 1-.138-.895Z',
  },
  {
    id: 'dog',
    label: 'Dog',
    // boxicons/dog
    path: 'M13.29 15.71A1 1 0 0 1 13 15c0-.1.03-.19.06-.28c.85-.46 1.44-1.42 1.44-2.39c0-.74-1.12-1.33-2.5-1.33s-2.5.6-2.5 1.33c0 .97.59 1.93 1.44 2.39c.03.09.06.18.06.28c0 .27-.1.52-.29.71c-.38.38-1.04.38-1.41 0l-.71.71c.38.38.88.59 1.41.59c.36 0 .7-.1 1-.28v.28c0 .55.45 1 1 1s1-.45 1-1v-.28c.3.18.64.28 1 .28c.53 0 1.04-.21 1.41-.59l-.71-.71c-.38.38-1.04.38-1.41 0ZM16 10a1 1 0 1 0 0 2a1 1 0 1 0 0-2ZM8 10a1 1 0 1 0 0 2a1 1 0 1 0 0-2ZM21.24 5.69c-.25-1.01-.56-1.82-.9-2.41C19.72 2.22 19 2 18.51 2c-.96 0-2.83 2.06-3.79 3.53c-1.83-.47-3.58-.47-5.41 0C8.35 4.06 6.48 2 5.52 2c-.49 0-1.21.22-1.83 1.28c-.35.58-.65 1.4-.9 2.41c-.24.98-.43 2.09-.56 3.32c-.19 1.85-.2 4.07-.2 4.5c0 5.4 3.65 8.5 10 8.5s10-3.1 10-8.5c0-.43 0-2.65-.2-4.5c-.13-1.22-.32-2.34-.56-3.32ZM12 20c-3.65 0-8-1.13-8-6.5c0-.41 0-2.54.19-4.29c.12-1.11.29-2.17.51-3.04c.26-1.03.51-1.59.69-1.88c.03-.05.06-.1.09-.14c.64.54 1.91 1.86 2.45 2.98l.38.79l.83-.27c1.98-.64 3.75-.64 5.74 0l.83.27l.38-.79c.54-1.12 1.81-2.44 2.45-2.98c.03.04.06.08.09.14c.17.29.43.85.69 1.88c.22.87.4 1.92.51 3.04c.18 1.75.19 3.88.19 4.29c0 5.37-4.35 6.5-8 6.5ZM5.92 6.23s-.76 1.52-.95 4.55c.63-.97 1.51-1.79 2.57-2.4L5.93 6.23ZM16.47 8.38c1.06.61 1.94 1.43 2.57 2.4c-.2-3.03-.95-4.55-.95-4.55l-1.61 2.15Z',
  },
  {
    id: 'man',
    label: 'Man',
    // material-symbols/boy — scaled to fill the 24 grid.
    path: 'M10.454 5.735q-.641-.641-.641-1.547t.641-1.546T12 2t1.547.641t.64 1.546t-.641 1.547T12 6.375t-1.546-.641ZM9.5 22v-6.25H8.25v-5.625q0-1.031.735-1.765T10.75 7.625h2.5q1.031 0 1.766.735T15.75 10.125V15.75h-1.25v6.25Z',
  },
  {
    id: 'woman',
    label: 'Woman',
    // material-symbols/girl — scaled to fill the 24 grid.
    path: 'M10.454 5.735q-.641-.641-.641-1.547t.641-1.546T12 2t1.547.641t.64 1.546t-.641 1.547T12 6.375t-1.546-.641ZM9.5 22v-5H7l2.969-7.969q.25-.625.797-1.015T12 7.625t1.235.391t.796 1.015L17 17h-2.5v5Z',
  },
  {
    id: 'home',
    label: 'Home',
    path: 'M12 4L1 10.5H3.5V21.5H20.5V10.5H23L12 4Z',
  },
  {
    id: 'flag',
    label: 'Flag',
    path: 'M5 2.5H7V21.5H5V2.5ZM7 4H20L17 8.2L20 12.4H7V4Z',
  },
  {
    id: 'pin',
    label: 'Pin',
    path: 'M12 2C8.1 2 5 5.1 5 9C5 14.2 12 22 12 22C12 22 19 14.2 19 9C19 5.1 15.9 2 12 2Z',
  },
  {
    id: 'cloud',
    label: 'Cloud',
    path: 'M6.5 19.5C4 19.5 2 17.5 2 15C2 12.7 3.8 10.8 6 10.5C6.7 7.3 9.6 5 13 5C16.5 5 19.4 7.7 19.9 11.2C21.6 11.9 22 13.4 22 15.2C22 17.6 20.2 19.5 17.9 19.5H6.5Z',
  },
];

/** Grid the icon glyphs are drawn on; the picker preview reuses it to match the decal. */
export const CHART_PATTERN_ICON_VIEWPORT = 24;

/** Tile geometry shared by every icon pattern: a 10px glyph cell with a 6px gap. */
export const CHART_PATTERN_ICON_TILE = { draw: 10, gap: 6 } as const;

export const CHART_PATTERN_PRESETS: readonly ChartPatternPreset[] = [
  ...CHART_PATTERN_TEXTURES,
  ...CHART_PATTERN_ICONS.map(({ id, label }) => ({ id, label })),
];

export const CHART_PATTERN_PRESET_IDS = CHART_PATTERN_PRESETS.map(
  (preset) => preset.id,
) as unknown as readonly [ChartPatternPresetId, ...ChartPatternPresetId[]];

const ICONS_BY_ID = new Map<ChartPatternPresetId, ChartPatternIcon>(
  CHART_PATTERN_ICONS.map((icon) => [icon.id, icon]),
);

/** Icon preset metadata, or undefined when the preset is a line texture. */
export function chartPatternIcon(
  pattern: ChartPatternPresetId | null | undefined,
): ChartPatternIcon | undefined {
  return pattern ? ICONS_BY_ID.get(pattern) : undefined;
}

/** Path data for an icon preset, or undefined when the preset is a line texture. */
export function chartPatternIconPath(
  pattern: ChartPatternPresetId | null | undefined,
): string | undefined {
  return chartPatternIcon(pattern)?.path;
}

/** Bake an SVG document into an ECharts `image://` paint server. */
function iconSvgDataUri(svg: string): string {
  return `image://data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function iconStrokeSvg(icon: ChartPatternIcon, color: string): string {
  const paths = (icon.strokes ?? [])
    .map(
      (stroke) =>
        `<path fill="none" stroke="${color}" stroke-linecap="${stroke.linecap ?? 'square'}" stroke-width="${stroke.width}" d="${stroke.d}"/>`,
    )
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CHART_PATTERN_ICON_VIEWPORT} ${CHART_PATTERN_ICON_VIEWPORT}">` +
    `${paths}</svg>`
  );
}

/**
 * ECharts `path://` cannot evenodd-carve holes and cannot stroke Iconify outlines,
 * so those icons ship as a tiny SVG image instead.
 */
function iconDecalSymbol(icon: ChartPatternIcon, color: string): string {
  if (icon.strokes?.length) {
    return iconSvgDataUri(iconStrokeSvg(icon, color));
  }
  if (icon.fillRule === 'evenodd') {
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CHART_PATTERN_ICON_VIEWPORT} ${CHART_PATTERN_ICON_VIEWPORT}">` +
      `<path fill="${color}" fill-rule="evenodd" d="${icon.path}"/></svg>`;
    return iconSvgDataUri(svg);
  }
  return `path://${icon.path}`;
}

export const CHART_PATTERN_SCALE_DEFAULT = 1;
export const CHART_PATTERN_SCALE_MIN = 0.5;
export const CHART_PATTERN_SCALE_MAX = 5;

const PRESET_IDS = new Set<ChartPatternPresetId>(
  CHART_PATTERN_PRESETS.map((preset) => preset.id),
);

const SERIES_PATTERN_KINDS = new Set<ChartElement['chartType']>([
  'bar',
  'horizontalBar',
  'groupedBar',
  'groupedHorizontalBar',
  'stackedBar',
  'stackedHorizontalBar',
  'percentStackedBar',
  'percentStackedHorizontalBar',
  'waterfall',
  'horizontalWaterfall',
]);

const DIVERGING_PATTERN_SETTING_KEYS = {
  divergingLeftColor: 'divergingLeftPattern',
  divergingRightColor: 'divergingRightPattern',
} as const;

type DivergingColorKey = keyof typeof DIVERGING_PATTERN_SETTING_KEYS;

/** Only the diverging bar roles carry a pattern; other role colors return null. */
function divergingPatternKey(
  key: ChartRoleColorKey,
): (typeof DIVERGING_PATTERN_SETTING_KEYS)[DivergingColorKey] | null {
  return key in DIVERGING_PATTERN_SETTING_KEYS
    ? DIVERGING_PATTERN_SETTING_KEYS[key as DivergingColorKey]
    : null;
}

const ROW_PATTERN_KINDS = new Set<ChartElement['chartType']>([
  'categoryBar',
  'categoryHorizontalBar',
  'pie',
  'donut',
  'halfDonut',
  'rose',
  // Funnel / pyramid reuse singleValueItems, which already paints rowPatterns as decals.
  'funnel',
  'pyramid',
]);

export function isChartPatternPresetId(value: unknown): value is ChartPatternPresetId {
  return typeof value === 'string' && PRESET_IDS.has(value as ChartPatternPresetId);
}

export function resolveChartPatternScale(value: number | null | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return CHART_PATTERN_SCALE_DEFAULT;
  }
  return Math.min(CHART_PATTERN_SCALE_MAX, Math.max(CHART_PATTERN_SCALE_MIN, value));
}

export function supportsChartPatternSlot(
  element: ChartElement,
  slot: ChartColorSlot,
): boolean {
  if (slot.target.kind === 'series') {
    if (!SERIES_PATTERN_KINDS.has(element.chartType)) {
      return false;
    }
    return !(
      element.chartType === 'groupedBar' &&
      element.chartSettings?.lineSeriesIndexes?.includes(slot.target.seriesIndex)
    );
  }
  if (slot.target.kind === 'setting') {
    return element.chartType === 'divergingBar' && divergingPatternKey(slot.target.key) !== null;
  }
  return slot.target.kind === 'row' && ROW_PATTERN_KINDS.has(element.chartType);
}

export function chartPatternForColorSlot(
  element: ChartElement,
  slot: ChartColorSlot,
): ChartPatternPresetId | null {
  if (!supportsChartPatternSlot(element, slot)) {
    return null;
  }
  if (slot.target.kind === 'series') {
    const pattern = element.data.series[slot.target.seriesIndex]?.pattern;
    return isChartPatternPresetId(pattern) ? pattern : null;
  }
  if (slot.target.kind === 'row') {
    const pattern = element.data.rowPatterns?.[slot.target.rowIndex];
    return isChartPatternPresetId(pattern) ? pattern : null;
  }
  if (slot.target.kind === 'setting') {
    const key = divergingPatternKey(slot.target.key);
    const pattern = key ? element.chartSettings?.[key] : null;
    return isChartPatternPresetId(pattern) ? pattern : null;
  }
  return null;
}

export function setChartPatternSlot(
  element: ChartElement,
  slot: ChartColorSlot,
  pattern: ChartPatternPresetId | null,
): CanvasElementPatch {
  if (!supportsChartPatternSlot(element, slot)) {
    return {};
  }
  if (slot.target.kind === 'series') {
    const { seriesIndex } = slot.target;
    return {
      data: {
        ...element.data,
        series: element.data.series.map((entry, index) =>
          index === seriesIndex ? { ...entry, pattern } : entry,
        ),
      },
    };
  }
  if (slot.target.kind === 'row') {
    const { rowIndex } = slot.target;
    const length = Math.max(
      element.data.xAxis.length,
      element.data.rowPatterns?.length ?? 0,
      rowIndex + 1,
    );
    return {
      data: {
        ...element.data,
        rowPatterns: Array.from({ length }, (_, index) =>
          index === rowIndex ? pattern : (element.data.rowPatterns?.[index] ?? null),
        ),
      },
    };
  }
  if (slot.target.kind === 'setting') {
    const key = divergingPatternKey(slot.target.key);
    if (!key) {
      return {};
    }
    return {
      chartSettings: {
        ...resolveChartSettings(element),
        [key]: pattern,
      },
    };
  }
  return {};
}

function patternColor(fill: string): string {
  const hex = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(fill.trim());
  if (!hex) {
    return 'rgba(15, 23, 42, 0.3)';
  }
  const raw =
    hex[1].length === 3
      ? [...hex[1]].map((digit) => `${digit}${digit}`).join('')
      : hex[1];
  const red = Number.parseInt(raw.slice(0, 2), 16);
  const green = Number.parseInt(raw.slice(2, 4), 16);
  const blue = Number.parseInt(raw.slice(4, 6), 16);
  const luminance = (red * 299 + green * 587 + blue * 114) / 1000;
  return luminance < 145 ? 'rgba(255, 255, 255, 0.34)' : 'rgba(15, 23, 42, 0.3)';
}

function scaleDashNumber(value: number, scale: number): number {
  if (value === 0) {
    return 0;
  }
  return Math.max(1, Math.round(value * scale));
}

function scaleDashArrayX(
  value: number | number[] | (number | number[])[] | undefined,
  scale: number,
): number | number[] | (number | number[])[] | undefined {
  if (value == null || scale === 1) {
    return value;
  }
  if (typeof value === 'number') {
    return scaleDashNumber(value, scale);
  }
  return value.map((entry) =>
    Array.isArray(entry)
      ? entry.map((inner) => scaleDashNumber(inner, scale))
      : scaleDashNumber(entry, scale),
  );
}

function scaleDashArrayY(
  value: number | number[] | undefined,
  scale: number,
): number | number[] | undefined {
  if (value == null || scale === 1) {
    return value;
  }
  if (typeof value === 'number') {
    return scaleDashNumber(value, scale);
  }
  return value.map((entry) => scaleDashNumber(entry, scale));
}

function scaleDecal(decal: ChartDecal, scale: number): ChartDecal {
  const resolved = resolveChartPatternScale(scale);
  if (resolved === 1) {
    return decal;
  }
  return {
    ...decal,
    dashArrayX: scaleDashArrayX(decal.dashArrayX, resolved),
    dashArrayY: scaleDashArrayY(decal.dashArrayY, resolved),
  };
}

const TEXTURE_DECALS: Record<ChartPatternTextureId, Omit<ChartDecal, 'color'>> = {
  dots: {
    symbol: 'circle',
    symbolSize: 1,
    dashArrayX: [7, 3],
    dashArrayY: [7, 3],
  },
  diagonal: {
    symbol: 'rect',
    symbolSize: 1,
    dashArrayX: [1, 0],
    dashArrayY: [7, 3],
    rotation: -Math.PI / 4,
  },
  crosshatch: {
    symbol: 'path://M0 2L2 0L12 10L10 12ZM10 0L12 2L2 12L0 10Z',
    symbolSize: 1,
    dashArrayX: [7, 3],
    dashArrayY: [7, 3],
  },
  waves: {
    symbol: 'path://M0 4C2 0 4 0 6 4S10 8 12 4L12 6C10 10 8 10 6 6S2 2 0 6Z',
    symbolSize: 1,
    symbolKeepAspect: true,
    dashArrayX: [16, 4],
    dashArrayY: [10, 3],
  },
  stars: {
    symbol: 'path://M6 0L7.8 3.8L12 4.4L9 7.3L9.7 11.5L6 9.5L2.3 11.5L3 7.3L0 4.4L4.2 3.8Z',
    symbolSize: 1,
    symbolKeepAspect: true,
    dashArrayX: [8, 3],
    dashArrayY: [8, 3],
  },
  diamonds: {
    symbol: 'diamond',
    symbolSize: 1,
    dashArrayX: [7, 3],
    dashArrayY: [7, 3],
  },
  horizontal: {
    symbol: 'rect',
    symbolSize: 1,
    dashArrayX: [1, 0],
    dashArrayY: [7, 3],
    rotation: 0,
  },
};

export function chartPatternDecal(
  pattern: ChartPatternPresetId | null | undefined,
  fill: string,
  scale = CHART_PATTERN_SCALE_DEFAULT,
): ChartDecal | undefined {
  if (!pattern || !isChartPatternPresetId(pattern)) {
    return undefined;
  }

  const icon = chartPatternIcon(pattern);
  const { draw, gap } = CHART_PATTERN_ICON_TILE;
  const ink = patternColor(fill);
  const base: Omit<ChartDecal, 'color'> = icon
    ? {
        symbol: iconDecalSymbol(icon, ink),
        symbolSize: 1,
        symbolKeepAspect: true,
        dashArrayX: [draw, gap],
        dashArrayY: [draw, gap],
      }
    : TEXTURE_DECALS[pattern as ChartPatternTextureId];

  return scaleDecal({ ...base, color: ink }, scale);
}
