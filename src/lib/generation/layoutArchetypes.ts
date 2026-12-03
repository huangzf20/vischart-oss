/**
 * Page composition archetypes. The plan picks one per page so the blueprint
 * model is steered away from its default "title top-left, picture top-right,
 * charts below" infographic template, and multi-page projects vary their layout.
 * Author: Mike
 */

export const LAYOUT_ARCHETYPES = [
  'hero-image',
  'split',
  'big-number',
  'chart-focus',
  'card-grid',
  'editorial',
  'type-led',
] as const;

export type LayoutArchetype = (typeof LAYOUT_ARCHETYPES)[number];

/** One-line meaning for the planner. */
export const LAYOUT_ARCHETYPE_SUMMARIES: Record<LayoutArchetype, string> = {
  'hero-image': 'full-bleed photo/illustration as the whole background, text and data overlaid on it',
  split: 'canvas split into two strong halves (image or color field vs. content)',
  'big-number': 'one oversized key figure dominates, a supporting chart is secondary',
  'chart-focus': 'one large chart is the hero, taking most of the canvas',
  'card-grid': 'several comparable metrics in an even grid of cards/tiles',
  editorial: 'magazine-like asymmetric layout with a dominant visual and offset columns',
  'type-led': 'oversized expressive headline typography carries the page, minimal imagery',
};

/** Concrete composition brief for the blueprint image model. */
const LAYOUT_ARCHETYPE_BRIEFS: Record<LayoutArchetype, string> = {
  'hero-image':
    'A subject-matter photo or illustration fills the ENTIRE frame edge to edge as the background. Headline and key numbers sit directly on it (on a calm area of the image or a translucent panel). Charts float on a panel over the image, not in a separate white section.',
  split:
    'Divide the frame into two bold zones (left/right on landscape, top/bottom on portrait), roughly 45/55. One zone is a full-bleed image or a saturated color field; the other carries headline, copy and charts. The image zone touches the frame edges.',
  'big-number':
    'The single most important figure is set HUGE (about a third of the frame width or more) as the focal point. Headline and a compact supporting chart are clearly secondary. Imagery, if any, is subtle or integrated behind the number.',
  'chart-focus':
    'One large, beautifully styled chart occupies roughly 55-70% of the frame and is the hero. Headline and 1-3 annotations or callouts frame it. No separate picture block.',
  'card-grid':
    'Headline band, then an even grid of 3-6 cards/tiles, each holding one metric, mini chart or icon with label. Cards share size and style; rhythm and alignment create the visual interest.',
  editorial:
    'Asymmetric magazine composition: a dominant image or chart bleeds off one edge, text runs in offset columns, generous negative space, a pull-quote or key number breaks the grid.',
  'type-led':
    'Oversized, expressive headline typography (spanning most of the width, possibly multi-line with mixed weights) is the main visual. Data appears as a clean secondary row or chart. Little or no photography.',
};

export function isLayoutArchetype(value: unknown): value is LayoutArchetype {
  return typeof value === 'string' && (LAYOUT_ARCHETYPES as readonly string[]).includes(value);
}

/** Deterministic fallback so pages without a planned layout still vary. */
export function fallbackLayoutArchetype(pageIndex: number): LayoutArchetype {
  const rotation: LayoutArchetype[] = [
    'hero-image',
    'chart-focus',
    'split',
    'big-number',
    'card-grid',
    'editorial',
    'type-led',
  ];
  return rotation[((pageIndex % rotation.length) + rotation.length) % rotation.length];
}

export function layoutArchetypeBrief(layout: LayoutArchetype): string {
  return LAYOUT_ARCHETYPE_BRIEFS[layout];
}

export function layoutArchetypeMenu(): string {
  return LAYOUT_ARCHETYPES.map((id) => `  - ${id}: ${LAYOUT_ARCHETYPE_SUMMARIES[id]}`).join('\n');
}
