import type { BrandSelection } from './brandModel';

export const DEFAULT_PROJECT_ACCENT = '#4285f4';

/** Matches artboard preset groups + others (custom size). Legacy `deck` → `presentation`. */
export const PROJECT_TYPES = [
  'poster',
  'presentation',
  'print',
  'instagram',
  'x',
  'tiktok',
  'facebook',
  'youtube',
  'others',
] as const;

export type ProjectType = (typeof PROJECT_TYPES)[number];

export const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  poster: 'Poster',
  presentation: 'PPT',
  print: 'Print',
  instagram: 'Instagram',
  x: 'X',
  tiktok: 'TikTok',
  facebook: 'Facebook',
  youtube: 'YouTube',
  others: 'Others',
};

export function isProjectType(value: unknown): value is ProjectType {
  return typeof value === 'string' && (PROJECT_TYPES as readonly string[]).includes(value);
}

export type ProjectStatus = 'generating' | 'draft' | 'exported' | 'failed' | 'trashed';
export type ProjectSource = 'ai' | 'template' | 'blank';
export type ProjectThumbnail = 'market' | 'deck' | 'ranking' | 'finance' | 'storm' | 'retail';

export type WorkspaceProject = {
  id: string;
  name: string;
  type: ProjectType;
  status: ProjectStatus;
  source: ProjectSource;
  editedAt: string;
  accent: string;
  thumbnail: ProjectThumbnail;
  /** Number of canvas slides/pages. */
  pageCount: number;
  /** Brand bound to this project; restored when the canvas opens. */
  brandSelection?: BrandSelection | null;
  /** Relative storage path when the canvas document is persisted remotely. */
  documentPath?: string | null;
  /** Storage path for first-slide list preview PNG. */
  previewPath?: string | null;
  /** Signed URL for list preview (attached when listing). */
  previewUrl?: string;
  /** ISO timestamp for stale-job detection; optional for sample data. */
  editedAtIso?: string;
  /** Active generation progress when status is generating. */
  generationProgress?: number;
  generationStage?: string;
  /** Latest job error when status is failed. */
  generationError?: string;
};

export type ProjectFilters = {
  type: 'all' | ProjectType;
  query: string;
};

export const sampleProjects: WorkspaceProject[] = [
  {
    id: 'poster-market-pulse',
    name: 'Market Pulse Poster',
    type: 'poster',
    status: 'exported',
    source: 'ai',
    editedAt: 'Edited 12 minutes ago',
    accent: '#34a853',
    thumbnail: 'market',
    pageCount: 1,
  },
  {
    id: 'deck-q4-growth',
    name: 'Q4 Growth Data Deck',
    type: 'presentation',
    status: 'draft',
    source: 'template',
    editedAt: 'Edited 1 hour ago',
    accent: '#4285f4',
    thumbnail: 'deck',
    pageCount: 6,
  },
  {
    id: 'poster-ranking',
    name: 'Dynamic Ranking Board',
    type: 'poster',
    status: 'exported',
    source: 'template',
    editedAt: 'Edited 3 hours ago',
    accent: '#fbbc04',
    thumbnail: 'ranking',
    pageCount: 1,
  },
  {
    id: 'deck-finance',
    name: 'Financial Summary Deck',
    type: 'presentation',
    status: 'exported',
    source: 'ai',
    editedAt: 'Edited yesterday',
    accent: '#ea4335',
    thumbnail: 'finance',
    pageCount: 4,
  },
  {
    id: 'poster-storm',
    name: 'Storm Impact Brief',
    type: 'poster',
    status: 'draft',
    source: 'blank',
    editedAt: 'Edited 2 days ago',
    accent: '#4285f4',
    thumbnail: 'storm',
    pageCount: 1,
  },
  {
    id: 'deck-retail',
    name: 'Retail Performance Story',
    type: 'presentation',
    status: 'draft',
    source: 'ai',
    editedAt: 'Edited 4 days ago',
    accent: '#34a853',
    thumbnail: 'retail',
    pageCount: 5,
  },
];

export function getVisibleProjects(
  projects: WorkspaceProject[],
  filters: ProjectFilters,
) {
  const query = filters.query.trim().toLowerCase();

  return projects.filter((project) => {
    const matchesType = filters.type === 'all' || project.type === filters.type;
    const matchesQuery =
      query.length === 0 || project.name.toLowerCase().includes(query);

    return matchesType && matchesQuery && project.status !== 'trashed';
  });
}

export function getProjectStats(projects: WorkspaceProject[]) {
  const activeProjects = projects.filter((project) => project.status !== 'trashed');

  return {
    total: activeProjects.length,
    posters: activeProjects.filter((project) => project.type === 'poster').length,
    decks: activeProjects.filter((project) => project.type === 'presentation').length,
    exported: activeProjects.filter((project) => project.status === 'exported').length,
  };
}
