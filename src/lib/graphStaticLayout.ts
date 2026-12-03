/**
 * Deterministic static positions for relationship graphs (layout: 'none').
 * Author: Mike
 */

export type GraphLayoutLink = {
  source: string;
  target: string;
  value: number;
};

export type GraphPoint = {
  x: number;
  y: number;
};

/**
 * Run a cooled force simulation once and return fixed coordinates.
 * ECharts maps the bounding box of these x/y values into the series viewport.
 */
export function computeStaticGraphPositions(
  nodeNames: string[],
  links: GraphLayoutLink[],
): Map<string, GraphPoint> {
  const count = nodeNames.length;
  const positions = new Map<string, GraphPoint>();
  if (count === 0) {
    return positions;
  }
  if (count === 1) {
    positions.set(nodeNames[0]!, { x: 0, y: 0 });
    return positions;
  }

  type Body = { name: string; x: number; y: number; vx: number; vy: number };
  const bodies: Body[] = nodeNames.map((name, index) => {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
    const radius = 40 + count * 8;
    return {
      name,
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      vx: 0,
      vy: 0,
    };
  });
  const indexByName = new Map(nodeNames.map((name, index) => [name, index]));
  const edges = links
    .map((link) => ({
      source: indexByName.get(link.source),
      target: indexByName.get(link.target),
      weight: Math.max(link.value, 1),
    }))
    .filter(
      (edge): edge is { source: number; target: number; weight: number } =>
        edge.source !== undefined &&
        edge.target !== undefined &&
        edge.source !== edge.target,
    );

  const idealLength = 110 + Math.min(count, 24) * 4;
  const repulsion = 7000 + count * 220;
  const iterations = Math.min(450, 100 + count * 14);

  for (let step = 0; step < iterations; step += 1) {
    const cool = 1 - step / iterations;

    for (let i = 0; i < count; i += 1) {
      for (let j = i + 1; j < count; j += 1) {
        const left = bodies[i]!;
        const right = bodies[j]!;
        let dx = left.x - right.x;
        let dy = left.y - right.y;
        let distSq = dx * dx + dy * dy;
        if (distSq < 0.01) {
          dx = ((i + 1) * 0.37) % 1 || 0.1;
          dy = ((j + 1) * 0.53) % 1 || 0.1;
          distSq = dx * dx + dy * dy;
        }
        const dist = Math.sqrt(distSq);
        const force = (repulsion / distSq) * cool;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        left.vx += fx;
        left.vy += fy;
        right.vx -= fx;
        right.vy -= fy;
      }
    }

    for (const edge of edges) {
      const source = bodies[edge.source]!;
      const target = bodies[edge.target]!;
      const dx = target.x - source.x;
      const dy = target.y - source.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 0.01;
      const pull = ((dist - idealLength) / dist) * 0.045 * Math.min(edge.weight, 4);
      source.vx += dx * pull;
      source.vy += dy * pull;
      target.vx -= dx * pull;
      target.vy -= dy * pull;
    }

    for (const body of bodies) {
      // Weaker centering so clusters can sit farther apart before fit-to-view.
      body.vx -= body.x * 0.006;
      body.vy -= body.y * 0.006;
      body.x += body.vx * 0.12;
      body.y += body.vy * 0.12;
      body.vx *= 0.55;
      body.vy *= 0.55;
    }
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const body of bodies) {
    minX = Math.min(minX, body.x);
    maxX = Math.max(maxX, body.x);
    minY = Math.min(minY, body.y);
    maxY = Math.max(maxY, body.y);
  }
  const spanX = Math.max(maxX - minX, 1);
  const spanY = Math.max(maxY - minY, 1);
  const pad = 80;
  const size = 900;

  for (const body of bodies) {
    positions.set(body.name, {
      x: pad + ((body.x - minX) / spanX) * size,
      y: pad + ((body.y - minY) / spanY) * size,
    });
  }
  return positions;
}
