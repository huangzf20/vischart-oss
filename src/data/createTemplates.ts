import type { ProjectType, WorkspaceProject } from '../lib/projectCatalog';

export type TemplateArtKind = 'finance' | 'chalkboard' | 'donut' | 'growth' | 'radial';

export type CreateTemplate = {
  id: string;
  title: string;
  projectType: ProjectType;
  tag: string;
  kind: TemplateArtKind;
  accent: string;
  monogram: string;
  metric: string;
  thumbnail: WorkspaceProject['thumbnail'];
};

const thumbnailByKind: Record<TemplateArtKind, WorkspaceProject['thumbnail']> = {
  finance: 'finance',
  chalkboard: 'storm',
  donut: 'ranking',
  growth: 'market',
  radial: 'retail',
};

export const createTemplates: CreateTemplate[] = [
  {
    id: 'tmpl-cash-flow',
    title: 'Q2 Cash Flow Snapshot',
    projectType: 'presentation',
    tag: 'Finance',
    kind: 'finance',
    accent: '#7c3aed',
    monogram: 'CF',
    metric: '+18%',
    thumbnail: thumbnailByKind.finance,
  },
  {
    id: 'tmpl-word-trends',
    title: 'Trending Keyword Recap',
    projectType: 'poster',
    tag: 'Education',
    kind: 'chalkboard',
    accent: '#2f9e6e',
    monogram: 'TK',
    metric: '#1',
    thumbnail: thumbnailByKind.chalkboard,
  },
  {
    id: 'tmpl-box-office',
    title: 'Global Box Office Top 10',
    projectType: 'poster',
    tag: 'Media',
    kind: 'donut',
    accent: '#d9a441',
    monogram: 'BO',
    metric: '16.2',
    thumbnail: thumbnailByKind.donut,
  },
  {
    id: 'tmpl-career-bonus',
    title: 'Career Bonus Growth',
    projectType: 'poster',
    tag: 'Career',
    kind: 'growth',
    accent: '#34a853',
    monogram: 'CB',
    metric: '+62%',
    thumbnail: thumbnailByKind.growth,
  },
  {
    id: 'tmpl-performance-radar',
    title: 'Athlete Performance Radar',
    projectType: 'poster',
    tag: 'Sports',
    kind: 'radial',
    accent: '#ea7c34',
    monogram: 'PR',
    metric: '9.8',
    thumbnail: thumbnailByKind.radial,
  },
  {
    id: 'tmpl-revenue-snapshot',
    title: 'Annual Revenue Snapshot',
    projectType: 'presentation',
    tag: 'Finance',
    kind: 'finance',
    accent: '#4285f4',
    monogram: 'AR',
    metric: '+24%',
    thumbnail: thumbnailByKind.finance,
  },
  {
    id: 'tmpl-study-digest',
    title: 'Semester Study Digest',
    projectType: 'poster',
    tag: 'Education',
    kind: 'chalkboard',
    accent: '#1f8fa3',
    monogram: 'SD',
    metric: 'A+',
    thumbnail: thumbnailByKind.chalkboard,
  },
  {
    id: 'tmpl-market-share',
    title: 'Market Share Breakdown',
    projectType: 'poster',
    tag: 'Retail',
    kind: 'donut',
    accent: '#3ab6c9',
    monogram: 'MS',
    metric: '38%',
    thumbnail: thumbnailByKind.donut,
  },
  {
    id: 'tmpl-user-growth',
    title: 'User Growth Trajectory',
    projectType: 'presentation',
    tag: 'Product',
    kind: 'growth',
    accent: '#4285f4',
    monogram: 'UG',
    metric: '2.4M',
    thumbnail: thumbnailByKind.growth,
  },
  {
    id: 'tmpl-skill-radar',
    title: 'Skill Radar Profile',
    projectType: 'poster',
    tag: 'Career',
    kind: 'radial',
    accent: '#7c3aed',
    monogram: 'SK',
    metric: '92',
    thumbnail: thumbnailByKind.radial,
  },
];
