const SAMPLE_MAX_EDGE = 160;
const WHITE_THRESHOLD = 245;
const MIN_ALPHA = 128;

type ColorPoint = {
  blue: number;
  count: number;
  green: number;
  red: number;
};

type ColorBox = {
  points: ColorPoint[];
  population: number;
};

function channelRange(points: ColorPoint[], channel: 'blue' | 'green' | 'red'): number {
  let minimum = 255;
  let maximum = 0;
  for (const point of points) {
    minimum = Math.min(minimum, point[channel]);
    maximum = Math.max(maximum, point[channel]);
  }
  return maximum - minimum;
}

function createBox(points: ColorPoint[]): ColorBox {
  return {
    points,
    population: points.reduce((total, point) => total + point.count, 0),
  };
}

function splitBox(box: ColorBox): [ColorBox, ColorBox] | null {
  if (box.points.length < 2) {
    return null;
  }

  const channels = ['red', 'green', 'blue'] as const;
  const channel = channels.reduce((widest, candidate) =>
    channelRange(box.points, candidate) > channelRange(box.points, widest)
      ? candidate
      : widest,
  );
  const sorted = [...box.points].sort((left, right) => left[channel] - right[channel]);
  const midpoint = box.population / 2;
  let population = 0;
  let splitIndex = 1;

  for (let index = 0; index < sorted.length - 1; index += 1) {
    population += sorted[index].count;
    splitIndex = index + 1;
    if (population >= midpoint) {
      break;
    }
  }

  return [createBox(sorted.slice(0, splitIndex)), createBox(sorted.slice(splitIndex))];
}

function averageColor(box: ColorBox): ColorPoint {
  const totals = box.points.reduce(
    (result, point) => ({
      blue: result.blue + point.blue * point.count,
      green: result.green + point.green * point.count,
      red: result.red + point.red * point.count,
    }),
    { blue: 0, green: 0, red: 0 },
  );

  return {
    blue: Math.round(totals.blue / box.population),
    count: box.population,
    green: Math.round(totals.green / box.population),
    red: Math.round(totals.red / box.population),
  };
}

function toHex({ blue, green, red }: ColorPoint): string {
  return `#${[red, green, blue]
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')}`;
}

/**
 * Quantizes RGBA pixels into dominant colors. Transparent and near-white
 * pixels are ignored; black remains eligible.
 */
export function extractDominantColorsFromPixels(
  pixels: Uint8ClampedArray,
  maxColors = 5,
): string[] {
  if (maxColors <= 0) {
    return [];
  }

  const histogram = new Map<
    number,
    { blue: number; count: number; green: number; red: number }
  >();

  for (let index = 0; index + 3 < pixels.length; index += 4) {
    const red = pixels[index];
    const green = pixels[index + 1];
    const blue = pixels[index + 2];
    const alpha = pixels[index + 3];
    if (
      alpha < MIN_ALPHA ||
      (red >= WHITE_THRESHOLD && green >= WHITE_THRESHOLD && blue >= WHITE_THRESHOLD)
    ) {
      continue;
    }

    const redBin = Math.min(15, Math.round(red / 16));
    const greenBin = Math.min(15, Math.round(green / 16));
    const blueBin = Math.min(15, Math.round(blue / 16));
    const key = (redBin << 8) | (greenBin << 4) | blueBin;
    const current = histogram.get(key);
    if (current) {
      current.red += red;
      current.green += green;
      current.blue += blue;
      current.count += 1;
    } else {
      histogram.set(key, { blue, count: 1, green, red });
    }
  }

  const points = [...histogram.values()].map((entry) => ({
    blue: Math.round(entry.blue / entry.count),
    count: entry.count,
    green: Math.round(entry.green / entry.count),
    red: Math.round(entry.red / entry.count),
  }));
  if (points.length === 0) {
    return [];
  }

  const boxes = [createBox(points)];
  while (boxes.length < maxColors) {
    let candidateIndex = -1;
    let candidateScore = -1;
    for (let index = 0; index < boxes.length; index += 1) {
      const box = boxes[index];
      const range = Math.max(
        channelRange(box.points, 'red'),
        channelRange(box.points, 'green'),
        channelRange(box.points, 'blue'),
      );
      const score = box.points.length > 1 ? range * box.population : -1;
      if (score > candidateScore) {
        candidateIndex = index;
        candidateScore = score;
      }
    }

    if (candidateIndex < 0) {
      break;
    }
    const split = splitBox(boxes[candidateIndex]);
    if (!split) {
      break;
    }
    boxes.splice(candidateIndex, 1, ...split);
  }

  return boxes
    .map(averageColor)
    .sort((left, right) => right.count - left.count)
    .map(toHex);
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('The selected image could not be read.'));
    };
    image.src = url;
  });
}

export async function extractDominantColorsFromImage(
  file: File,
  maxColors = 5,
): Promise<string[]> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Choose an image file.');
  }

  const image = await loadImage(file);
  if (!image.naturalWidth || !image.naturalHeight) {
    throw new Error('The selected image has no visible pixels.');
  }

  const scale = Math.min(1, SAMPLE_MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    throw new Error('Image color extraction is not supported in this browser.');
  }

  context.drawImage(image, 0, 0, width, height);
  return extractDominantColorsFromPixels(context.getImageData(0, 0, width, height).data, maxColors);
}
