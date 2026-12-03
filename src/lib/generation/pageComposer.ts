import { createDefaultCanvasDocument, type CanvasDocument, type CanvasSlide } from '../canvasModel';
import { titleFromPrompt } from '../createFlow';
import { DEFAULT_PROJECT_ACCENT, type WorkspaceProject } from '../projectCatalog';
import { resolveArtboardSize } from './artboard';
import type { CreationPlan, GenerateInput } from './types';

export function composeCreationDocument(
  plan: CreationPlan,
  slides: CanvasSlide[],
  input: GenerateInput,
): CanvasDocument {
  const artboard = resolveArtboardSize(input.aspectRatio, plan.projectType, input.artboard);

  return {
    ...createDefaultCanvasDocument(slides),
    artboard,
  };
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-+|-+$)/g, '');
}

function uniqueSuffix(): string {
  return Math.random().toString(36).slice(2, 8);
}

export function buildProjectFromCreationPlan(
  plan: CreationPlan,
  input: GenerateInput,
  projectId?: string,
): WorkspaceProject {
  return {
    accent: DEFAULT_PROJECT_ACCENT,
    editedAt: 'Edited just now',
    id: projectId ?? `ai-${slugify(plan.projectName) || 'draft'}-${Date.now()}-${uniqueSuffix()}`,
    name: plan.projectName || titleFromPrompt(input.prompt),
    pageCount: Math.max(1, plan.pages.length),
    source: 'ai',
    status: 'draft',
    // Preview PNG is generated after the user edits the canvas — keep a catalog
    // placeholder until then (same as blank projects).
    thumbnail: plan.projectType === 'presentation' ? 'deck' : 'market',
    type: plan.projectType,
  };
}
