import { createDefaultCanvasDocument } from './canvasModel';
import type { CreateTemplate } from '../data/createTemplates';
import { DEFAULT_PROJECT_ACCENT, type WorkspaceProject } from './projectCatalog';
import { projectTypeFromArtboard } from './projectTypeFromArtboard';

export type ComposerSummary = {
  artboard?: { height: number; width: number };
  languageLabel: string;
  pageCount: number | 'auto';
  prompt: string;
};

function createProjectId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}-${Math.random().toString(16).slice(2, 10)}-${Math.random().toString(16).slice(2, 14)}`;
}

export function titleFromPrompt(prompt: string): string {
  const trimmed = prompt.trim();
  if (!trimmed) {
    return 'Untitled AI Draft';
  }

  const words = trimmed.split(/\s+/);
  const shortWords = words.slice(0, 8).join(' ');
  const title = words.length > 8 ? `${shortWords}…` : shortWords;
  return title.charAt(0).toUpperCase() + title.slice(1);
}

export function buildProjectFromPrompt(summary: ComposerSummary): WorkspaceProject {
  const name = titleFromPrompt(summary.prompt);
  const type = summary.artboard
    ? projectTypeFromArtboard(summary.artboard)
    : summary.pageCount === 1
      ? 'poster'
      : 'presentation';

  return {
    accent: DEFAULT_PROJECT_ACCENT,
    editedAt: 'Edited just now',
    id: createProjectId(),
    name,
    pageCount: typeof summary.pageCount === 'number' ? summary.pageCount : 1,
    source: 'ai',
    status: 'draft',
    thumbnail: type === 'presentation' ? 'deck' : 'market',
    type,
  };
}

export function buildProjectFromTemplate(
  template: CreateTemplate,
  summary: ComposerSummary,
): WorkspaceProject {
  return {
    accent: template.accent,
    editedAt: 'Edited just now',
    id: createProjectId(),
    name: template.title,
    pageCount: typeof summary.pageCount === 'number' ? summary.pageCount : 1,
    source: 'template',
    status: 'draft',
    thumbnail: template.thumbnail,
    type: template.projectType,
  };
}

/** Clone a plaza template into a new local project (new id; document passed separately). */
export function buildProjectFromPlazaTemplate(input: {
  accent: string;
  name: string;
  pageCount: number;
  thumbnail: WorkspaceProject['thumbnail'];
  type: WorkspaceProject['type'];
}): WorkspaceProject {
  return {
    accent: input.accent,
    editedAt: 'Edited just now',
    id: createProjectId(),
    name: input.name,
    pageCount: Math.max(1, input.pageCount),
    source: 'template',
    status: 'draft',
    thumbnail: input.thumbnail,
    type: input.type,
  };
}

export function buildBlankProject(artboard?: {
  height: number;
  width: number;
}): WorkspaceProject {
  const type = artboard ? projectTypeFromArtboard(artboard) : 'poster';
  return {
    accent: DEFAULT_PROJECT_ACCENT,
    editedAt: 'Edited just now',
    id: createProjectId(),
    name: 'Untitled',
    pageCount: 1,
    source: 'blank',
    status: 'draft',
    thumbnail: type === 'presentation' ? 'deck' : 'market',
    type,
  };
}

export function createBlankCanvasDocument(artboard?: { height: number; width: number }) {
  const document = createDefaultCanvasDocument();
  if (!artboard) {
    return document;
  }
  return {
    ...document,
    artboard,
    slides: document.slides.map((slide, index) =>
      index === 0 ? { ...slide, artboard } : slide,
    ),
  };
}
