import type { ChartData, ChartKind, ShapeKind } from '../../lib/canvasModel';
import { chartTypeDefs, type ChartGroupId } from '../../lib/chartTypes';

export type ToolId =
  | 'brand'
  | 'templates'
  | 'chart'
  | 'text'
  | 'shape'
  | 'assets'
  | 'layers'
  | 'upload'
  | 'aiImage';

export type ChartPreset = {
  id: string;
  label: string;
  chartType: ChartKind;
  group: ChartGroupId;
  title: string;
  seriesLabel: string;
  color: string;
  data: ChartData;
};

export type TextPreset = {
  id: string;
  label: string;
  content: string;
  fontSize: number;
  fontWeight: number;
  color: string;
};

export type ShapePreset = {
  id: string;
  label: string;
  shapeKind: ShapeKind;
  fill?: string;
  stroke: string;
  strokeWidth: number;
  radius?: number;
};

export type PlaceholderCard = {
  id: string;
  label: string;
  color: string;
  src?: string;
};

export const chartPresets: ChartPreset[] = chartTypeDefs.map((def) => ({
  id: def.kind,
  label: def.label,
  chartType: def.kind,
  group: def.group,
  title: def.defaultTitle,
  seriesLabel: def.defaultSeriesLabel,
  color: def.color,
  data: def.defaultData,
}));

export const textPresets: TextPreset[] = [
  {
    id: 'heading',
    label: 'Heading',
    content: 'Add a bold headline',
    fontSize: 48,
    fontWeight: 800,
    color: '#182231',
  },
  {
    id: 'subheading',
    label: 'Subheading',
    content: 'Add a supporting subheading',
    fontSize: 32,
    fontWeight: 700,
    color: '#2d3748',
  },
  {
    id: 'body',
    label: 'Body Text',
    content: 'Add body copy for your story',
    fontSize: 18,
    fontWeight: 400,
    color: '#4a5568',
  },
];

export const templatePlaceholders: PlaceholderCard[] = [
  { id: 'exec', label: 'Executive Summary', color: '#4285f4' },
  { id: 'poster', label: 'Social Poster', color: '#34a853' },
  { id: 'compare', label: 'Market Comparison', color: '#fbbc04' },
  { id: 'report', label: 'Quarterly Report', color: '#ea4335' },
  { id: 'dashboard', label: 'Dashboard', color: '#185abc' },
  { id: 'timeline', label: 'Timeline', color: '#0891b2' },
];

const gradient = (a: string, b: string) =>
  `linear-gradient(135deg, ${a}, ${b})`;

export const assetImagePlaceholders: PlaceholderCard[] = [
  {
    id: 'img-1',
    label: 'Analytics desk',
    color: '#4285f4',
    src: gradient('rgba(66, 133, 244, 0.86)', 'rgba(52, 168, 83, 0.72)'),
  },
  {
    id: 'img-2',
    label: 'City skyline',
    color: '#34a853',
    src: gradient('rgba(52, 168, 83, 0.82)', 'rgba(66, 133, 244, 0.68)'),
  },
  {
    id: 'img-3',
    label: 'Abstract mesh',
    color: '#ea4335',
    src: gradient('rgba(234, 67, 53, 0.78)', 'rgba(251, 188, 4, 0.72)'),
  },
  {
    id: 'img-4',
    label: 'Paper texture',
    color: '#fbbc04',
    src: gradient('rgba(251, 188, 4, 0.72)', 'rgba(234, 67, 53, 0.62)'),
  },
];

export const assetIllustrationPlaceholders: PlaceholderCard[] = [
  {
    id: 'ill-1',
    label: 'Data ribbons',
    color: '#4285f4',
    src: gradient('rgba(66, 133, 244, 0.82)', 'rgba(52, 168, 83, 0.68)'),
  },
  {
    id: 'ill-2',
    label: 'Growth chart',
    color: '#0891b2',
    src: gradient('rgba(8, 145, 178, 0.82)', 'rgba(52, 168, 83, 0.68)'),
  },
  {
    id: 'ill-3',
    label: 'Network nodes',
    color: '#185abc',
    src: gradient('rgba(66, 133, 244, 0.82)', 'rgba(234, 67, 53, 0.62)'),
  },
  {
    id: 'ill-4',
    label: 'Wave pattern',
    color: '#4285f4',
    src: gradient('rgba(66, 133, 244, 0.78)', 'rgba(24, 90, 188, 0.68)'),
  },
];

const SHAPE_FILL = '#dbe7ff';
const SHAPE_STROKE = '#4285f4';

export const shapePresets: ShapePreset[] = [
  {
    id: 'square',
    label: 'Square',
    shapeKind: 'rect',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
    radius: 0,
  },
  {
    id: 'rect',
    label: 'Rounded',
    shapeKind: 'rect',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
    radius: 20,
  },
  {
    id: 'rect-top',
    label: 'Rounded Top',
    shapeKind: 'rectTop',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
    radius: 20,
  },
  {
    id: 'rect-bottom',
    label: 'Rounded Bottom',
    shapeKind: 'rectBottom',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
    radius: 20,
  },
  {
    id: 'circle',
    label: 'Circle',
    shapeKind: 'circle',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'block-arrow',
    label: 'Block Arrow',
    shapeKind: 'blockArrow',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'line',
    label: 'Line',
    shapeKind: 'line',
    fill: 'transparent',
    stroke: SHAPE_STROKE,
    strokeWidth: 4,
  },
  {
    id: 'arrow',
    label: 'Arrow',
    shapeKind: 'arrow',
    fill: 'transparent',
    stroke: SHAPE_STROKE,
    strokeWidth: 4,
  },
  {
    id: 'triangle',
    label: 'Triangle',
    shapeKind: 'triangle',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'triangle-down',
    label: 'Triangle Down',
    shapeKind: 'triangleDown',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'diamond',
    label: 'Diamond',
    shapeKind: 'diamond',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'pentagon',
    label: 'Pentagon',
    shapeKind: 'pentagon',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'hexagon',
    label: 'Hexagon',
    shapeKind: 'hexagon',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'star',
    label: 'Star',
    shapeKind: 'star',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'star4',
    label: '4-Point Star',
    shapeKind: 'star4',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'cross',
    label: 'Cross',
    shapeKind: 'cross',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'parallelogram',
    label: 'Parallelogram',
    shapeKind: 'parallelogram',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'trapezoid',
    label: 'Trapezoid',
    shapeKind: 'trapezoid',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'right-triangle',
    label: 'Right Triangle',
    shapeKind: 'rightTriangle',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'chevron',
    label: 'Chevron',
    shapeKind: 'chevron',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'semicircle',
    label: 'Semicircle',
    shapeKind: 'semicircle',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'quarter-circle',
    label: 'Quarter Circle',
    shapeKind: 'quarterCircle',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'arch',
    label: 'Arch',
    shapeKind: 'arch',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'ring',
    label: 'Ring',
    shapeKind: 'ring',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'burst8',
    label: '8-Point Burst',
    shapeKind: 'burst8',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'burst12',
    label: '12-Point Burst',
    shapeKind: 'burst12',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'scallop',
    label: 'Scallop',
    shapeKind: 'scallop',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'heart',
    label: 'Heart',
    shapeKind: 'heart',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'bookmark',
    label: 'Bookmark',
    shapeKind: 'bookmark',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'speech-rect',
    label: 'Speech Bubble',
    shapeKind: 'speechRect',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'speech-oval',
    label: 'Speech Oval',
    shapeKind: 'speechOval',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'gear',
    label: 'Gear',
    shapeKind: 'gear',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'flower',
    label: 'Flower',
    shapeKind: 'flower',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'arrow-double',
    label: 'Double Arrow',
    shapeKind: 'arrowDouble',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'cloud',
    label: 'Cloud',
    shapeKind: 'cloud',
    fill: SHAPE_FILL,
    stroke: SHAPE_STROKE,
    strokeWidth: 0,
  },
  {
    id: 'line-dashed',
    label: 'Dashed Line',
    shapeKind: 'lineDashed',
    fill: 'transparent',
    stroke: SHAPE_STROKE,
    strokeWidth: 4,
  },
  {
    id: 'arc',
    label: 'Arc',
    shapeKind: 'arc',
    fill: 'transparent',
    stroke: SHAPE_STROKE,
    strokeWidth: 4,
  },
  {
    id: 'curve',
    label: 'Curve',
    shapeKind: 'curve',
    fill: 'transparent',
    stroke: SHAPE_STROKE,
    strokeWidth: 4,
  },
];

export const iconPlaceholders: PlaceholderCard[] = [
  { id: 'icon-1', label: 'Star', color: '#4285f4' },
  { id: 'icon-2', label: 'Heart', color: '#ea4335' },
  { id: 'icon-3', label: 'Check', color: '#34a853' },
  { id: 'icon-4', label: 'Arrow', color: '#0891b2' },
  { id: 'icon-5', label: 'Bell', color: '#fbbc04' },
  { id: 'icon-6', label: 'User', color: '#185abc' },
];

export const aiImagePlaceholders: PlaceholderCard[] = [
  {
    id: 'ai-1',
    label: 'Deep sea vortex',
    color: '#1a365d',
    src: gradient('#0c1445', '#0891b2'),
  },
  {
    id: 'ai-2',
    label: 'Cyan seawater',
    color: '#0891b2',
    src: gradient('#0e7490', '#34d399'),
  },
  {
    id: 'ai-3',
    label: 'Sunset glow',
    color: '#ea4335',
    src: gradient('#c2410c', '#fbbf24'),
  },
  {
    id: 'ai-4',
    label: 'Neon abstract',
    color: '#185abc',
    src: gradient('#185abc', '#6ba3f7'),
  },
  {
    id: 'ai-5',
    label: 'Forest mist',
    color: '#34a853',
    src: gradient('#14532d', '#86efac'),
  },
  {
    id: 'ai-6',
    label: 'Golden hour',
    color: '#fbbc04',
    src: gradient('#92400e', '#fde68a'),
  },
];

export const assistantSuggestions: Record<
  'chart' | 'text' | 'image' | 'shape' | 'background',
  string[]
> = {
  chart: [
    'Change the colors to a pink palette',
    'Add a new series with random numbers',
    'Switch to a line chart',
    'Make the bar for 96 red',
  ],
  text: [
    'Make it more concise',
    'Change to a professional tone',
    'Rewrite as marketing copy',
    'Make it warmer and friendlier',
    'Make it bold display typography',
    'Arc it like a vintage sign',
    'Translate to Chinese',
  ],
  image: [
    'Deep sea vortex effect',
    'Cyan seawater swirl',
    'Add cinematic lighting',
    'Convert to illustration style',
  ],
  shape: [
    'Use a softer card background',
    'Make the stroke thinner',
    'Turn into a divider line',
    'Match the theme color',
  ],
  background: [
    'Soft gradient wash',
    'Subtle paper texture',
    'Dark cinematic backdrop',
    'Clean minimal white',
  ],
};

export const toolLabels: Record<ToolId, string> = {
  brand: 'Brand',
  templates: 'Templates',
  chart: 'Charts',
  text: 'Text',
  shape: 'Elements',
  assets: 'Images',
  layers: 'Layers',
  upload: 'Upload',
  aiImage: 'AI Images',
};
