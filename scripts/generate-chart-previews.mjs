/**
 * Generate static chart-type preview SVGs into public/chart-previews/.
 * Author: Mike
 *
 * Run: node scripts/generate-chart-previews.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, '../public/chart-previews');

const B = '#5B8DEF';
const P = '#B8A9E8';
const O = '#F0A878';
const Y = '#F5D76E';
const G = '#7BC67E';
const R = '#E87B7B';

function svg(body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 48" fill="none">${body}</svg>\n`;
}

function roundedRect(x, y, w, h, fill, rx = 2.5) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"/>`;
}

function circle(cx, cy, r, fill) {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`;
}

function line(points, stroke, width = 2) {
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0]} ${p[1]}`).join(' ');
  return `<path d="${d}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function dots(points, fill, r = 2.2) {
  return points.map(([x, y]) => circle(x, y, r, fill)).join('');
}

/** Pie/donut slices via path arcs */
function pieSlice(cx, cy, r, startDeg, endDeg, fill) {
  const toRad = (d) => ((d - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(toRad(startDeg));
  const y1 = cy + r * Math.sin(toRad(startDeg));
  const x2 = cx + r * Math.cos(toRad(endDeg));
  const y2 = cy + r * Math.sin(toRad(endDeg));
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return `<path d="M${cx} ${cy} L${x1} ${y1} A${r} ${r} 0 ${large} 1 ${x2} ${y2} Z" fill="${fill}"/>`;
}

function donutSlice(cx, cy, rOuter, rInner, startDeg, endDeg, fill) {
  const toRad = (d) => ((d - 90) * Math.PI) / 180;
  const ox1 = cx + rOuter * Math.cos(toRad(startDeg));
  const oy1 = cy + rOuter * Math.sin(toRad(startDeg));
  const ox2 = cx + rOuter * Math.cos(toRad(endDeg));
  const oy2 = cy + rOuter * Math.sin(toRad(endDeg));
  const ix1 = cx + rInner * Math.cos(toRad(endDeg));
  const iy1 = cy + rInner * Math.sin(toRad(endDeg));
  const ix2 = cx + rInner * Math.cos(toRad(startDeg));
  const iy2 = cy + rInner * Math.sin(toRad(startDeg));
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return `<path d="M${ox1} ${oy1} A${rOuter} ${rOuter} 0 ${large} 1 ${ox2} ${oy2} L${ix1} ${iy1} A${rInner} ${rInner} 0 ${large} 0 ${ix2} ${iy2} Z" fill="${fill}"/>`;
}

const previews = {
  // —— Bar ——
  bar: () =>
    svg(
      [
        roundedRect(10, 10, 9, 30, B),
        roundedRect(22, 16, 9, 24, B),
        roundedRect(34, 22, 9, 18, B),
        roundedRect(46, 28, 9, 12, B),
      ].join(''),
    ),

  horizontalBar: () =>
    svg(
      [
        roundedRect(8, 8, 44, 7, B),
        roundedRect(8, 17, 34, 7, B),
        roundedRect(8, 26, 26, 7, B),
        roundedRect(8, 35, 16, 7, B),
      ].join(''),
    ),

  categoryBar: () =>
    svg(
      [
        roundedRect(10, 10, 9, 30, B),
        roundedRect(22, 16, 9, 24, P),
        roundedRect(34, 22, 9, 18, O),
        roundedRect(46, 28, 9, 12, Y),
      ].join(''),
    ),

  categoryHorizontalBar: () =>
    svg(
      [
        roundedRect(8, 8, 44, 7, B),
        roundedRect(8, 17, 34, 7, P),
        roundedRect(8, 26, 26, 7, O),
        roundedRect(8, 35, 16, 7, Y),
      ].join(''),
    ),

  groupedBar: () =>
    svg(
      [
        // group 1
        roundedRect(8, 14, 6, 26, B),
        roundedRect(15, 22, 6, 18, P),
        // group 2
        roundedRect(26, 10, 6, 30, B),
        roundedRect(33, 18, 6, 22, P),
        // group 3
        roundedRect(44, 16, 6, 24, B),
        roundedRect(51, 24, 6, 16, P),
      ].join(''),
    ),

  groupedHorizontalBar: () =>
    svg(
      [
        roundedRect(8, 7, 30, 5, B),
        roundedRect(8, 13, 22, 5, P),
        roundedRect(8, 22, 40, 5, B),
        roundedRect(8, 28, 28, 5, P),
        roundedRect(8, 37, 24, 5, B),
        roundedRect(8, 43, 16, 5, P),
      ].join(''),
    ),

  stackedBar: () =>
    svg(
      [
        // bar1
        roundedRect(12, 28, 10, 12, B, 0),
        roundedRect(12, 18, 10, 10, P, 0),
        roundedRect(12, 10, 10, 8, O, 2),
        // bar2
        roundedRect(28, 32, 10, 8, B, 0),
        roundedRect(28, 24, 10, 8, P, 0),
        roundedRect(28, 14, 10, 10, O, 2),
        // bar3
        roundedRect(44, 30, 10, 10, B, 0),
        roundedRect(44, 22, 10, 8, P, 0),
        roundedRect(44, 12, 10, 10, O, 2),
      ].join(''),
    ),

  stackedHorizontalBar: () =>
    svg(
      [
        roundedRect(8, 10, 16, 8, B, 0),
        roundedRect(24, 10, 14, 8, P, 0),
        roundedRect(38, 10, 12, 8, O, 2),
        roundedRect(8, 22, 12, 8, B, 0),
        roundedRect(20, 22, 16, 8, P, 0),
        roundedRect(36, 22, 10, 8, O, 2),
        roundedRect(8, 34, 18, 8, B, 0),
        roundedRect(26, 34, 10, 8, P, 0),
        roundedRect(36, 34, 14, 8, O, 2),
      ].join(''),
    ),

  percentStackedBar: () =>
    svg(
      [
        // equal-height 100% stacks
        roundedRect(12, 28, 10, 12, B, 0),
        roundedRect(12, 18, 10, 10, P, 0),
        roundedRect(12, 8, 10, 10, O, 2),
        roundedRect(28, 30, 10, 10, B, 0),
        roundedRect(28, 18, 10, 12, P, 0),
        roundedRect(28, 8, 10, 10, O, 2),
        roundedRect(44, 26, 10, 14, B, 0),
        roundedRect(44, 16, 10, 10, P, 0),
        roundedRect(44, 8, 10, 8, O, 2),
      ].join(''),
    ),

  percentStackedHorizontalBar: () =>
    svg(
      [
        roundedRect(8, 10, 18, 8, B, 0),
        roundedRect(26, 10, 16, 8, P, 0),
        roundedRect(42, 10, 14, 8, O, 2),
        roundedRect(8, 22, 14, 8, B, 0),
        roundedRect(22, 22, 20, 8, P, 0),
        roundedRect(42, 22, 14, 8, O, 2),
        roundedRect(8, 34, 22, 8, B, 0),
        roundedRect(30, 34, 12, 8, P, 0),
        roundedRect(42, 34, 14, 8, O, 2),
      ].join(''),
    ),

  divergingBar: () =>
    svg(
      [
        // left (negative) — orange
        roundedRect(8, 10, 18, 7, O),
        roundedRect(14, 20, 12, 7, O),
        roundedRect(18, 30, 8, 7, O),
        // center line
        `<line x1="32" y1="6" x2="32" y2="42" stroke="#D0D5E0" stroke-width="1.5"/>`,
        // right (positive) — blue
        roundedRect(32, 10, 20, 7, B),
        roundedRect(32, 20, 14, 7, B),
        roundedRect(32, 30, 10, 7, B),
      ].join(''),
    ),

  // Waterfall: full Total + floating descending segments
  waterfall: () =>
    svg(
      [
        roundedRect(8, 8, 8, 32, B, 0),
        roundedRect(20, 8, 8, 14, B, 0),
        roundedRect(32, 22, 8, 10, B, 0),
        roundedRect(44, 32, 8, 8, B, 0),
      ].join(''),
    ),

  horizontalWaterfall: () =>
    svg(
      [
        roundedRect(8, 8, 48, 7, B, 0),
        roundedRect(28, 18, 28, 7, B, 0),
        roundedRect(40, 28, 16, 7, B, 0),
        roundedRect(48, 38, 8, 7, B, 0),
      ].join(''),
    ),

  // —— Line ——
  line: () => {
    const pts = [
      [8, 34],
      [20, 28],
      [32, 18],
      [44, 22],
      [56, 10],
    ];
    return svg(line(pts, B) + dots(pts, B));
  },

  multiLine: () => {
    const a = [
      [8, 32],
      [20, 26],
      [32, 16],
      [44, 20],
      [56, 12],
    ];
    const b = [
      [8, 36],
      [20, 30],
      [32, 28],
      [44, 18],
      [56, 22],
    ];
    const c = [
      [8, 28],
      [20, 22],
      [32, 24],
      [44, 14],
      [56, 8],
    ];
    return svg(line(a, B) + dots(a, B) + line(b, P) + dots(b, P) + line(c, O) + dots(c, O));
  },

  area: () =>
    svg(
      `<path d="M6 36 C14 32 20 20 28 18 C36 16 42 24 50 20 C54 18 56 14 58 12 L58 40 L6 40 Z" fill="${B}" opacity="0.85"/>` +
        `<path d="M6 36 C14 32 20 20 28 18 C36 16 42 24 50 20 C54 18 56 14 58 12" stroke="${B}" stroke-width="1.5" stroke-linecap="round"/>`,
    ),

  stackedArea: () =>
    svg(
      [
        `<path d="M6 40 C14 36 18 28 26 26 C34 24 38 30 46 28 C52 27 56 24 58 22 L58 40 Z" fill="${B}"/>`,
        `<path d="M6 28 C12 24 18 18 26 16 C34 14 38 20 46 18 C52 17 56 14 58 12 L58 22 C56 24 52 27 46 28 C38 30 34 24 26 26 C18 28 14 36 6 40 Z" fill="${P}"/>`,
        `<path d="M6 20 C12 16 18 10 26 8 C34 6 38 12 46 10 C52 9 56 6 58 4 L58 12 C56 14 52 17 46 18 C38 20 34 14 26 16 C18 18 12 24 6 28 Z" fill="${O}"/>`,
      ].join(''),
    ),

  // —— Pie ——
  pie: () =>
    svg(
      pieSlice(32, 24, 18, 0, 140, B) +
        pieSlice(32, 24, 18, 140, 230, P) +
        pieSlice(32, 24, 18, 230, 300, O) +
        pieSlice(32, 24, 18, 300, 360, Y),
    ),

  donut: () =>
    svg(
      donutSlice(32, 24, 18, 9, 0, 140, B) +
        donutSlice(32, 24, 18, 9, 140, 230, P) +
        donutSlice(32, 24, 18, 9, 230, 300, O) +
        donutSlice(32, 24, 18, 9, 300, 360, Y),
    ),

  halfDonut: () =>
    svg(
      // Top semicircle: left (-90°) through top (0°) to right (90°), sitting on baseline
      donutSlice(32, 32, 20, 10, -90, -20, B) +
        donutSlice(32, 32, 20, 10, -20, 30, P) +
        donutSlice(32, 32, 20, 10, 30, 70, O) +
        donutSlice(32, 32, 20, 10, 70, 90, Y),
    ),

  rose: () => {
    // Nightingale rose — different radius petals
    const petals = [
      [0, 70, 18, B],
      [70, 140, 12, P],
      [140, 210, 16, O],
      [210, 280, 10, Y],
      [280, 360, 14, G],
    ];
    return svg(
      petals
        .map(([s, e, r, fill]) => pieSlice(32, 24, r, s, e, fill))
        .join(''),
    );
  },

  // —— Scatter ——
  scatter: () => {
    const pts = [
      [12, 34],
      [18, 28],
      [24, 32],
      [30, 20],
      [36, 24],
      [42, 14],
      [48, 18],
      [54, 10],
      [16, 18],
      [40, 30],
    ];
    return svg(pts.map(([x, y]) => circle(x, y, 2.5, B)).join(''));
  },

  bubble: () => {
    const pts = [
      [12, 34, 3, B],
      [20, 26, 5, O],
      [28, 30, 4, G],
      [36, 18, 7, B],
      [44, 22, 6, O],
      [52, 12, 9, G],
      [16, 16, 4, B],
      [40, 32, 5, O],
    ];
    return svg(pts.map(([x, y, r, fill]) => circle(x, y, r, fill)).join(''));
  },

  scatterLinear: () => {
    const pts = [
      [10, 36],
      [18, 30],
      [26, 26],
      [34, 20],
      [42, 16],
      [50, 12],
      [22, 34],
      [38, 14],
    ];
    return svg(
      `<line x1="8" y1="38" x2="56" y2="8" stroke="${O}" stroke-width="1.5" stroke-dasharray="3 2"/>` +
        pts.map(([x, y]) => circle(x, y, 2.5, B)).join(''),
    );
  },

  scatterExponential: () => {
    const pts = [
      [10, 36],
      [16, 34],
      [22, 32],
      [28, 28],
      [34, 22],
      [40, 16],
      [48, 8],
      [20, 28],
      [36, 18],
    ];
    return svg(
      `<path d="M8 38 Q24 36 36 24 Q46 12 56 4" stroke="${O}" stroke-width="1.5" fill="none" stroke-dasharray="3 2"/>` +
        pts.map(([x, y]) => circle(x, y, 2.5, B)).join(''),
    );
  },

  scatterPolynomial: () => {
    const pts = [
      [10, 30],
      [16, 22],
      [24, 16],
      [32, 14],
      [40, 18],
      [48, 28],
      [54, 36],
      [20, 28],
      [44, 24],
    ];
    return svg(
      `<path d="M8 34 Q20 12 32 12 Q44 12 56 38" stroke="${O}" stroke-width="1.5" fill="none" stroke-dasharray="3 2"/>` +
        pts.map(([x, y]) => circle(x, y, 2.5, B)).join(''),
    );
  },

  // —— Heatmap ——
  heatmap: () => {
    const cells = [
      [8, 8, B],
      [18, 8, P],
      [28, 8, O],
      [38, 8, Y],
      [48, 8, B],
      [8, 18, P],
      [18, 18, O],
      [28, 18, B],
      [38, 18, P],
      [48, 18, O],
      [8, 28, O],
      [18, 28, B],
      [28, 28, Y],
      [38, 28, O],
      [48, 28, P],
    ];
    return svg(
      cells
        .map(([x, y, f]) => `<rect x="${x}" y="${y}" width="8" height="8" rx="1.5" fill="${f}"/>`)
        .join(''),
    );
  },

  calendarHeatmap: () => {
    // github-style weeks
    const fills = [B, P, O, Y, B, P, O, B, Y, P, O, B, P, Y, O, B, P, O, Y, B, P, O, B, Y, P, O, B, P];
    let i = 0;
    const rects = [];
    for (let week = 0; week < 7; week++) {
      for (let day = 0; day < 4; day++) {
        const x = 8 + week * 7.5;
        const y = 10 + day * 7.5;
        rects.push(
          `<rect x="${x}" y="${y}" width="6" height="6" rx="1" fill="${fills[i % fills.length]}"/>`,
        );
        i++;
      }
    }
    return svg(rects.join(''));
  },

  verticalCalendarHeatmap: () => {
    const fills = [B, P, O, Y, B, P, O, B, Y, P, O, B, P, Y, O, B];
    let i = 0;
    const rects = [];
    for (let col = 0; col < 4; col++) {
      for (let row = 0; row < 6; row++) {
        const x = 12 + col * 10;
        const y = 4 + row * 7;
        rects.push(
          `<rect x="${x}" y="${y}" width="8" height="5.5" rx="1" fill="${fills[i % fills.length]}"/>`,
        );
        i++;
      }
    }
    return svg(rects.join(''));
  },

  // —— Graph ——
  graph: () =>
    svg(
      [
        `<line x1="16" y1="14" x2="32" y2="24" stroke="${P}" stroke-width="1.5"/>`,
        `<line x1="48" y1="12" x2="32" y2="24" stroke="${P}" stroke-width="1.5"/>`,
        `<line x1="12" y1="34" x2="32" y2="24" stroke="${O}" stroke-width="1.5"/>`,
        `<line x1="52" y1="36" x2="32" y2="24" stroke="${O}" stroke-width="1.5"/>`,
        `<line x1="16" y1="14" x2="48" y2="12" stroke="${Y}" stroke-width="1.2"/>`,
        circle(16, 14, 4, B),
        circle(48, 12, 3.5, P),
        circle(32, 24, 5, B),
        circle(12, 34, 3.5, O),
        circle(52, 36, 4, Y),
      ].join(''),
    ),

  circularGraph: () => {
    const nodes = [
      [32, 8],
      [50, 18],
      [48, 36],
      [16, 36],
      [14, 18],
    ];
    const edges = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 0],
      [0, 2],
      [1, 3],
    ];
    const colors = [B, P, O, Y, G];
    return svg(
      edges
        .map(
          ([a, b]) =>
            `<line x1="${nodes[a][0]}" y1="${nodes[a][1]}" x2="${nodes[b][0]}" y2="${nodes[b][1]}" stroke="${P}" stroke-width="1.2"/>`,
        )
        .join('') +
        nodes.map(([x, y], i) => circle(x, y, 4, colors[i])).join(''),
    );
  },

  sankey: () =>
    svg(
      [
        // left nodes
        roundedRect(6, 8, 8, 14, B, 2),
        roundedRect(6, 28, 8, 12, P, 2),
        // flows (simplified bands)
        `<path d="M14 10 C28 10 28 12 42 14 L42 22 C28 20 28 18 14 18 Z" fill="${B}" opacity="0.7"/>`,
        `<path d="M14 32 C28 30 28 26 42 24 L42 32 C28 34 28 38 14 38 Z" fill="${P}" opacity="0.7"/>`,
        `<path d="M14 20 C28 22 28 28 42 30 L42 34 C28 32 28 26 14 24 Z" fill="${O}" opacity="0.55"/>`,
        // right nodes
        roundedRect(42, 12, 8, 12, O, 2),
        roundedRect(42, 28, 8, 12, Y, 2),
      ].join(''),
    ),

  verticalSankey: () =>
    svg(
      [
        roundedRect(10, 4, 14, 7, B, 2),
        roundedRect(36, 4, 14, 7, P, 2),
        `<path d="M12 11 C12 22 16 22 18 30 L28 30 C26 22 22 22 24 11 Z" fill="${B}" opacity="0.65"/>`,
        `<path d="M40 11 C40 22 36 22 34 30 L24 30 C26 22 30 22 36 11 Z" fill="${P}" opacity="0.65"/>`,
        `<path d="M20 11 C22 20 28 20 30 11" fill="${O}" opacity="0.4"/>`,
        roundedRect(16, 30, 28, 8, O, 2),
        roundedRect(20, 40, 20, 6, Y, 2),
        `<path d="M22 38 C24 42 36 42 38 38" fill="none"/>`,
      ].join(''),
    ),

  // —— Tree ——
  treeLR: () =>
    svg(
      [
        `<line x1="14" y1="24" x2="28" y2="14" stroke="${P}" stroke-width="1.5"/>`,
        `<line x1="14" y1="24" x2="28" y2="34" stroke="${P}" stroke-width="1.5"/>`,
        `<line x1="28" y1="14" x2="46" y2="8" stroke="${O}" stroke-width="1.5"/>`,
        `<line x1="28" y1="14" x2="46" y2="20" stroke="${O}" stroke-width="1.5"/>`,
        `<line x1="28" y1="34" x2="46" y2="30" stroke="${O}" stroke-width="1.5"/>`,
        `<line x1="28" y1="34" x2="46" y2="40" stroke="${O}" stroke-width="1.5"/>`,
        circle(12, 24, 4.5, B),
        circle(28, 14, 3.5, P),
        circle(28, 34, 3.5, P),
        circle(48, 8, 3, O),
        circle(48, 20, 3, O),
        circle(48, 30, 3, Y),
        circle(48, 40, 3, Y),
      ].join(''),
    ),

  treeRL: () =>
    svg(
      [
        `<line x1="50" y1="24" x2="36" y2="14" stroke="${P}" stroke-width="1.5"/>`,
        `<line x1="50" y1="24" x2="36" y2="34" stroke="${P}" stroke-width="1.5"/>`,
        `<line x1="36" y1="14" x2="18" y2="8" stroke="${O}" stroke-width="1.5"/>`,
        `<line x1="36" y1="14" x2="18" y2="20" stroke="${O}" stroke-width="1.5"/>`,
        `<line x1="36" y1="34" x2="18" y2="30" stroke="${O}" stroke-width="1.5"/>`,
        `<line x1="36" y1="34" x2="18" y2="40" stroke="${O}" stroke-width="1.5"/>`,
        circle(52, 24, 4.5, B),
        circle(36, 14, 3.5, P),
        circle(36, 34, 3.5, P),
        circle(16, 8, 3, O),
        circle(16, 20, 3, O),
        circle(16, 30, 3, Y),
        circle(16, 40, 3, Y),
      ].join(''),
    ),

  treeTB: () =>
    svg(
      [
        `<line x1="32" y1="10" x2="18" y2="22" stroke="${P}" stroke-width="1.5"/>`,
        `<line x1="32" y1="10" x2="46" y2="22" stroke="${P}" stroke-width="1.5"/>`,
        `<line x1="18" y1="22" x2="10" y2="36" stroke="${O}" stroke-width="1.5"/>`,
        `<line x1="18" y1="22" x2="24" y2="36" stroke="${O}" stroke-width="1.5"/>`,
        `<line x1="46" y1="22" x2="40" y2="36" stroke="${O}" stroke-width="1.5"/>`,
        `<line x1="46" y1="22" x2="54" y2="36" stroke="${O}" stroke-width="1.5"/>`,
        circle(32, 8, 4.5, B),
        circle(18, 22, 3.5, P),
        circle(46, 22, 3.5, P),
        circle(10, 38, 3, O),
        circle(24, 38, 3, O),
        circle(40, 38, 3, Y),
        circle(54, 38, 3, Y),
      ].join(''),
    ),

  treeBT: () =>
    svg(
      [
        `<line x1="32" y1="38" x2="18" y2="26" stroke="${P}" stroke-width="1.5"/>`,
        `<line x1="32" y1="38" x2="46" y2="26" stroke="${P}" stroke-width="1.5"/>`,
        `<line x1="18" y1="26" x2="10" y2="12" stroke="${O}" stroke-width="1.5"/>`,
        `<line x1="18" y1="26" x2="24" y2="12" stroke="${O}" stroke-width="1.5"/>`,
        `<line x1="46" y1="26" x2="40" y2="12" stroke="${O}" stroke-width="1.5"/>`,
        `<line x1="46" y1="26" x2="54" y2="12" stroke="${O}" stroke-width="1.5"/>`,
        circle(32, 40, 4.5, B),
        circle(18, 26, 3.5, P),
        circle(46, 26, 3.5, P),
        circle(10, 10, 3, O),
        circle(24, 10, 3, O),
        circle(40, 10, 3, Y),
        circle(54, 10, 3, Y),
      ].join(''),
    ),

  radialTree: () =>
    svg(
      [
        `<line x1="32" y1="24" x2="32" y2="8" stroke="${P}" stroke-width="1.5"/>`,
        `<line x1="32" y1="24" x2="48" y2="16" stroke="${P}" stroke-width="1.5"/>`,
        `<line x1="32" y1="24" x2="48" y2="32" stroke="${O}" stroke-width="1.5"/>`,
        `<line x1="32" y1="24" x2="32" y2="40" stroke="${O}" stroke-width="1.5"/>`,
        `<line x1="32" y1="24" x2="16" y2="32" stroke="${Y}" stroke-width="1.5"/>`,
        `<line x1="32" y1="24" x2="16" y2="16" stroke="${Y}" stroke-width="1.5"/>`,
        circle(32, 24, 5, B),
        circle(32, 8, 3, P),
        circle(48, 16, 3, P),
        circle(48, 32, 3, O),
        circle(32, 40, 3, O),
        circle(16, 32, 3, Y),
        circle(16, 16, 3, Y),
      ].join(''),
    ),

  treemap: () =>
    svg(
      [
        roundedRect(6, 6, 28, 22, B, 2),
        roundedRect(36, 6, 22, 12, P, 2),
        roundedRect(36, 20, 22, 8, O, 2),
        roundedRect(6, 30, 16, 12, Y, 2),
        roundedRect(24, 30, 18, 12, G, 2),
        roundedRect(44, 30, 14, 12, R, 2),
      ].join(''),
    ),

  // Groups: each radial sector keeps one hue (outer rings lighter).
  sunburst: () =>
    svg(
      donutSlice(32, 24, 22, 14, 2, 88, '#9bb8f5') +
        donutSlice(32, 24, 14, 6, 2, 88, B) +
        donutSlice(32, 24, 22, 14, 92, 178, '#d4c9f0') +
        donutSlice(32, 24, 14, 6, 92, 178, P) +
        donutSlice(32, 24, 22, 14, 182, 268, '#f6c9a8') +
        donutSlice(32, 24, 14, 6, 182, 268, O) +
        donutSlice(32, 24, 22, 14, 272, 358, '#a8dbaa') +
        donutSlice(32, 24, 14, 6, 272, 358, G) +
        circle(32, 24, 5, '#fff'),
    ),

  // Levels: each concentric ring is one color (wedges share the ring color).
  sunburstLevel: () =>
    svg(
      donutSlice(32, 24, 22, 15, 2, 88, R) +
        donutSlice(32, 24, 22, 15, 92, 178, R) +
        donutSlice(32, 24, 22, 15, 182, 268, R) +
        donutSlice(32, 24, 22, 15, 272, 358, R) +
        donutSlice(32, 24, 15, 8, 2, 88, B) +
        donutSlice(32, 24, 15, 8, 92, 178, B) +
        donutSlice(32, 24, 15, 8, 182, 268, B) +
        donutSlice(32, 24, 15, 8, 272, 358, B) +
        donutSlice(32, 24, 8, 3, 2, 88, Y) +
        donutSlice(32, 24, 8, 3, 92, 178, Y) +
        donutSlice(32, 24, 8, 3, 182, 268, Y) +
        donutSlice(32, 24, 8, 3, 272, 358, Y) +
        circle(32, 24, 2.5, '#fff'),
    ),

  // —— Map (placeholders — easy to replace) ——
  map: () =>
    svg(
      [
        // stylized landmasses
        `<path d="M10 18 C14 12 22 10 28 14 C32 12 38 10 44 14 C50 12 56 16 54 22 C58 28 52 34 46 32 C40 36 32 34 28 30 C22 34 14 32 12 26 C8 24 8 20 10 18 Z" fill="${B}" opacity="0.85"/>`,
        `<path d="M18 34 C22 32 28 34 30 38 C26 42 18 40 18 34 Z" fill="${P}"/>`,
        `<path d="M40 34 C46 32 52 36 50 40 C44 42 38 38 40 34 Z" fill="${O}"/>`,
      ].join(''),
    ),

  mapLines: () =>
    svg(
      [
        `<path d="M10 18 C14 12 22 10 28 14 C32 12 38 10 44 14 C50 12 56 16 54 22 C58 28 52 34 46 32 C40 36 32 34 28 30 C22 34 14 32 12 26 C8 24 8 20 10 18 Z" fill="${B}" opacity="0.35"/>`,
        `<path d="M18 20 Q32 12 48 18" stroke="${O}" stroke-width="1.5" fill="none" stroke-dasharray="3 2"/>`,
        `<path d="M20 28 Q36 36 50 26" stroke="${Y}" stroke-width="1.5" fill="none" stroke-dasharray="3 2"/>`,
        circle(18, 20, 3, B),
        circle(48, 18, 3, P),
        circle(20, 28, 3, O),
        circle(50, 26, 3, Y),
      ].join(''),
    ),

  mapScatter: () =>
    svg(
      [
        `<path d="M10 18 C14 12 22 10 28 14 C32 12 38 10 44 14 C50 12 56 16 54 22 C58 28 52 34 46 32 C40 36 32 34 28 30 C22 34 14 32 12 26 C8 24 8 20 10 18 Z" fill="${B}" opacity="0.3"/>`,
        circle(20, 20, 3.5, B),
        circle(32, 16, 2.5, P),
        circle(44, 20, 4, O),
        circle(28, 28, 3, Y),
        circle(48, 30, 2.5, G),
        circle(16, 30, 2, P),
      ].join(''),
    ),

  mapPie: () =>
    svg(
      [
        `<path d="M10 18 C14 12 22 10 28 14 C32 12 38 10 44 14 C50 12 56 16 54 22 C58 28 52 34 46 32 C40 36 32 34 28 30 C22 34 14 32 12 26 C8 24 8 20 10 18 Z" fill="${B}" opacity="0.25"/>`,
        // mini pies
        pieSlice(20, 20, 6, 0, 180, B) +
          pieSlice(20, 20, 6, 180, 280, P) +
          pieSlice(20, 20, 6, 280, 360, O),
        pieSlice(42, 18, 5, 0, 120, B) +
          pieSlice(42, 18, 5, 120, 240, P) +
          pieSlice(42, 18, 5, 240, 360, Y),
        pieSlice(34, 30, 5.5, 0, 90, O) +
          pieSlice(34, 30, 5.5, 90, 220, B) +
          pieSlice(34, 30, 5.5, 220, 360, P),
      ].join(''),
    ),

  // —— Other ——
  candlestick: () =>
    svg(
      [
        `<line x1="12" y1="10" x2="12" y2="38" stroke="${G}" stroke-width="1.5"/>`,
        roundedRect(9, 16, 6, 14, G, 1),
        `<line x1="24" y1="8" x2="24" y2="36" stroke="${R}" stroke-width="1.5"/>`,
        roundedRect(21, 12, 6, 16, R, 1),
        `<line x1="36" y1="12" x2="36" y2="40" stroke="${G}" stroke-width="1.5"/>`,
        roundedRect(33, 18, 6, 12, G, 1),
        `<line x1="48" y1="6" x2="48" y2="34" stroke="${R}" stroke-width="1.5"/>`,
        roundedRect(45, 10, 6, 18, R, 1),
      ].join(''),
    ),

  radar: () => {
    // pentagon grid + filled area
    const cx = 32;
    const cy = 24;
    const r = 16;
    const n = 5;
    const poly = (radius) =>
      Array.from({ length: n }, (_, i) => {
        const a = ((i * 360) / n - 90) * (Math.PI / 180);
        return [cx + radius * Math.cos(a), cy + radius * Math.sin(a)];
      });
    const outer = poly(r);
    const mid = poly(r * 0.55);
    const data = poly(r * 0.75).map((p, i) => {
      const scale = [0.9, 0.55, 0.8, 0.45, 0.7][i];
      const a = ((i * 360) / n - 90) * (Math.PI / 180);
      return [cx + r * scale * Math.cos(a), cy + r * scale * Math.sin(a)];
    });
    const toPath = (pts) =>
      pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ') +
      ' Z';
    return svg(
      [
        `<path d="${toPath(outer)}" stroke="#D0D5E0" stroke-width="1" fill="none"/>`,
        `<path d="${toPath(mid)}" stroke="#D0D5E0" stroke-width="1" fill="none"/>`,
        ...Array.from({ length: n }, (_, i) => {
          const a = ((i * 360) / n - 90) * (Math.PI / 180);
          return `<line x1="${cx}" y1="${cy}" x2="${(cx + r * Math.cos(a)).toFixed(1)}" y2="${(cy + r * Math.sin(a)).toFixed(1)}" stroke="#D0D5E0" stroke-width="1"/>`;
        }),
        `<path d="${toPath(data)}" fill="${B}" fill-opacity="0.45" stroke="${B}" stroke-width="1.5"/>`,
      ].join(''),
    );
  },

  funnel: () =>
    svg(
      [
        `<path d="M8 8 L56 8 L50 16 L14 16 Z" fill="${B}"/>`,
        `<path d="M14 18 L50 18 L44 26 L20 26 Z" fill="${P}"/>`,
        `<path d="M20 28 L44 28 L38 36 L26 36 Z" fill="${O}"/>`,
        `<path d="M26 38 L38 38 L34 44 L30 44 Z" fill="${Y}"/>`,
      ].join(''),
    ),

  pyramid: () =>
    svg(
      [
        `<path d="M30 8 L34 8 L38 16 L26 16 Z" fill="${B}"/>`,
        `<path d="M26 18 L38 18 L44 26 L20 26 Z" fill="${P}"/>`,
        `<path d="M20 28 L44 28 L50 36 L14 36 Z" fill="${O}"/>`,
        `<path d="M14 38 L50 38 L56 44 L8 44 Z" fill="${Y}"/>`,
      ].join(''),
    ),

  gauge: () =>
    svg(
      [
        // arc background
        donutSlice(32, 30, 18, 12, 210, 330, '#E8ECF4'),
        donutSlice(32, 30, 18, 12, 210, 290, B),
        // needle
        `<line x1="32" y1="30" x2="42" y2="16" stroke="#596277" stroke-width="2" stroke-linecap="round"/>`,
        circle(32, 30, 3, '#596277'),
      ].join(''),
    ),

  gaugeRing: () =>
    svg(
      donutSlice(32, 24, 16, 10, 0, 250, B) +
        donutSlice(32, 24, 16, 10, 250, 360, '#E8ECF4') +
        `<text x="32" y="27" text-anchor="middle" font-size="9" font-family="system-ui,sans-serif" font-weight="700" fill="#596277">78</text>`,
    ),

  progressBar: () =>
    svg(
      [
        roundedRect(8, 18, 48, 10, '#E8ECF4', 5),
        roundedRect(8, 18, 34, 10, B, 5),
      ].join(''),
    ),

  pictorialBar: () =>
    svg(
      [
        // stylized icon bars (person-like / rounded stacks)
        roundedRect(10, 16, 10, 24, B, 3),
        circle(15, 12, 4, B),
        roundedRect(26, 22, 10, 18, P, 3),
        circle(31, 18, 4, P),
        roundedRect(42, 12, 10, 28, O, 3),
        circle(47, 8, 4, O),
      ].join(''),
    ),
};

mkdirSync(outDir, { recursive: true });

/** Map previews use hand-picked PNGs under the same folder — do not overwrite. */
const skipKinds = new Set(['map', 'mapLines', 'mapScatter', 'mapPie']);

const kinds = Object.keys(previews).filter((kind) => !skipKinds.has(kind));
for (const kind of kinds) {
  const content = previews[kind]();
  writeFileSync(join(outDir, `${kind}.svg`), content);
}

console.log(`Wrote ${kinds.length} SVGs → public/chart-previews/ (skipped maps: PNG)`);
console.log(kinds.join(', '));
