import { clamp, hexToRgb, normalizeHex, rgbToHex } from './colorUtils';

export type ColorPaletteGroup = {
  id: string;
  name: string;
  colors: string[];
};

/**
 * Curated color-series presets shown in the unified color picker.
 * Ordered as hue ramps, trend palettes, mood palettes, then seasons.
 */
export const canvasColorPaletteGroups: ColorPaletteGroup[] = [
  {
    id: 'gray',
    name: 'Gray',
    colors: [
      '#ffffff',
      '#eceef2',
      '#d4d8df',
      '#b4bac4',
      '#9098a4',
      '#6b7380',
      '#4a515c',
      '#272c34',
      '#000000',
    ],
  },
  {
    id: 'red',
    name: 'Red',
    colors: [
      '#fff0f1',
      '#ffd4d7',
      '#ffadb3',
      '#f57a83',
      '#e54857',
      '#c9283a',
      '#9e1a2c',
      '#6f1221',
      '#3d0a14',
    ],
  },
  {
    id: 'orange',
    name: 'Orange',
    colors: [
      '#fff2e8',
      '#ffdbc0',
      '#fbb888',
      '#f18f4f',
      '#e06a28',
      '#c24a16',
      '#953714',
      '#682510',
      '#3a150a',
    ],
  },
  {
    id: 'yellow',
    name: 'Yellow',
    colors: [
      '#fff8d8',
      '#fcedaa',
      '#f0dc6e',
      '#dbc338',
      '#bea218',
      '#968014',
      '#6e5d12',
      '#4a3e0f',
      '#28210a',
    ],
  },
  {
    id: 'green',
    name: 'Green',
    colors: [
      '#edf8e9',
      '#d4efc8',
      '#aedf9c',
      '#7fc870',
      '#4db050',
      '#2f8f3b',
      '#1f6b2d',
      '#164a22',
      '#0c2c16',
    ],
  },
  {
    id: 'cyan',
    name: 'Cyan',
    colors: [
      '#e8faf8',
      '#c5f0ea',
      '#95e0d9',
      '#5fc8c4',
      '#30a8aa',
      '#1c8588',
      '#156266',
      '#114448',
      '#0a282c',
    ],
  },
  {
    id: 'blue',
    name: 'Blue',
    colors: [
      '#edf4ff',
      '#d4e4ff',
      '#acc9fc',
      '#7aa5f4',
      '#4d80e4',
      '#3260c6',
      '#25469c',
      '#1d3170',
      '#121c42',
    ],
  },
  {
    id: 'purple',
    name: 'Purple',
    colors: [
      '#fbf4ff',
      '#ead8ff',
      '#d2aff4',
      '#b77de0',
      '#974fc5',
      '#752da5',
      '#561c7f',
      '#391252',
      '#200a30',
    ],
  },
  {
    id: 'activity',
    name: 'Activity',
    colors: [
      '#ff3f57',
      '#ff762e',
      '#ffbd12',
      '#b8d918',
      '#25c579',
      '#00b9bd',
      '#237ee8',
      '#7049df',
      '#d83ca6',
    ],
  },
  {
    id: 'warm',
    name: 'Warm',
    colors: [
      '#fff1dc',
      '#ffd09a',
      '#f5a15f',
      '#e6773f',
      '#c9533d',
      '#a43a42',
      '#7b2944',
      '#552039',
      '#331527',
    ],
  },
  {
    id: 'cool',
    name: 'Cool',
    colors: [
      '#effcff',
      '#c9f2ef',
      '#91dfda',
      '#55c4c7',
      '#2a9bb0',
      '#2475a4',
      '#28558f',
      '#2a3870',
      '#1d2348',
    ],
  },
  {
    id: 'macaron',
    name: 'Macaron',
    colors: [
      '#f7a8b8',
      '#f8bc9c',
      '#f6d498',
      '#dce8a4',
      '#aee0b4',
      '#90d4cc',
      '#96c4e4',
      '#c0b4e4',
      '#e4acd4',
    ],
  },
  {
    id: 'cream',
    name: 'Cream',
    colors: [
      '#fffaf2',
      '#f8f0e2',
      '#edddc6',
      '#dfc8aa',
      '#cfb08e',
      '#b89674',
      '#9a7658',
      '#785640',
      '#523828',
    ],
  },
  {
    id: 'industrial',
    name: 'Industrial',
    colors: [
      '#171a1f',
      '#2a2f36',
      '#444b54',
      '#646c76',
      '#8a929a',
      '#b4bac0',
      '#d8dbde',
      '#f0b24b',
      '#d85b2b',
    ],
  },
  {
    id: 'pure',
    name: 'Pure',
    colors: [
      '#ffffff',
      '#f4fafc',
      '#e2f1f5',
      '#c8e4eb',
      '#a4d0da',
      '#78b8c6',
      '#4e98aa',
      '#327484',
      '#1e4e5c',
    ],
  },
  {
    id: 'gentle',
    name: 'Gentle',
    colors: [
      '#fff4f2',
      '#fce4e4',
      '#f0d4e4',
      '#e0d4ec',
      '#d4dcec',
      '#cce4e2',
      '#d6e8d0',
      '#ece4cc',
      '#e0bcc8',
    ],
  },
  {
    id: 'sporty',
    name: 'Sporty',
    colors: [
      '#f24444',
      '#ff6e28',
      '#ffa028',
      '#e8c838',
      '#48b96b',
      '#28b8c0',
      '#387ce8',
      '#6e52d8',
      '#dd4e9a',
    ],
  },
  {
    id: 'business',
    name: 'Business',
    colors: [
      '#12243b',
      '#1c3450',
      '#2a4e70',
      '#3c6a8e',
      '#5688a8',
      '#7aa4bc',
      '#a0bcc8',
      '#c8d6dc',
      '#e8eef0',
    ],
  },
  {
    id: 'festive',
    name: 'Festive',
    colors: [
      '#841b25',
      '#a8262c',
      '#cc3638',
      '#e85448',
      '#f08050',
      '#f0b048',
      '#e0c050',
      '#c49a30',
      '#f7e7ae',
    ],
  },
  {
    id: 'spring',
    name: 'Spring',
    colors: [
      '#f5d6df',
      '#f4deb8',
      '#e0e6a8',
      '#b8dca8',
      '#90d4b4',
      '#88d0cc',
      '#98c8e4',
      '#bcb8e0',
      '#e8b8d0',
    ],
  },
  {
    id: 'summer',
    name: 'Summer',
    colors: [
      '#e8f7ff',
      '#b8eaf6',
      '#68d4e4',
      '#28b4cc',
      '#24b8a0',
      '#70c878',
      '#f0cf56',
      '#f09a4e',
      '#e85c68',
    ],
  },
  {
    id: 'autumn',
    name: 'Autumn',
    colors: [
      '#f6e2be',
      '#eec890',
      '#e0a85c',
      '#cc8440',
      '#b06430',
      '#904c28',
      '#703828',
      '#502820',
      '#301818',
    ],
  },
  {
    id: 'winter',
    name: 'Winter',
    colors: [
      '#f6f9fb',
      '#e6eef4',
      '#cadceb',
      '#a4c0d4',
      '#7ca0b8',
      '#5a8098',
      '#406078',
      '#2a4458',
      '#142430',
    ],
  },
];

export type GradientType = 'linear' | 'radial';

export type GradientStop = {
  id: string;
  color: string;
  offset: number;
};

export type GradientValue = {
  type: GradientType;
  angle: number;
  stops: GradientStop[];
};

let stopIdSeq = 0;
function nextStopId(): string {
  stopIdSeq += 1;
  return `stop-${stopIdSeq}`;
}

export function createDefaultGradient(seedColor = '#4285f4'): GradientValue {
  return {
    type: 'linear',
    angle: 90,
    stops: [
      { id: nextStopId(), color: normalizeHex(seedColor), offset: 0 },
      { id: nextStopId(), color: '#ffffff', offset: 100 },
    ],
  };
}

export function buildGradientCss(gradient: GradientValue): string {
  const stopsCss = [...gradient.stops]
    .sort((a, b) => a.offset - b.offset)
    .map((stop) => `${stop.color} ${stop.offset}%`)
    .join(', ');

  if (gradient.type === 'radial') {
    return `radial-gradient(circle, ${stopsCss})`;
  }

  return `linear-gradient(${gradient.angle}deg, ${stopsCss})`;
}

const STOP_PATTERN = /^(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|[a-zA-Z]+)(?:\s+([\d.]+)%)?$/;

function parseStopColor(value: string): string {
  return /^#/.test(value) ? normalizeHex(value) : value;
}

/** CSS: missing first = 0%, missing last = 100%, gaps evenly spaced. */
function assignStopOffsets(
  stops: Array<{ color: string; offset?: number }>,
): GradientStop[] {
  const offsets: Array<number | undefined> = stops.map((stop) => stop.offset);
  if (offsets[0] === undefined) {
    offsets[0] = 0;
  }
  const last = offsets.length - 1;
  if (offsets[last] === undefined) {
    offsets[last] = 100;
  }

  let i = 1;
  while (i < last) {
    if (offsets[i] !== undefined) {
      i += 1;
      continue;
    }
    let j = i;
    while (j < last && offsets[j] === undefined) {
      j += 1;
    }
    const start = offsets[i - 1] ?? 0;
    const end = offsets[j] ?? 100;
    const span = j - i + 1;
    for (let k = 0; k < j - i; k += 1) {
      offsets[i + k] = start + ((end - start) * (k + 1)) / span;
    }
    i = j;
  }

  let previous = 0;
  return stops.map((stop, index) => {
    const offset = Math.max(previous, offsets[index] ?? 0);
    previous = offset;
    return { id: nextStopId(), color: stop.color, offset };
  });
}

function parseStops(stopsText: string): GradientStop[] {
  const parsed = stopsText
    .split(/,(?![^(]*\))/)
    .map((part) => part.trim())
    .filter(Boolean)
    .flatMap((part) => {
      const match = STOP_PATTERN.exec(part);
      if (!match) {
        return [];
      }
      return [
        {
          color: parseStopColor(match[1]),
          offset: match[2] === undefined ? undefined : Number(match[2]),
        },
      ];
    });

  if (parsed.length < 2) {
    return [];
  }

  return assignStopOffsets(parsed);
}

export function parseGradientCss(value: string): GradientValue | null {
  const trimmed = value.trim();
  const linearMatch = /^linear-gradient\(\s*([\d.]+)deg\s*,\s*(.+)\)$/i.exec(trimmed);
  if (linearMatch) {
    const stops = parseStops(linearMatch[2]);
    if (stops.length >= 2) {
      return { type: 'linear', angle: Number(linearMatch[1]), stops };
    }
  }

  const radialMatch = /^radial-gradient\(\s*circle\s*,\s*(.+)\)$/i.exec(trimmed);
  if (radialMatch) {
    const stops = parseStops(radialMatch[1]);
    if (stops.length >= 2) {
      return { type: 'radial', angle: 90, stops };
    }
  }

  return null;
}

export function isGradientValue(value?: string): boolean {
  if (!value) {
    return false;
  }
  return /^(linear|radial)-gradient\(/i.test(value.trim());
}

/** WCAG relative luminance, or null when the value is not a solid hex. */
export function relativeLuminance(hex: string): number | null {
  const rgb = hexToRgb(hex);
  if (!rgb) {
    return null;
  }
  const channel = (value: number) => {
    const srgb = value / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

/** Contrast ratio between two solid hex colors, or null when either is not hex. */
export function contrastRatio(a: string, b: string): number | null {
  const first = relativeLuminance(a);
  const second = relativeLuminance(b);
  if (first === null || second === null) {
    return null;
  }
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Mix a solid hex color toward white by `amount` (0 = unchanged, 1 = white).
 * Non-hex input is returned unchanged. Used for sunburst group-fade shading.
 */
export function lightenColor(hex: string, amount: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) {
    return hex;
  }
  const t = clamp(amount, 0, 1);
  return rgbToHex(
    rgb.r + (255 - rgb.r) * t,
    rgb.g + (255 - rgb.g) * t,
    rgb.b + (255 - rgb.b) * t,
  );
}
