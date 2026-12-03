import { linearGradientObjectBoxCoords } from '../../lib/gradientPaint';
import { parseGradientCss } from '../../lib/colorPalettes';

type ShapeGradientDefsProps = {
  id: string;
  value: string;
};

export function ShapeGradientDefs({ id, value }: ShapeGradientDefsProps) {
  const parsed = parseGradientCss(value);
  if (!parsed) {
    return null;
  }

  const stops = [...parsed.stops].sort((a, b) => a.offset - b.offset);

  if (parsed.type === 'radial') {
    return (
      <radialGradient cx="50%" cy="50%" gradientUnits="objectBoundingBox" id={id} r="50%">
        {stops.map((stop) => (
          <stop key={stop.id} offset={`${stop.offset}%`} stopColor={stop.color} />
        ))}
      </radialGradient>
    );
  }

  const coords = linearGradientObjectBoxCoords(parsed.angle);
  return (
    <linearGradient gradientUnits="objectBoundingBox" id={id} {...coords}>
      {stops.map((stop) => (
        <stop key={stop.id} offset={`${stop.offset}%`} stopColor={stop.color} />
      ))}
    </linearGradient>
  );
}
