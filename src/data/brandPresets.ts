import type { BrandFontSource, BrandGuidelines, ResolvedBrand } from '../lib/brandModel';

type PresetInput = {
  id: string;
  name: string;
  style: string;
  notes: string;
  font: { family: string; value: string; source: BrandFontSource };
  colors: [string, string, string, ...string[]];
  textColor: string;
  shapeColor: string;
  extended: [string, ...string[]];
};

function preset(input: PresetInput): ResolvedBrand {
  const defaultFont = {
    id: `preset-${input.id}-font`,
    family: input.font.family,
    value: input.font.value,
    source: input.font.source,
    faces: [],
  };
  const guidelines: BrandGuidelines = {
    style: input.style,
    notes: input.notes,
  };

  return {
    kind: 'preset',
    id: input.id,
    name: input.name,
    guidelines,
    fonts: [defaultFont],
    defaultFont,
    brandColors: input.colors,
    chartExtensionColors: input.extended,
    chartFonts: {},
    textColor: input.textColor,
    shapeColor: input.shapeColor,
    mapAreaColor: null,
    mapBorderColor: null,
  };
}

export const brandPresets: ResolvedBrand[] = [
  preset({
    id: 'business',
    name: 'Business',
    style: 'Professional, trustworthy, structured, and data-led.',
    notes:
      'Use a tight corporate grid, navy and blue as the only strong colors, and lots of white. Charts and KPI numbers should lead; photography is optional and always secondary. No neon, no playful illustration, no handwritten type, no decorative frames.',
    font: { family: 'Inter', value: '"Inter", "Segoe UI", Arial, sans-serif', source: 'google' },
    colors: ['#172554', '#2563eb', '#f8fafc'],
    textColor: '#172554',
    shapeColor: '#2563eb',
    extended: ['#0ea5e9', '#14b8a6', '#64748b'],
  }),
  preset({
    id: 'ecommerce',
    name: 'E-commerce',
    style: 'Energetic, conversion-focused, polished, and product-forward.',
    notes:
      'Lead with product, price, or a single conversion claim. Keep blocks large and punchy, with pink or amber as the accent on a dark or cream ground. Show merchandise or lifestyle shots when they help sell. Avoid dense reports, muted palettes, and anything that feels like a board deck.',
    font: { family: 'Poppins', value: '"Poppins", "Segoe UI", Arial, sans-serif', source: 'google' },
    colors: ['#111827', '#ec4899', '#fef3c7'],
    textColor: '#111827',
    shapeColor: '#ec4899',
    extended: ['#f97316', '#8b5cf6', '#06b6d4'],
  }),
  preset({
    id: 'minimalist',
    name: 'Minimalist',
    style: 'Quiet, spacious, restrained, and highly legible.',
    notes:
      'Leave wide margins and empty space. Use black, white, and one cool gray only. Typography and a single chart or photograph do the work. No gradients, no bright accents, no icons for decoration, no busy textures.',
    font: {
      family: 'Helvetica Neue',
      value: '"Helvetica Neue", Helvetica, Arial, sans-serif',
      source: 'system',
    },
    colors: ['#18181b', '#e4e4e7', '#fafafa'],
    textColor: '#18181b',
    shapeColor: '#e4e4e7',
    extended: ['#71717a', '#a1a1aa', '#d4d4d8'],
  }),
  preset({
    id: 'education',
    name: 'Education',
    style: 'Clear, encouraging, approachable, and easy to scan.',
    notes:
      'Teach one idea per page. Use navy text, warm amber highlights, and simple diagrams or callout cards a student can scan. Keep language friendly and concrete. Avoid luxury serifs, dark cinematic grades, and dense financial tables.',
    font: { family: 'Nunito', value: '"Nunito", "Segoe UI", Arial, sans-serif', source: 'google' },
    colors: ['#1e3a8a', '#f59e0b', '#eff6ff'],
    textColor: '#1e3a8a',
    shapeColor: '#f59e0b',
    extended: ['#10b981', '#ef4444', '#8b5cf6'],
  }),
  preset({
    id: 'illustration',
    name: 'Illustration',
    style: 'Expressive, crafted, colorful, and editorial.',
    notes:
      'Treat the page like a magazine spread: a crafted illustration or editorial image can be the hero. Pair a display serif with violet and orange on cream. Allow richer color, but keep the layout composed, not chaotic. No stock-photo collages, no clip-art cartoons, no default corporate blue.',
    font: {
      family: 'Playfair Display',
      value: '"Playfair Display", Georgia, serif',
      source: 'google',
    },
    colors: ['#4c1d95', '#f97316', '#fef3c7'],
    textColor: '#4c1d95',
    shapeColor: '#f97316',
    extended: ['#ec4899', '#14b8a6', '#84cc16'],
  }),
  preset({
    id: 'cartoon',
    name: 'Cartoon',
    style: 'Playful, rounded, cheerful, and high-energy.',
    notes:
      'Use rounded shapes, thick outlines, and a cheerful yellow accent on indigo or blush. Characters, stickers, or simple cartoon icons are welcome if they support the point. Avoid photorealism, thin luxury type, and muted grayscale.',
    font: { family: 'Fredoka', value: '"Fredoka", "Segoe UI", Arial, sans-serif', source: 'google' },
    colors: ['#312e81', '#facc15', '#fdf2f8'],
    textColor: '#312e81',
    shapeColor: '#facc15',
    extended: ['#fb7185', '#22d3ee', '#a3e635'],
  }),
  preset({
    id: 'gaming',
    name: 'Gaming',
    style: 'Futuristic, high-contrast, intense, and immersive.',
    notes:
      'Dark HUD layouts, violet and cyan light, and angular geometry. Headlines can feel like a title screen; data can sit in panels or glowing meters. No pastel, no paper textures, no handwritten fonts, no soft lifestyle photography.',
    font: { family: 'Orbitron', value: '"Orbitron", "Segoe UI", Arial, sans-serif', source: 'google' },
    colors: ['#020617', '#8b5cf6', '#22d3ee'],
    textColor: '#22d3ee',
    shapeColor: '#8b5cf6',
    extended: ['#f43f5e', '#a3e635', '#f59e0b'],
  }),
  preset({
    id: 'photography',
    name: 'Photography',
    style: 'Image-led, refined, understated, and gallery-like.',
    notes:
      'Let one strong photograph occupy most of the frame. Keep type small, sans-serif, and off to a margin like a gallery caption. Neutrals first; color only if it is in the photo. No illustration overlays, no neon, no busy multi-chart dashboards.',
    font: {
      family: 'Montserrat',
      value: '"Montserrat", "Segoe UI", Arial, sans-serif',
      source: 'google',
    },
    colors: ['#171717', '#737373', '#fafafa'],
    textColor: '#171717',
    shapeColor: '#737373',
    extended: ['#a16207', '#0f766e', '#7c3aed'],
  }),
  preset({
    id: 'cinematic',
    name: 'Cinematic',
    style: 'Dramatic, atmospheric, bold, and widescreen-inspired.',
    notes:
      'Think title card or trailer still: large condensed type, deep black, a single crimson accent, and atmospheric light. Crop images cinematically. Avoid cute icons, rounded product UI, and bright white poster backgrounds.',
    font: { family: 'Oswald', value: '"Oswald", "Segoe UI", Arial, sans-serif', source: 'google' },
    colors: ['#09090b', '#b91c1c', '#f5f5f4'],
    textColor: '#f5f5f4',
    shapeColor: '#b91c1c',
    extended: ['#d97706', '#0369a1', '#57534e'],
  }),
  preset({
    id: 'solid-color',
    name: 'Solid Color',
    style: 'Bold flat color, simple geometry, and direct hierarchy.',
    notes:
      'Use large flat color fields and simple rectangles or bars. One message, huge type, no gradients and no photos. Blue, white, and near-black are the base; extra colors only for data series. Avoid illustration, texture, and decorative detail.',
    font: { family: 'Arial', value: 'Arial, Helvetica, sans-serif', source: 'system' },
    colors: ['#1d4ed8', '#f8fafc', '#0f172a'],
    textColor: '#0f172a',
    shapeColor: '#1d4ed8',
    extended: ['#dc2626', '#16a34a', '#ca8a04'],
  }),
  preset({
    id: 'dark',
    name: 'Dark',
    style: 'Dark, modern, luminous, and high-contrast.',
    notes:
      'Near-black ground, white type, and one luminous accent (cyan or violet). Keep surfaces matte and UI-like. Charts should glow just enough to read, not look neon-club. No cream paper, no serif editorial layouts, no daylight photography.',
    font: {
      family: 'Space Grotesk',
      value: '"Space Grotesk", "Segoe UI", Arial, sans-serif',
      source: 'google',
    },
    colors: ['#020617', '#38bdf8', '#f8fafc'],
    textColor: '#f8fafc',
    shapeColor: '#38bdf8',
    extended: ['#a78bfa', '#34d399', '#fb7185'],
  }),
  preset({
    id: 'classic',
    name: 'Classic',
    style: 'Timeless, formal, balanced, and editorial.',
    notes:
      'Centered or two-column editorial layouts, Georgia-like serif headlines, stone and warm brown on cream. Think annual report or literary journal. No neon, no rounded cartoon shapes, no futuristic HUD lines.',
    font: { family: 'Georgia', value: 'Georgia, "Times New Roman", serif', source: 'system' },
    colors: ['#292524', '#92400e', '#faf7f2'],
    textColor: '#292524',
    shapeColor: '#92400e',
    extended: ['#1e3a8a', '#166534', '#7f1d1d'],
  }),
];

export function getBrandPreset(id: string): ResolvedBrand | null {
  return brandPresets.find((item) => item.id === id) ?? null;
}
