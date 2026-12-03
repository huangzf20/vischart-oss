import { describe, expect, it } from 'vitest';
import { computeStaticGraphPositions } from './graphStaticLayout';

describe('computeStaticGraphPositions', () => {
  it('returns a point for every node and is deterministic', () => {
    const nodes = ['A', 'B', 'C', 'D'];
    const links = [
      { source: 'A', target: 'B', value: 1 },
      { source: 'B', target: 'C', value: 1 },
      { source: 'C', target: 'A', value: 1 },
      { source: 'A', target: 'D', value: 1 },
    ];
    const first = computeStaticGraphPositions(nodes, links);
    const second = computeStaticGraphPositions(nodes, links);
    expect([...first.keys()].sort()).toEqual(nodes.slice().sort());
    for (const name of nodes) {
      expect(first.get(name)?.x).toBe(second.get(name)?.x);
      expect(first.get(name)?.y).toBe(second.get(name)?.y);
      expect(Number.isFinite(first.get(name)?.x)).toBe(true);
      expect(Number.isFinite(first.get(name)?.y)).toBe(true);
    }
  });

  it('keeps connected clusters spatially separated from a distant bridge', () => {
    const nodes = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3'];
    const links = [
      { source: 'A1', target: 'A2', value: 1 },
      { source: 'A2', target: 'A3', value: 1 },
      { source: 'A3', target: 'A1', value: 1 },
      { source: 'B1', target: 'B2', value: 1 },
      { source: 'B2', target: 'B3', value: 1 },
      { source: 'B3', target: 'B1', value: 1 },
      { source: 'A1', target: 'B1', value: 1 },
    ];
    const points = computeStaticGraphPositions(nodes, links);
    const clusterCenter = (names: string[]) => {
      const xs = names.map((name) => points.get(name)!.x);
      const ys = names.map((name) => points.get(name)!.y);
      return {
        x: xs.reduce((sum, value) => sum + value, 0) / names.length,
        y: ys.reduce((sum, value) => sum + value, 0) / names.length,
      };
    };
    const a = clusterCenter(['A1', 'A2', 'A3']);
    const b = clusterCenter(['B1', 'B2', 'B3']);
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    expect(dist).toBeGreaterThan(120);
  });
});
